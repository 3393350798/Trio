import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { HubDatabase } from '../electron/core/db.ts';
import { parseRelease, RELEASES, TrioUpdater, updateTarget, type UpdateState } from '../electron/core/updater.ts';

const content = 'verified test data';
function manifest(version = '1.10.0') {
  const name = `Trio-v${version}-windows-x64-setup.exe`;
  return { tag_name: `v${version}`, draft: false, prerelease: false, body: '更新说明', assets: [{
    name, size: content.length, digest: 'sha256:' + createHash('sha256').update(content).digest('hex'),
    browser_download_url: `${RELEASES}/download/v${version}/${name}`,
  }] };
}

function fixture(context: TestContext, mode: UpdateState['mode'] = 'portable') {
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'trio-update-test-'));
  const calls: string[] = [];
  const changes: UpdateState[] = [];
  const mock = {
    busy: false, consent: true, data: content, offline: false, fallback: false, installed: '', version: '1.10.0',
    confirm: async () => mock.consent,
  };
  const updater = new TrioUpdater({ current: '1.9.1', mode, automatic: true }, {
    cache, busy: () => mock.busy, saveAutomatic: () => {}, notify: state => changes.push(state),
    confirm: () => mock.confirm(), install: async file => { mock.installed = fs.readFileSync(file, 'utf8'); },
    fetch: async (url, options) => {
      assert.equal(options.credentials, 'omit');
      calls.push(url);
      if (mock.offline || (mock.fallback && url.endsWith('.json'))) throw new Error('offline');
      return url.endsWith('.exe') ? new Response(mock.data) : Response.json(manifest(mock.version));
    },
  });
  context.after(() => {
    updater.stop();
    fs.rmSync(cache, { force: true, recursive: true });
  });
  return { updater, mock, cache, calls, changes };
}

test('only newer stable releases with the exact repository, asset, size and digest qualify', () => {
  assert.equal(parseRelease(manifest(), '1.9.1')?.version, '1.10.0');
  for (const current of ['1.10.0', '1.10.1', '2.0.0']) assert.equal(parseRelease(manifest(), current), null);
  for (const version of ['1.10.0-rc.1', '01.2.3', '2.0', '../2.0.0']) assert.throws(() => parseRelease(manifest(version), '1.0.0'));
  for (const patch of [{ prerelease: true }, { draft: true }, { assets: [] }]) {
    assert.throws(() => parseRelease({ ...manifest(), ...patch }, '1.0.0'));
  }
  for (const patch of [{ name: 'other.exe' }, { browser_download_url: 'https://example.org/app.exe' },
    { size: 0 }, { size: 2 ** 31 }, { digest: 'sha256:abcd' }]) {
    const release = manifest();
    Object.assign(release.assets[0], patch);
    assert.throws(() => parseRelease(release, '1.0.0'));
  }
});

test('legacy manifests upgrade through the canonical repository only', () => {
  const release = manifest('1.2.0');
  const asset = release.assets[0];
  const canonical = 'https://github.com/ZaneLiu114514/Trio/releases/download/v1.2.0/Trio-v1.2.0-windows-x64-setup.exe';
  assert.equal(asset.browser_download_url, canonical);
  asset.browser_download_url = canonical.replace('ZaneLiu114514', '3393350798');
  assert.equal(parseRelease(release, '1.1.1')?.url, canonical);
  asset.browser_download_url = canonical.replace('ZaneLiu114514', 'different-owner');
  assert.throws(() => parseRelease(release, '1.1.1'));
});

test('choose the native package and reject other platforms, architectures and the legacy host', () => {
  assert.equal(updateTarget('linux', 'riscv64', false), undefined);
  assert.equal(updateTarget('freebsd', 'x64', false), undefined);
  for (const arch of ['arm64', 'x64']) {
    for (const [platform, appImage, suffix] of [
      ['win32', false, `windows-${arch}-setup.exe`], ['darwin', false, `macos-${arch}.dmg`],
      ['linux', true, `linux-${arch}.AppImage`], ['linux', false, `linux-${arch}.deb`],
    ] as const) {
      const target = updateTarget(platform, arch, appImage);
      assert.equal(target, suffix);
      const release = manifest();
      if (suffix !== 'windows-x64-setup.exe') assert.throws(() => parseRelease(release, '1.0.0', target));
      const asset = release.assets[0];
      asset.name = `Trio-v1.10.0-${suffix}`;
      asset.browser_download_url = `${RELEASES}/download/v1.10.0/${asset.name}`;
      assert.equal(parseRelease(release, '1.0.0', target)?.name, asset.name);
      if (suffix !== 'windows-x64-setup.exe') {
        asset.browser_download_url = asset.browser_download_url.replace('ZaneLiu114514', '3393350798');
        assert.throws(() => parseRelease(release, '1.0.0', target));
      }
    }
  }
});

