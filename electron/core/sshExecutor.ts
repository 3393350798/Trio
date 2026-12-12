import fs from 'node:fs';
import path from 'node:path';
import ssh2, { type ConnectConfig, type SFTPWrapper } from 'ssh2';

const { Client } = ssh2;

export interface SshBaseOptions {
  host: string;
  port?: number;
  username: string;
  password?: string;
  privateKeyPath?: string;
  passphrase?: string;
  timeoutMs?: number;
  extraEnv?: Record<string, string>;
}

export interface SshExecOptions extends SshBaseOptions {
  command: string;
}

export interface SshExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut?: boolean;
}

export interface SftpUploadOptions extends SshBaseOptions {
  worktreeRoot: string;
  localRelPath: string;
  remotePath: string;
}

export interface SftpDownloadOptions extends SshBaseOptions {
  worktreeRoot: string;
  remotePath: string;
  localRelPath: string;
}

export interface SftpTransferResult {
  ok: true;
  localRelPath: string;
  remotePath: string;
  bytes: number;
}

/**
 * Resolves in-memory masked secret placeholders (`$HUB_SECRET_N`, `${HUB_SECRET_N}`,
 * or bare `HUB_SECRET_N`) against `extraEnv` so raw credentials never persist to disk.
 */
export function resolveSecretRef(
  val: string | undefined,
  extraEnv?: Record<string, string>,
): string | undefined {
  if (val === undefined || val === null) return undefined;
  if (!extraEnv || Object.keys(extraEnv).length === 0) return val;

  const trimmed = val.trim();
  if (/^HUB_SECRET_\d+$/.test(trimmed) && Object.prototype.hasOwnProperty.call(extraEnv, trimmed)) {
    return extraEnv[trimmed];
  }

  return val.replace(/\$\{(HUB_SECRET_\d+)\}|\$(HUB_SECRET_\d+)/g, (match, braced, plain) => {
    const key = (braced || plain) as string;
    return Object.prototype.hasOwnProperty.call(extraEnv, key) ? extraEnv[key] : match;
  });
}

function resolveSafeWorktreePath(
  worktreeRoot: string,
  localRelPath: string,
): { fullPath: string; rel: string } {
  if (!localRelPath || !localRelPath.trim()) {
    throw new Error('localRelPath is required');
  }
  const rootResolved = path.resolve(worktreeRoot);
  const candidate = path.resolve(rootResolved, localRelPath);
  const relRaw = path.relative(rootResolved, candidate);
  if (relRaw === '..' || relRaw.startsWith(`..${path.sep}`) || path.isAbsolute(relRaw)) {
    throw new Error(`Path traversal blocked: "${localRelPath}" escapes worktree root`);
  }
  return {
    fullPath: candidate,
    rel: relRaw.replace(/\\/g, '/'),
  };
}

function buildConnectConfig(opts: SshBaseOptions): ConnectConfig {
  const host = (opts.host || '').trim();
  const username = (opts.username || '').trim();
  if (!host) throw new Error('SSH host is required');
  if (!username) throw new Error('SSH username is required');

  const resolvedPassword = resolveSecretRef(opts.password, opts.extraEnv);
  const resolvedPassphrase = resolveSecretRef(opts.passphrase, opts.extraEnv);
  const timeoutMs = Math.max(2_000, Number(opts.timeoutMs ?? 120_000));

  const config: ConnectConfig = {
    host,
    port: Number(opts.port ?? 22) || 22,
    username,
    readyTimeout: Math.min(timeoutMs, 30_000),
  };

  if (resolvedPassword !== undefined && resolvedPassword !== '') {
    config.password = resolvedPassword;
  }

  if (opts.privateKeyPath && opts.privateKeyPath.trim()) {
    const keyPath = opts.privateKeyPath.trim();
    if (!fs.existsSync(keyPath)) {
      throw new Error(`SSH private key file not found: ${keyPath}`);
    }
    config.privateKey = fs.readFileSync(keyPath);
    if (resolvedPassphrase) {
      config.passphrase = resolvedPassphrase;
    }
  }

  return config;
}

