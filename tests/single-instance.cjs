const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { app, BrowserWindow } = require('electron');

process.env.AI_HUB_SMOKE_TEST = '1';
const sharedProfile = process.env.TRIO_TEST_INSTANCE_PROFILE;
const setPath = app.setPath.bind(app);
app.setPath = (name, value) => {
  if (name !== 'userData') return setPath(name, value);
  assert.equal(path.dirname(value), os.tmpdir());
  assert.match(path.basename(value), /^ai-hub-smoke-[a-zA-Z0-9]{6}$/);
  if (sharedProfile) fs.rmdirSync(value);
  return setPath(name, sharedProfile || value);
};

BrowserWindow.prototype.loadFile = async () => {};
app.once('browser-window-created', (_event, window) => {
  if (sharedProfile) return app.exit(2);
  window.setSkipTaskbar(true);
  window.setPosition(-10000, -10000);
  setImmediate(() => run(window).then(() => app.quit()).catch(error => {
    console.error(error);
    app.exit(1);
  }));
});

async function run(window) {
  const profile = app.getPath('userData');
  let notifications = 0;
  app.on('second-instance', () => { notifications += 1; });
  async function launchAgain() {
    const child = spawn(process.execPath, [__filename], {
      env: { ...process.env, TRIO_TEST_INSTANCE_PROFILE: profile }, stdio: 'inherit', windowsHide: true,
    });
    const [code] = await once(child, 'exit', { signal: AbortSignal.timeout(15000) });
    assert.equal(code, 0, 'duplicate must exit before creating a window');
  }
  async function checkWindow(expected) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (notifications === expected && window.isVisible() && !window.isMinimized()) break;
      await delay(30);
    }
    assert.equal(notifications, expected);
    assert.equal(window.isVisible(), true);
    assert.equal(window.isMinimized(), false);
    assert.deepEqual(BrowserWindow.getAllWindows().map(item => item.id), [window.id]);
  }
  assert.equal(app.hasSingleInstanceLock(), true);
  assert.equal(window.isVisible(), false);
  await launchAgain();
  await checkWindow(1);
  const minimized = once(window, 'minimize', { signal: AbortSignal.timeout(5000) });
  window.minimize();
  await minimized;
  await launchAgain();
  await checkWindow(2);
  window.hide();
  await Promise.all([launchAgain(), launchAgain()]);
  await checkWindow(4);
  console.log('[SINGLE_INSTANCE] PASS: hidden, minimized and simultaneous launches reuse the first window');
}

require('../dist-electron/main.cjs');
