import { UsageTracker } from './usage.ts';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';
import type { DriverInvokeContext, DriverInvokeResult } from './codexCliDriver.ts';
import { executeSandboxTool, type SandboxPermissionPolicy } from './sandboxTools.ts';

const execFileAsync = promisify(execFile);

export function extractDshFileBlocks(text: string): Array<{ filePath: string; content: string }> {
  const blocks: Array<{ filePath: string; content: string }> = [];
  const regex = /<file\s+path=["']([^"']+)["']\s*>([\s\S]*?)<\/file>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const filePath = match[1].trim();
    if (!filePath) continue;
    let content = match[2];
    if (content.startsWith('\r\n')) {
      content = content.slice(2);
    } else if (content.startsWith('\n')) {
      content = content.slice(1);
    }
    blocks.push({ filePath, content });
  }

  return blocks;
}

async function isBinaryAvailable(bin: string): Promise<boolean> {
  if (fs.existsSync(bin)) return true;
  try {
    const locateCmd = process.platform === 'win32' ? 'where.exe' : 'which';
    const { stdout } = await execFileAsync(locateCmd, [bin], {
      windowsHide: true,
      timeout: 3000,
    });
    return stdout.trim().length > 0;
  } catch {
    return false;
  }
}

function tokenizeArgsTemplate(template: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < template.length; i++) {
    const ch = template[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
}

function buildDshMissingError(dshBin: string, rawDetail?: string): Error {
  return new Error(
    `未在系统 PATH 中检测到本地 DeepSeek CLI 工具「${dshBin}」。\n` +
      `• 安装 dsh 并加入系统 PATH（或在「通道与凭据设置」填写完整路径）后即可即插即用；\n` +
      `• 或者你现在就可以点击上方「常规自动化任务 · DeepSeek」节点，将其热切换为「API 通道」并配置 DeepSeek API Key 立即执行！` +
      (rawDetail ? `\n\n[原始诊断]: ${rawDetail.slice(0, 400)}` : ''),
  );
}

function isCommandNotFoundStderr(stderr: string, code: number | null): boolean {
  if (code === 9009 || code === 127) return true;
  const lower = stderr.toLowerCase();
  return (
    lower.includes('is not recognized as an internal or external command') ||
    lower.includes('command not found') ||
    lower.includes('enoent') ||
    stderr.includes('不是内部或外部命令') ||
    stderr.includes('无法将')
  );
}

export async function runDshCliDriver(ctx: DriverInvokeContext): Promise<DriverInvokeResult> {
  const dshBin = ctx.credentials.dshCliPath?.trim() || 'dsh';
  const available = await isBinaryAvailable(dshBin);
  if (!available) {
    throw buildDshMissingError(dshBin);
  }

  const template = ctx.credentials.dshArgsTemplate?.trim() || '';
  const combinedPrompt = `${ctx.systemPrompt}\n\n---\n\n${ctx.userPrompt}`;

  const usesPromptArg = template.includes('{prompt}');
  const rawTokens = template ? tokenizeArgsTemplate(template) : [];
  const args = rawTokens.map((tok) =>
    tok
      .replaceAll('{model}', ctx.modelId)
      .replaceAll('{thinking}', ctx.thinkingLevel || '')
      .replaceAll('{cwd}', ctx.cwd)
      .replaceAll('{prompt}', combinedPrompt),
  );

  ctx.onThought?.(
    `[DeepSeek dsh CLI] 正在调用 ${dshBin} (${ctx.modelId}, think=${ctx.thinkingLevel || 'default'}) 执行常规自动化任务...`,
  );

  const effectiveApiKey = ctx.customApiKey?.trim() || ctx.credentials.deepseekApiKey;
  const effectiveBaseUrl = ctx.customBaseUrl?.trim() || ctx.credentials.deepseekBaseUrl;

  const usage = new UsageTracker();
  return new Promise<DriverInvokeResult>((resolve, reject) => {
    const child = spawn(dshBin, args, {
      cwd: ctx.cwd,
      shell: process.platform === 'win32',
      windowsHide: true,
      env: {
        ...process.env,
        ...(ctx.extraEnv || {}),
        ...(ctx.thinkingLevel ? { DEEPSEEK_THINKING_LEVEL: ctx.thinkingLevel } : {}),
        ...(effectiveApiKey ? { DEEPSEEK_API_KEY: effectiveApiKey } : {}),
        ...(effectiveBaseUrl ? { DEEPSEEK_BASE_URL: effectiveBaseUrl } : {}),
      },
    });

    let stdoutBuf = '';
    let stderrBuf = '';

    const onAbort = () => {
      child.kill();
      reject(new Error('Task cancelled or paused by user.'));
    };
    if (ctx.signal) {
      if (ctx.signal.aborted) {
        onAbort();
        return;
      }
      ctx.signal.addEventListener('abort', onAbort, { once: true });
    }

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString('utf-8');
      usage.text(text);
      stdoutBuf += text;
      ctx.onDelta?.(text);
    });

    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString('utf-8');
    });

    if (!usesPromptArg) {
      try {
        child.stdin.write(combinedPrompt, 'utf-8');
        child.stdin.end();
      } catch {
        // Ignore EPIPE if process exited immediately (e.g. dsh not found)
      }
    } else {
      child.stdin.end();
    }

    child.on('error', (err: NodeJS.ErrnoException) => {
      ctx.signal?.removeEventListener('abort', onAbort);
      if (err.code === 'ENOENT') {
        reject(buildDshMissingError(dshBin, err.message));
        return;
      }
      reject(new Error(`启动 DeepSeek dsh CLI 失败 (${dshBin}): ${err.message}`));
    });

    child.on('close', (code) => {
      ctx.signal?.removeEventListener('abort', onAbort);
      const finalText = stdoutBuf.trim();

      if (code !== 0 && !finalText) {
        if (isCommandNotFoundStderr(stderrBuf, code)) {
          reject(buildDshMissingError(dshBin, stderrBuf.trim()));
          return;
        }
        reject(
          new Error(
            `DeepSeek dsh CLI 退出码 ${code}。\n${
              stderrBuf.slice(-2000).trim() ||
              '请检查 dsh 参数模板，或将该槽位热切换至「API 通道」使用 DeepSeek API Key 运行。'
            }`,
          ),
        );
        return;
      }

      const finalize = async (): Promise<DriverInvokeResult> => {
        if (ctx.writable && finalText) {
          const fileBlocks = extractDshFileBlocks(finalText);
          if (fileBlocks.length > 0) {
            const policy: SandboxPermissionPolicy = {
              writable: ctx.writable,
              allowShellCommands: ctx.allowShellCommands,
              allowedWritePrefixes: ctx.allowedWritePrefixes,
              blockedWritePrefixes: ctx.blockedWritePrefixes,
            };

            const applied: string[] = [];
            const rejected: string[] = [];

            for (const block of fileBlocks) {
              ctx.onToolCall?.('write_file', block.filePath);
              const writeRes = await executeSandboxTool(ctx.cwd, policy, 'write_file', {
                path: block.filePath,
                content: block.content,
              });
              if (writeRes.isError) {
                rejected.push(`${block.filePath}: ${writeRes.result}`);
                ctx.onThought?.(`[DeepSeek dsh 沙箱拦截] ${block.filePath} -> ${writeRes.result}`);
              } else {
                applied.push(block.filePath);
              }
            }

            const summaryParts: string[] = [];
            if (applied.length > 0) {
              summaryParts.push(`已安全落地 ${applied.length} 个文件: ${applied.join(', ')}`);
            }
            if (rejected.length > 0) {
              summaryParts.push(`沙箱拦截 ${rejected.length} 项越权写入: ${rejected.join('；')}`);
            }
            const suffix = summaryParts.length > 0 ? `\n\n[dsh 文件落地回执] ${summaryParts.join(' | ')}` : '';
            return {
              finalText: `${finalText}${suffix}`,
            };
          }
        }

        return {
          finalText: finalText || 'DeepSeek dsh CLI 已完成任务执行。',
        };
      };

      finalize().then((result) => {
        usage.estimate(combinedPrompt, stdoutBuf);
        resolve({ ...result, usage: usage.finish() });
      }, reject);
    });
  });
}
