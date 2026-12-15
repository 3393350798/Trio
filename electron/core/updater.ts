import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

export const RELEASES = 'https://github.com/ZaneLiu114514/Trio/releases';
const SOURCES = [`${RELEASES}/latest/download/latest.json`, 'https://api.github.com/repos/ZaneLiu114514/Trio/releases/latest'];
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const CHECK_INTERVAL = 6 * 60 * 60 * 1000;

type Arch = 'x64' | 'arm64';
export type UpdateTarget = `windows-${Arch}-setup.exe` | `macos-${Arch}.dmg` | `linux-${Arch}.${'deb' | 'AppImage'}`;

export function updateTarget(platform: NodeJS.Platform, arch: string, appImage: boolean): UpdateTarget | undefined {
  if (arch !== 'x64' && arch !== 'arm64') return;
  if (platform === 'win32') return `windows-${arch}-setup.exe`;
  if (platform === 'darwin') return `macos-${arch}.dmg`;
  if (platform === 'linux') return `linux-${arch}.${appImage ? 'AppImage' : 'deb'}`;
}

export type UpdateAction = 'status' | 'enable' | 'disable' | 'check' | 'download' | 'install' | 'releases';
export type UpdateState = {
  current: string;
  mode: 'installed' | 'portable' | 'manual' | 'source';
  automatic: boolean;
  phase: 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'ready' | 'installing' | 'error';
  latest?: string;
  notes?: string;
  progress?: number;
  message?: string;
};

type Release = { version: string; name: string; url: string; size: number; hash: string; notes: string };
type Dependencies = {
  target?: UpdateTarget;
  fetch: (url: string, options: RequestInit) => Promise<Response>;
  cache: string;
  busy: () => boolean;
  confirm: (version: string) => Promise<boolean>;
  install: (file: string) => Promise<void>;
  notify: (state: UpdateState) => void;
  saveAutomatic: (enabled: boolean) => void;
};

export function parseRelease(data: unknown, current: string, target: UpdateTarget = 'windows-x64-setup.exe'): Release | null {
  const payload = data as Record<string, unknown>;
  if (payload?.draft !== false || payload.prerelease !== false || typeof payload.tag_name !== 'string' ||
    !payload.tag_name.startsWith('v') || !VERSION.test(current)) throw new Error('版本信息无效');
  const version = payload.tag_name.slice(1);
  if (!VERSION.test(version)) throw new Error('请使用正式版更新');
  const previous = current.split('.').map(Number);
  const difference = version.split('.').map((part, index) => Number(part) - previous[index]).find(value => value !== 0);
  if (!difference || difference < 0) return null;
  const name = `Trio-v${version}-${target}`;
  const url = `${RELEASES}/download/v${version}/${name}`;
  const asset = Array.isArray(payload.assets) && payload.assets.find(candidate => candidate?.name === name);
  const legacyUrl = `https://github.com/3393350798/Trio/releases/download/v${version}/${name}`;
  if (!asset || (asset.browser_download_url !== url && (target !== 'windows-x64-setup.exe' || asset.browser_download_url !== legacyUrl)) ||
    !Number.isSafeInteger(asset.size) || asset.size <= 0 ||
    asset.size > 512 * 1024 * 1024 || typeof asset.digest !== 'string' || !/^sha256:[0-9a-f]{64}$/i.test(asset.digest)) {
    throw new Error('缺少当前系统和架构可用的安装包');
  }
  return { version, name, url, size: asset.size, hash: asset.digest.slice(7).toLowerCase(),
    notes: typeof payload.body === 'string' ? payload.body.slice(0, 4000) : '' };
}

