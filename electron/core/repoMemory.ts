import fs from 'node:fs';
import path from 'node:path';
import type { HubDatabase } from './db.ts';

const PROJECT_INSTRUCTION_FILES = [
  'AGENTS.md',
  'CLAUDE.md',
  '.cursorrules',
  '.github/copilot-instructions.md',
];

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'dist-electron',
  'release',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  'build',
  '.next',
  '.cache',
]);

/**
 * Lists relative repository file paths for `@file` context pinning autocomplete.
 */
export function listRepoFiles(repoPath: string, query?: string, limit = 80): string[] {
  const root = (repoPath || '').trim();
  if (!root || !fs.existsSync(root)) return [];

  const q = (query || '').trim().toLowerCase();
  const collected: string[] = [];
  const maxScan = Math.max(limit * 10, 1200);

  const walk = (dir: string, relPrefix = '') => {
    if (collected.length >= maxScan) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, rel);
      } else {
        if (!q || rel.toLowerCase().includes(q)) {
          collected.push(rel);
          if (collected.length >= maxScan) break;
        }
      }
    }
  };

  walk(root);

  if (q) {
    collected.sort((a, b) => {
      const aBase = path.basename(a).toLowerCase();
      const bBase = path.basename(b).toLowerCase();
      const aStarts = aBase.startsWith(q) ? 0 : 1;
      const bStarts = bBase.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.length - b.length;
    });
  }

  return collected.slice(0, limit);
}

function safeReadRelativeFile(baseDir: string, relPath: string, maxChars: number): string | null {
  if (!baseDir || !relPath) return null;
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, relPath);
  if (
    resolved !== normalizedBase &&
    !resolved.startsWith(`${normalizedBase}${path.sep}`)
  ) {
    return null;
  }
  try {
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return null;
    const raw = fs.readFileSync(resolved, 'utf-8');
    if (raw.length > maxChars) {
      return `${raw.slice(0, maxChars)}\n... [truncated]`;
    }
    return raw;
  } catch {
    return null;
  }
}

/**
 * Reads user-pinned files (`@file`) safely from worktreePath (falling back to repoPath)
 * into a prompt context block.
 */
export function buildPinnedFilesPromptBlock(
  worktreePath: string,
  repoPath: string,
  pinnedFiles?: string[],
  maxTotalChars = 12_000,
): string {
  if (!Array.isArray(pinnedFiles) || pinnedFiles.length === 0) return '';

  const uniqueFiles = [...new Set(pinnedFiles.map((f) => f.trim()).filter(Boolean))];
  const sections: string[] = [];
  let used = 0;

  for (const rel of uniqueFiles) {
    const remaining = maxTotalChars - used;
    if (remaining <= 200) break;
    const content =
      safeReadRelativeFile(worktreePath, rel, Math.min(4_000, remaining)) ??
      safeReadRelativeFile(repoPath, rel, Math.min(4_000, remaining));
    if (content === null) {
      sections.push(`### @${rel}\n(文件当前不存在或无法读取)`);
      continue;
    }
    used += content.length;
    sections.push(`### @${rel}\n\`\`\`\n${content}\n\`\`\``);
  }

  if (sections.length === 0) return '';
  return `## 用户显式锚定上下文文件 (@Pinned Files)\n${sections.join('\n\n')}`;
}

/**
 * Scans project instruction files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`,
 * `.github/copilot-instructions.md` — up to 6,000 chars total) + persistent
 * `repo_memories` rules + optional `@Pinned Files` into a single prompt block.
 */
export function buildProjectMemoryPromptBlock(
  db: HubDatabase,
  worktreePath: string,
  repoPath: string,
  pinnedFiles?: string[],
): string {
  const memoryParts: string[] = [];

  // 1. Auto-read standard project instruction files (worktree takes precedence over repoPath)
  let fileCharsUsed = 0;
  const maxInstructionChars = 6_000;
  for (const rel of PROJECT_INSTRUCTION_FILES) {
    const remaining = maxInstructionChars - fileCharsUsed;
    if (remaining <= 100) break;
    const content =
      safeReadRelativeFile(worktreePath, rel, remaining) ??
      safeReadRelativeFile(repoPath, rel, remaining);
    if (content && content.trim()) {
      fileCharsUsed += content.length;
      memoryParts.push(`### 来自 ${rel}\n${content.trim()}`);
    }
  }

  // 2. Saved persistent repo redline rules from SQLite
  const rules = db.getRepoMemory(repoPath);
  if (rules.length > 0) {
    const formattedRules = rules
      .map(
        (r, i) =>
          `${i + 1}. [${r.source === 'audit_promoted' ? '审计沉淀红线' : '人工红线'}] ${r.content}`,
      )
      .join('\n');
    memoryParts.push(`### 中台持久化仓库红线记忆\n${formattedRules}`);
  }

  const blocks: string[] = [];
  if (memoryParts.length > 0) {
    blocks.push(`## 项目专属规范与红线记忆\n${memoryParts.join('\n\n')}`);
  }

  const pinnedBlock = buildPinnedFilesPromptBlock(worktreePath, repoPath, pinnedFiles);
  if (pinnedBlock) {
    blocks.push(pinnedBlock);
  }

  return blocks.join('\n\n');
}