test('manual retry, fallback to API, no downgrade or download in source mode', async context => {
  const { updater, mock, calls } = fixture(context, 'source');
  mock.offline = true;
  assert.equal((await updater.act('check')).phase, 'error');
  mock.offline = false;
  mock.fallback = true;
  mock.version = '1.8.0';
  assert.equal((await updater.act('check')).phase, 'current');
  mock.version = '1.9.2';
  assert.equal((await updater.act('check')).phase, 'available');
  assert.equal(calls.length, 6);
  await updater.act('download');
  assert.equal(calls.length, 6);
});

test('manual installation preserves the artifact name, verifies it again and never restarts', async context => {
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'trio-manual-test-'));
  const release = manifest();
  const target = 'macos-arm64.dmg';
  const name = `Trio-v1.10.0-${target}`;
  const url = `${RELEASES}/download/v1.10.0/${name}`;
  Object.assign(release.assets[0], { name, browser_download_url: url });
  const opened: string[] = [];
  const updater = new TrioUpdater({ current: '1.9.1', mode: 'manual', automatic: true }, {
    target, cache, busy: () => false, saveAutomatic: () => {}, notify: () => {},
    confirm: async () => true, install: async file => { opened.push(file); },
    fetch: async address => address === url ? new Response(content) : Response.json(release),
  });
  context.after(() => {
    updater.stop();
    fs.rmSync(cache, { force: true, recursive: true });
  });
  assert.equal((await updater.act('check')).phase, 'available');
  assert.equal((await updater.act('download')).phase, 'ready');
  assert.equal(opened.length, 0);
  assert.equal((await updater.act('install')).phase, 'ready');
  assert.equal(path.basename(opened[0]), name);
  fs.writeFileSync(opened[0], 'changed');
  assert.equal((await updater.act('install')).phase, 'available');
  assert.equal(opened.length, 1);
});

test('scheduled checks respect preference and do not auto-download', async context => {
  const { updater, calls } = fixture(context);
  updater.start(5);
  await updater.act('disable');
  await delay(30);
  assert.deepEqual(calls, []);
  await updater.act('enable');
  updater.start(2);
  await delay(30);
  assert.equal((await updater.act('status')).phase, 'available');
  assert.deepEqual(calls, [`${RELEASES}/latest/download/latest.json`]);
});

test('auto-check preference survives reopening the SQLite profile', context => {
  const { cache } = fixture(context);
  const file = path.join(cache, 'profile.sqlite');
  const original = new HubDatabase(file);
  assert.equal(original.getAutoUpdateCheck(), true);
  original.setAutoUpdateCheck(false);
  original.close();
  const reopened = new HubDatabase(file);
  assert.equal(reopened.getAutoUpdateCheck(), false);
  reopened.close();
});

test('bad download size or SHA-256 is discarded, retry works, changed file cannot install', async context => {
  const { updater, mock, cache, changes } = fixture(context);
  await updater.act('check');
  for (const data of ['short', content + 'x', content.toUpperCase()]) {
    mock.data = data;
    assert.equal((await updater.act('download')).phase, 'available');
    assert.deepEqual(fs.readdirSync(cache), []);
  }
  mock.data = content;
  assert.equal((await updater.act('download')).phase, 'ready');
  assert.ok(changes.some(state => state.progress === 99));
  fs.writeFileSync(path.join(cache, fs.readdirSync(cache)[0], 'Trio-setup.exe'), 'changed');
  assert.equal((await updater.act('install')).phase, 'available');
  assert.equal(mock.installed, '');
});

for (const mode of ['portable', 'installed'] as const) {
  test(`${mode} update requires explicit confirmation and checks work twice`, async context => {
    const { updater, mock, calls } = fixture(context, mode);
    await updater.act('install');
    await Promise.all([updater.act('check'), updater.act('check')]);
    await Promise.all([updater.act('download'), updater.act('download')]);
    assert.equal(calls.length, 2);
    mock.busy = true;
    assert.match((await updater.act('install')).message!, /任务/);
    mock.busy = false;
    mock.consent = false;
    assert.equal((await updater.act('install')).phase, 'ready');
    mock.confirm = async () => { mock.busy = true; return true; };
    assert.match((await updater.act('install')).message!, /任务/);
    assert.equal(mock.installed, '');
    mock.busy = false;
    mock.confirm = async () => true;
    await updater.act('install');
    assert.equal(mock.installed, content);
  });
}
