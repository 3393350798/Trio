import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Resvg } from '@resvg/resvg-js';
import { version, writeManifest } from './release-manifest.mjs';

const platform = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform];
if (!platform || !['x64', 'arm64'].includes(process.arch)) throw new Error('Unsupported build platform');
const target = `${platform}-${process.arch}`;
const release = path.resolve('release');
const base = `Trio-v${version}-${target}`;

if (process.platform === 'win32') {
  await import('./build-windows.mjs');
} else {
  const require = createRequire(import.meta.url);
  const { build, Platform, Arch } = require('electron-builder');
  const desktop = process.platform === 'darwin' ? Platform.MAC : Platform.LINUX;
  const runtime = path.resolve('node_modules/electron/dist');
  if (!fs.existsSync(path.join(runtime, 'version'))) require('electron');
  const pkg = require('../package.json');
  if (fs.readFileSync(path.join(runtime, 'version'), 'utf8').trim().replace(/^v/, '') !== pkg.devDependencies.electron) {
    throw new Error('Unexpected Electron runtime version. Run npm ci and retry.');
  }
  fs.mkdirSync(release, { recursive: true });
  const stage = fs.mkdtempSync(path.join(release, 'stage-'));
  try {
    const metadata = {
      name: 'trio-desktop', productName: pkg.productName, version, license: pkg.license,
      main: pkg.main, description: pkg.description, author: 'Trio contributors', desktopName: 'trio.desktop',
      homepage: 'https://github.com/ZaneLiu114514/Trio',
    };
    fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify(metadata));
    fs.cpSync('dist', path.join(stage, 'dist'), { recursive: true });
    fs.mkdirSync(path.join(stage, 'dist-electron'));
    for (const file of ['main.cjs', 'preload.cjs', 'trio.png']) {
      fs.copyFileSync(path.join('dist-electron', file), path.join(stage, 'dist-electron', file));
    }
    const icon = path.join(release, 'icon.png');
    fs.writeFileSync(icon, new Resvg(fs.readFileSync('resources/trio.svg'), {
      fitTo: { mode: 'width', value: 1024 }, font: { loadSystemFonts: false },
    }).render().asPng());
    await build({
      targets: desktop.createTarget(platform === 'macos' ? ['dmg', 'zip'] : ['AppImage', 'deb'], Arch[process.arch]),
      publish: 'never',
      config: {
        appId: 'io.github.zaneliu114514.trio', productName: 'Trio',
        electronDist: runtime, electronVersion: pkg.devDependencies.electron, npmRebuild: false,
        directories: { app: stage, output: release }, artifactName: base + '.${ext}',
        files: ['dist/**/*', 'dist-electron/**/*', 'package.json', '!node_modules/**/*'],
        extraResources: [
          { from: 'resources/agy_bridge.py', to: 'agy_bridge.py' },
          { from: 'LICENSE', to: 'LICENSE-Trio.txt' },
        ],
        linux: { icon, executableName: 'trio', category: 'Development', syncDesktopName: true,
          maintainer: 'Trio contributors <ZaneLiu114514@users.noreply.github.com>' },
        mac: { icon, category: 'public.app-category.developer-tools', identity: '-' },
      },
    });
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
await writeManifest(release, [target]);
