import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { defaultPython } from './platform.ts';
import type { GlobalCredentials } from './types.ts';

const run = promisify(execFile);
const manifestUrl = 'https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/windows_amd64.json';
const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const managedCli = path.join(local, 'Trio', 'tools', 'antigravity', 'agy.exe');

export function resolveAgyCli(configured = ''): string | undefined {
  const explicit = configured.trim().replace(/^"(.*)"$/, '$1');
  if (explicit && !/^agy(?:\.exe)?$/i.test(explicit)) {
    if (!path.isAbsolute(explicit) || (process.platform === 'win32' && !/\.exe$/i.test(explicit)) ||
      !fs.statSync(explicit, { throwIfNoEntry: false })?.isFile()) {
      throw new Error('Antigravity CLI 路径无效，请指定可执行文件的完整路径或留空自动检测。');
    }
    return explicit;
  }
  const candidates = (process.env.PATH || '').split(path.delimiter).map(dir => dir.replace(/^"|"$/g, ''))
    .filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, process.platform === 'win32' ? 'agy.exe' : 'agy'));
  if (process.platform === 'win32') candidates.push(path.join(local, 'agy', 'bin', 'agy.exe'), managedCli);
  return candidates.find(file => fs.statSync(file, { throwIfNoEntry: false })?.isFile());
}

export function selectAgyCli(credentials: GlobalCredentials) {
  if (credentials.antigravityMode === 'sdk') return undefined;
  const cli = resolveAgyCli(credentials.agyCliPath);
  if (!cli && credentials.antigravityMode === 'cli') throw new Error('未找到 Antigravity CLI，请安装官方 CLI 并在「设置 → 通道与凭据」指定路径。');
  return cli;
}

export async function probeAntigravity(credentials: GlobalCredentials) {
  const options = { windowsHide: true, timeout: 6000, cwd: os.homedir(), maxBuffer: 65536 };
  const name = 'antigravity' as const;
  let command = 'agy';
  try {
    const cli = selectAgyCli(credentials);
    if (cli) {
      const { stdout } = await run(cli, ['--version'], options);
      return { name, command, available: true, resolvedPath: cli, version: `CLI ${stdout.trim().slice(0, 40)}` };
    }
    command = credentials.pythonPath.trim() || defaultPython;
    const script = 'from google.antigravity import Agent, CapabilitiesConfig, LocalAgentConfig; from importlib.metadata import version; print(version("google-antigravity"))';
    const { stdout } = await run(command, ['-c', script], options);
    return { name, command, available: true, resolvedPath: command, version: `Python SDK ${stdout.trim().slice(0, 40)}` };
  } catch (error) {
    const hint = command === 'agy' ? (error instanceof Error && error.message.startsWith('Antigravity CLI 路径')
      ? error.message : 'CLI 不可用，请检查路径或安装') : '未检测到 SDK，可安装 Antigravity CLI';
    return { name, command, available: false, resolvedPath: '', version: '未检测到', hint };
  }
}

type Download = (url: string, init: RequestInit) => Promise<Response>;

async function* download(fetcher: Download, url: string, limit: number) {
  const response = await fetcher(url, { credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(300_000) });
  if (!response.ok || !response.body) throw new Error(`下载 Antigravity CLI 失败：HTTP ${response.status}`);
  const reader = response.body.getReader();
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw new Error('Antigravity 下载文件超过大小限制。');
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function downloadAgyCli(fetcher: Download, destination: string) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of download(fetcher, manifestUrl, 65536)) chunks.push(chunk);
  const { url, sha512 } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (typeof url !== 'string' || !/^https:\/\/storage\.googleapis\.com\/antigravity-public\/antigravity-cli\/[\d.-]+\/windows-x64\/cli_windows_x64\.exe$/.test(url) ||
      typeof sha512 !== 'string' || !/^[a-f0-9]{128}$/i.test(sha512)) throw new Error('无法识别 Google 发布的 Windows x64 下载信息。');
  const hash = createHash('sha512');
  const file = fs.createWriteStream(destination, { flags: 'wx' });
  await pipeline(download(fetcher, url, 512 * 1024 * 1024), async function* (source) {
    for await (const chunk of source) {
      hash.update(chunk);
      yield chunk;
    }
  }, file);
  if (hash.digest('hex') !== sha512.toLowerCase()) throw new Error('Antigravity CLI 的 SHA-512 校验失败。');
}

export async function installAgyCli(fetcher: Download) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('自动安装仅支持 Windows x64。');
  const directory = path.dirname(managedCli);
  await fs.promises.mkdir(directory, { recursive: true });
  const temporary = path.join(directory, `download-${randomUUID()}.exe`);
  try {
    await downloadAgyCli(fetcher, temporary);
    const verify = `$ErrorActionPreference='Stop'; $signature = Get-AuthenticodeSignature -LiteralPath $env:TRIO_AGY_DOWNLOAD; if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo('SimpleName', $false) -ne 'Google LLC') { exit 1 }`;
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    await run(powershell, ['-NoProfile', '-NonInteractive', '-Command', verify], {
      env: { ...process.env, PSModulePath: path.join(path.dirname(powershell), 'Modules'), TRIO_AGY_DOWNLOAD: temporary },
      timeout: 30000, windowsHide: true,
    }).catch(() => { throw new Error('无法验证 Google 数字签名，已取消安装。'); });
    await fs.promises.rename(temporary, managedCli);
    return managedCli;
  } finally {
    await fs.promises.rm(temporary, { force: true });
  }
}
