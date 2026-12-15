import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const windows = process.platform === 'win32';
const dshName = /^dsh(?:\.exe|\.cmd|\.bat)?$/i;

function executable(file: string): boolean {
  try {
    if (windows && !/\.(exe|cmd|bat)$/i.test(file)) return false;
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

export function resolveDshCli(configured = '', env = process.env): string | undefined {
  const command = configured.trim().replace(/^"(.*)"$/, '$1') || 'dsh';
  if (path.isAbsolute(command)) return executable(command) ? command : undefined;
  if (/[\\/]/.test(command)) return undefined;

  const folders = (env.PATH || '').split(path.delimiter).map(folder => folder.replace(/^"|"$/g, ''));
  if (dshName.test(command)) {
    const home = (windows ? env.USERPROFILE : env.HOME) || os.homedir();
    const cli = path.join('runtime', 'cli', 'bin');
    if (windows) {
      const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      for (const root of [path.join(local, 'Programs'), env.ProgramFiles, env['ProgramFiles(x86)']]) {
        if (root) folders.push(path.join(root, 'DeepSeek Harness', 'resources', cli));
      }
      if (env.APPDATA) folders.push(path.join(env.APPDATA, 'npm'));
    } else if (process.platform === 'darwin') {
      for (const root of ['/Applications', path.join(home, 'Applications')]) {
        folders.push(path.join(root, 'DeepSeek Harness.app', 'Contents', 'Resources', cli));
      }
    } else {
      folders.push(path.join('/opt', 'DeepSeek Harness', 'resources', cli));
    }
    folders.push(path.join(home, '.dsh', 'bin'), path.join(home, '.local', 'bin'));
  }
  const names = windows && !path.extname(command) ? ['.exe', '.cmd', '.bat'].map(ext => command + ext) : [command];
  for (const folder of new Set(folders.filter(path.isAbsolute))) {
    for (const name of names) {
      const candidate = path.join(folder, name);
      if (executable(candidate)) return candidate;
    }
  }
}

export function defaultDshArgs(file: string) {
  return dshName.test(path.basename(file)) ? ['headless', '-'] : [];
}

export function dshCommand(file: string, args: string[]) {
  if (!windows || !/\.(cmd|bat)$/i.test(file)) return { bin: file, args, windowsVerbatimArguments: false };
  const parts = [file, ...args];
  if (parts.some(part => /["%!\r\n]/.test(part))) {
    throw new Error('dsh 批处理启动器不支持该路径或参数。请留空参数模板，通过标准输入传递任务。');
  }
  const line = parts.map(part => `"${part}"`).join(' ');
  return { bin: process.env.ComSpec || 'cmd.exe', args: ['/d', '/v:off', '/s', '/c', `"${line}"`], windowsVerbatimArguments: true };
}

export async function probeDshCli(configured: string) {
  const command = configured.trim() || 'dsh';
  const resolvedPath = resolveDshCli(command);
  const status = { name: 'dsh' as const, command, resolvedPath: resolvedPath || '' };
  if (!resolvedPath) {
    const hint = dshName.test(command) ? '未发现 dsh，请安装 DeepSeek Harness 或使用 API 通道' : '指定路径无效，清空后可自动检测';
    return { ...status, available: false, version: '未检测到', hint };
  }
  try {
    const launch = dshCommand(resolvedPath, ['--version']);
    const { stdout, stderr } = await run(launch.bin, launch.args, {
      windowsHide: true, windowsVerbatimArguments: launch.windowsVerbatimArguments, timeout: 6000, cwd: os.homedir(),
    });
    const version = (stdout || stderr).trim().split(/\r?\n/)[0].slice(0, 80) || '已检测到';
    return { ...status, available: true, version };
  } catch {
    return { ...status, available: false, version: '无法启动', hint: '已找到 dsh，但版本检测失败，请检查启动器' };
  }
}
