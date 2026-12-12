import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { app, nativeImage, Notification, shell, type NativeImage, type Tray } from 'electron';
import type { DesktopToastPayload } from './core/types.ts';

export const APP_USER_MODEL_ID = 'com.aihub.controlplane';
const APP_DISPLAY_NAME = 'Trio';
const execFileAsync = promisify(execFile);

export function createAppIcon(size: 16 | 64): NativeImage {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 16;
  const border = [0x5b, 0x52, 0x52, 0xff];
  const core = [0xf5, 0xf4, 0xf4, 0xff];
  const accent = [0xf8, 0xbd, 0x38, 0xff];
  const background = [0x1b, 0x16, 0x16, 0xff];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const col = Math.floor(x / scale);
      const row = Math.floor(y / scale);
      const side = col === 0 || col === 15;
      const edge = row === 0 || row === 15;
      if (side && edge) continue;

      let color = background;
      if (side || edge || ((col === 1 || col === 14) && (row === 1 || row === 14))) {
        color = border;
      } else if (col >= 7 && col <= 8 && row >= 7 && row <= 8) {
        color = core;
      } else if (col >= 5 && col <= 10 && row >= 5 && row <= 10) {
        color = accent;
      }
      pixels.set(color, (y * size + x) * 4);
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: size, height: size });
}

interface DesktopToastOptions {
  isSmokeTest: boolean;
  dataRoot: string;
  getTray?: () => Tray | null;
  onToastClick: (payload: DesktopToastPayload) => void;
}

export class DesktopToastManager {
  private readonly options: DesktopToastOptions;
  private readonly icon?: NativeImage;
  private windowsRegistration?: Promise<void>;
  private latestPayload?: DesktopToastPayload;
  private readonly notifications = new Set<Notification>();
  private destroyed = false;

  constructor(options: DesktopToastOptions) {
    this.options = options;
    if (options.isSmokeTest || process.platform !== 'win32') return;

    this.icon = createAppIcon(64);
    this.windowsRegistration = this.registerWindowsAppId(this.icon).finally(() => {
      this.windowsRegistration = undefined;
    });
  }

  private async registerWindowsAppId(icon: NativeImage): Promise<void> {
    const key = 'HKCU\\Software\\Classes\\AppUserModelId\\' + APP_USER_MODEL_ID;
    const dataRoot = path.resolve(this.options.dataRoot);
    const iconPath = path.join(dataRoot, 'ai-hub-icon.png');
    const values = [['DisplayName', APP_DISPLAY_NAME], ['IconBackgroundColor', 'FF16161B']];

    try {
      await fs.mkdir(dataRoot, { recursive: true });
      await fs.writeFile(iconPath, icon.toPNG());
      values.push(['IconUri', iconPath]);
    } catch {
      // The notification can still use the in-memory icon.
    }

    await Promise.allSettled(values.map(([name, value]) =>
      execFileAsync('reg.exe', ['add', key, '/v', name, '/t', 'REG_SZ', '/d', value, '/f'], { windowsHide: true }),
    ));

    const appData = process.env.APPDATA;
    const isPackaged = app.isPackaged || path.basename(process.execPath).toLowerCase() === 'trio.exe';
    if (!appData || !isPackaged) return;

    const shortcutPath = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', APP_DISPLAY_NAME + '.lnk');
    const shortcut = {
      target: process.execPath,
      cwd: path.dirname(process.execPath),
      description: APP_DISPLAY_NAME,
      appUserModelId: APP_USER_MODEL_ID,
    };
    try {
      await fs.mkdir(path.dirname(shortcutPath), { recursive: true });
      if (!shell.writeShortcutLink(shortcutPath, 'create', shortcut)) {
        shell.writeShortcutLink(shortcutPath, 'update', shortcut);
      }
    } catch {
      // Shortcut registration is best-effort for the current Windows user.
    }
  }

  show(payload: DesktopToastPayload): void {
    if (this.options.isSmokeTest || this.destroyed) return;
    this.latestPayload = payload;

    if (this.windowsRegistration) {
      void this.windowsRegistration.then(() => this.showNativeNotification(payload));
      return;
    }
    this.showNativeNotification(payload);
  }

  private showNativeNotification(payload: DesktopToastPayload): void {
    if (this.destroyed) return;
    const body = payload.body.slice(0, 200);
    const fallbackBalloon = () => {
      if (this.destroyed) return;
      const tray = this.options.getTray?.();
      if (!tray || tray.isDestroyed()) return;
      try {
        tray.displayBalloon({
          iconType: payload.kind === 'error' ? 'error' : payload.kind === 'attention' ? 'warning' : 'info',
          title: payload.title,
          content: body,
        });
      } catch {
        // The Windows tray may be unavailable in restricted sessions.
      }
    };

    if (!Notification.isSupported()) {
      fallbackBalloon();
      return;
    }

    let notification: Notification;
    try {
      notification = new Notification({
        title: payload.title,
        body,
        ...(this.icon ? { icon: this.icon } : {}),
        silent: false,
      });
    } catch {
      fallbackBalloon();
      return;
    }

    this.notifications.add(notification);
    const release = () => { this.notifications.delete(notification); };
    // Windows also emits 'close' on banner timeout, before an Action Center click.
    if (process.platform !== 'win32') notification.once('close', release);
    notification.once('click', () => {
      release();
      if (!this.destroyed) this.options.onToastClick(payload);
    });
    notification.once('failed', () => {
      release();
      fallbackBalloon();
    });
    try {
      notification.show();
    } catch {
      release();
      fallbackBalloon();
    }
  }

  handleBalloonClick(): void {
    if (!this.destroyed && this.latestPayload) this.options.onToastClick(this.latestPayload);
  }

  destroy(): void {
    this.destroyed = true;
    this.latestPayload = undefined;
    // Explicitly closing Windows notifications would remove them from Action Center.
    if (process.platform !== 'win32') {
      for (const notification of this.notifications) notification.close();
    }
    this.notifications.clear();
  }
}
