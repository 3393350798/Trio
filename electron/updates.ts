import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, ipcMain, net, shell, type BrowserWindow } from 'electron';
import type { HubDatabase } from './core/db.ts';
import { RELEASES, TrioUpdater, type UpdateAction } from './core/updater.ts';

export function registerUpdates(db: HubDatabase, getWindow: () => BrowserWindow | null, busy: () => boolean, smoke: boolean) {
  const root = path.dirname(process.execPath);
  const cache = path.join(app.getPath('userData'), 'updates');
  const packaged = app.isPackaged && process.platform === 'win32' && process.arch === 'x64' &&
    path.basename(process.execPath).toLowerCase() === 'trio.exe';
  const mode = !packaged ? 'source' : fs.existsSync(path.join(root, 'Uninstall-Trio.exe')) ? 'installed' : 'portable';
  const updater = new TrioUpdater({ current: app.getVersion(), mode, automatic: db.getAutoUpdateCheck() }, {
    cache, busy,
    fetch: (url, init) => smoke ? Promise.reject(new Error('offline')) : net.fetch(url, init),
    saveAutomatic: enabled => db.setAutoUpdateCheck(enabled),
    notify: state => {
      const window = getWindow();
      if (window && !window.isDestroyed()) window.webContents.send('hub:update-state', state);
    },
    confirm: async version => {
      const window = getWindow();
      if (!window || window.isDestroyed() || smoke) return false;
      const answer = await dialog.showMessageBox(window, {
        type: 'question', title: '更新 Trio', message: `退出并更新到 v${version}？`,
        detail: `请先保存未提交的输入。${mode === 'portable' ? '将原地更新便携版，不创建快捷方式。' : '将更新当前安装目录。'}更新完成后会重新打开 Trio。`,
        buttons: ['稍后', '更新并重启'], defaultId: 0, cancelId: 0,
      });
      return answer.response === 1;
    },
    install: file => new Promise<void>((resolve, reject) => {
      const child = spawn(file, ['/S', `/UPDATE=${process.pid}`], {
        detached: true, stdio: 'ignore', cwd: path.dirname(file),
        env: { ...process.env, TRIO_UPDATE_DIR: root },
      });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
        app.quit();
      });
    }),
  });

  ipcMain.handle('hub:update', async (event, action: UpdateAction) => {
    const contents = getWindow()?.webContents;
    if (!contents || event.sender !== contents || event.senderFrame !== contents.mainFrame) throw new Error('无效的窗口');
    if (action === 'releases' && !smoke) await shell.openExternal(`${RELEASES}/latest`);
    return updater.act(action);
  });
  if (!smoke) {
    updater.start();
    void fs.promises.readdir(cache, { withFileTypes: true }).then(async entries => {
      for (const entry of entries) {
        if (!entry.isDirectory() || !/^trio-[a-zA-Z0-9]{6}$/.test(entry.name)) continue;
        const folder = path.join(cache, entry.name);
        const file = path.join(folder, 'Trio-setup.exe');
        const info = await fs.promises.stat(file).catch(() => null);
        if (info && Date.now() - info.mtimeMs > 86_400_000) await fs.promises.unlink(file).catch(() => {});
        await fs.promises.rmdir(folder).catch(() => {});
      }
    }).catch(() => {});
  }
  return () => {
    updater.stop();
    ipcMain.removeHandler('hub:update');
  };
}