async function* readLimited(response: Response, limit: number) {
  if (!response.ok || !response.body) throw new Error('请求失败');
  const reader = response.body.getReader();
  let received = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      received += value.length;
      if (received > limit) throw new Error('响应过大');
      yield value;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export class TrioUpdater {
  private readonly deps: Dependencies;
  private state: UpdateState;
  private release?: Release;
  private file?: string;
  private timer?: NodeJS.Timeout;
  private readonly abort = new AbortController();

  constructor(initial: Omit<UpdateState, 'phase'>, deps: Dependencies) {
    this.deps = deps;
    this.state = { ...initial, phase: 'idle' };
  }

  start(delay = 15_000) {
    clearTimeout(this.timer);
    if (!this.state.automatic || this.state.mode === 'source' || this.abort.signal.aborted) return;
    this.timer = setTimeout(() => {
      if (['idle', 'current', 'error', 'available'].includes(this.state.phase)) void this.check(true);
      this.start(CHECK_INTERVAL);
    }, delay);
  }

  stop() {
    clearTimeout(this.timer);
    this.abort.abort();
  }

  private update(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch };
    if (!this.abort.signal.aborted) this.deps.notify(this.state);
  }

  async act(action: UpdateAction): Promise<UpdateState> {
    const { phase, mode } = this.state;
    if (action === 'enable' || action === 'disable') {
      const automatic = action === 'enable';
      this.deps.saveAutomatic(automatic);
      this.update({ automatic });
      this.start();
    } else if (action === 'check' && ['idle', 'current', 'error', 'available'].includes(phase)) {
      await this.check(false);
    } else if (action === 'download' && mode !== 'source' && phase === 'available' && this.release) {
      await this.download(this.release);
    } else if (action === 'install' && mode !== 'source' && phase === 'ready' && this.release && this.file) {
      await this.install(this.release, this.file);
    }
    return this.state;
  }

  private request(url: string, timeout: number) {
    return this.deps.fetch(url, { credentials: 'omit', cache: 'no-store',
      signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(timeout)]) });
  }

  private async check(background: boolean) {
    const previous = this.state;
    this.update({ phase: 'checking', message: undefined });
    for (const url of SOURCES) {
      if (this.abort.signal.aborted) return;
      try {
        const response = await this.request(url, 15_000);
        const parts = [];
        for await (const chunk of readLimited(response, 512 * 1024)) parts.push(chunk);
        const release = parseRelease(JSON.parse(Buffer.concat(parts).toString()), this.state.current, this.deps.target);
        this.release = release ?? undefined;
        this.update({ phase: release ? 'available' : 'current', latest: release?.version, notes: release?.notes });
        return;
      } catch {
        continue;
      }
    }
    if (background && previous.phase === 'available') this.update({ phase: 'available' });
    else this.update({ phase: 'error', latest: undefined, notes: undefined, message: '无法获取有效的正式版信息，请稍后重试或查看 GitHub 发布页。' });
  }

  private async download(release: Release) {
    this.update({ phase: 'downloading', message: undefined, progress: 0 });
    let folder: string | undefined;
    try {
      await mkdir(this.deps.cache, { recursive: true });
      folder = await mkdtemp(path.join(this.deps.cache, 'trio-'));
      const file = path.join(folder, this.state.mode === 'manual' ? release.name : 'Trio-setup.exe');
      const response = await this.request(release.url, 600_000);
      const digest = createHash('sha256');
      let bytes = 0;
      const stream = readLimited(response, release.size);
      const report = (progress: number) => {
        if (progress !== this.state.progress) this.update({ progress });
      };
      await pipeline(stream, async function* (chunks) {
        for await (const chunk of chunks) {
          bytes += chunk.length;
          digest.update(chunk);
          report(Math.min(99, Math.floor(bytes * 100 / release.size)));
          yield chunk;
        }
      }, createWriteStream(file, { flags: 'wx' }));
      if (bytes !== release.size || digest.digest('hex') !== release.hash) throw new Error('校验失败');
      this.file = file;
      this.update({ phase: 'ready', progress: 100 });
    } catch {
      if (folder) await rm(folder, { recursive: true, force: true }).catch(() => {});
      this.update({ phase: 'available', progress: undefined, message: '下载或 SHA-256 校验失败。已放弃此文件，请重新下载。' });
    }
  }

  private async install(release: Release, file: string) {
    const busyMessage = '有任务正在执行，请等任务结束后再更新。';
    this.update({ phase: 'installing', message: undefined });
    try {
      if (this.deps.busy()) return this.update({ phase: 'ready', message: busyMessage });
      if (!await this.deps.confirm(release.version)) return this.update({ phase: 'ready' });
      const digest = createHash('sha256');
      for await (const chunk of createReadStream(file)) digest.update(chunk);
      if (digest.digest('hex') !== release.hash) throw new Error('文件已改变');
      if (this.abort.signal.aborted) return;
      if (this.deps.busy()) return this.update({ phase: 'ready', message: busyMessage });
      await this.deps.install(file);
      if (this.state.mode === 'manual') this.update({ phase: 'ready', message: '请退出 Trio 后手动安装或替换应用。' });
    } catch {
      this.file = undefined;
      await rm(file, { force: true }).catch(() => {});
      this.update({ phase: 'available', message: '无法验证或启动更新程序，请重新下载或手动更新。' });
    }
  }
}