async function withSshConnection<T>(
  opts: SshBaseOptions,
  fn: (client: InstanceType<typeof Client>, timeoutMs: number) => Promise<T>,
): Promise<T> {
  const config = buildConnectConfig(opts);
  const timeoutMs = Math.max(2_000, Number(opts.timeoutMs ?? 120_000));
  const client = new Client();

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const onClose = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('SSH connection closed before ready'));
    };
    const cleanup = () => {
      client.off('ready', onReady);
      client.off('error', onError);
      client.off('close', onClose);
    };

    client.once('ready', onReady);
    client.once('error', onError);
    client.once('close', onClose);
    client.connect(config);
  });

  try {
    return await fn(client, timeoutMs);
  } finally {
    try {
      client.end();
    } catch {
      // ignore close errors
    }
  }
}

function openSftp(client: InstanceType<typeof Client>): Promise<SFTPWrapper> {
  return new Promise((resolve, reject) => {
    client.sftp((err, sftp) => {
      if (err) reject(err);
      else resolve(sftp);
    });
  });
}

export async function sshExec(opts: SshExecOptions): Promise<SshExecResult> {
  const command = resolveSecretRef(opts.command, opts.extraEnv) ?? '';
  if (!command.trim()) {
    throw new Error('SSH command is required');
  }

  return withSshConnection(opts, (client, timeoutMs) => {
    return new Promise<SshExecResult>((resolve, reject) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let timedOut = false;

      const timer = setTimeout(() => {
        if (settled) return;
        timedOut = true;
        settled = true;
        try {
          client.end();
        } catch {
          // ignore
        }
        resolve({
          exitCode: 124,
          stdout: stdout.slice(0, 64_000),
          stderr: `${stderr}\n[SSH command timed out after ${timeoutMs}ms]`.trim().slice(0, 32_000),
          timedOut: true,
        });
      }, timeoutMs);

      client.exec(command, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(err);
          }
          return;
        }

        stream.on('data', (chunk: Buffer | string) => {
          if (stdout.length < 64_000) {
            stdout += chunk.toString();
          }
        });

        stream.stderr.on('data', (chunk: Buffer | string) => {
          if (stderr.length < 32_000) {
            stderr += chunk.toString();
          }
        });

        stream.on('close', (code: number | null | undefined) => {
          clearTimeout(timer);
          if (settled) return;
          settled = true;
          resolve({
            exitCode: typeof code === 'number' ? code : 0,
            stdout: stdout.slice(0, 64_000),
            stderr: stderr.slice(0, 32_000),
            timedOut,
          });
        });

        stream.on('error', (streamErr: Error) => {
          clearTimeout(timer);
          if (settled) return;
          settled = true;
          reject(streamErr);
        });
      });
    });
  });
}

export async function sftpUpload(opts: SftpUploadOptions): Promise<SftpTransferResult> {
  const { fullPath, rel } = resolveSafeWorktreePath(opts.worktreeRoot, opts.localRelPath);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    throw new Error(`Local file not found for SFTP upload: ${rel}`);
  }
  const remotePath = (opts.remotePath || '').trim();
  if (!remotePath) {
    throw new Error('remotePath is required for SFTP upload');
  }
  const bytes = fs.statSync(fullPath).size;

  await withSshConnection(opts, async (client, timeoutMs) => {
    const sftp = await openSftp(client);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`SFTP upload timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      sftp.fastPut(fullPath, remotePath, (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    });
  });

  return {
    ok: true,
    localRelPath: rel,
    remotePath,
    bytes,
  };
}

export async function sftpDownload(opts: SftpDownloadOptions): Promise<SftpTransferResult> {
  const { fullPath, rel } = resolveSafeWorktreePath(opts.worktreeRoot, opts.localRelPath);
  const remotePath = (opts.remotePath || '').trim();
  if (!remotePath) {
    throw new Error('remotePath is required for SFTP download');
  }

  fs.mkdirSync(path.dirname(fullPath), { recursive: true });

  await withSshConnection(opts, async (client, timeoutMs) => {
    const sftp = await openSftp(client);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`SFTP download timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      sftp.fastGet(remotePath, fullPath, (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    });
  });

  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    throw new Error(`SFTP download verification failed: local file missing at ${rel}`);
  }

  return {
    ok: true,
    localRelPath: rel,
    remotePath,
    bytes: fs.statSync(fullPath).size,
  };
}
