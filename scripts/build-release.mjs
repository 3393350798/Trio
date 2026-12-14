import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { buildInstallerArtwork } from './windows-branding.mjs';

if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Requires Windows x64');
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a stable x.y.z version');
const release = path.resolve('release');
const appDir = path.join(release, 'Trio');
const base = `Trio-v${version}-windows-x64`;
const files = fs.readdirSync(appDir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile()).map(entry => path.relative(appDir, path.join(entry.parentPath, entry.name))).sort();
if (files.some(file => !/^[\w. \\-]+$/.test(file))) throw new Error('Unexpected installer path');
const folders = new Set();
for (const file of files) {
  for (let dir = path.dirname(file); dir !== '.'; dir = path.dirname(dir)) folders.add(dir);
}
const dirs = [...folders].sort();
const macros = [
  '!macro ReplaceFiles',
  ...dirs.flatMap(dir => [`CreateDirectory "$INSTDIR\\${dir}"`, `CreateDirectory "$Stage\\old\\${dir}"`]),
  ...files.map(file => `!insertmacro ReplaceOne "${file}"`),
  '!macroend',
  '!macro RestoreFiles',
  ...files.map(file => `!insertmacro RestoreOne "${file}"`),
  '!macroend',
  '!macro RemoveFiles',
  ...files.map(file => `Delete "$INSTDIR\\${file}"`),
  ...dirs.reverse().map(dir => `RMDir "$INSTDIR\\${dir}"`),
  '!macroend',
];
fs.writeFileSync(path.join(release, 'files.nsh'), macros.join('\r\n') + '\r\n');
buildInstallerArtwork(release);
execFileSync(process.env.MAKENSIS || 'makensis.exe', [
  '/V2', '/INPUTCHARSET', 'UTF8', `/DVERSION=${version}`, `/DOUT=${release}`, 'scripts/installer.nsi',
], { stdio: 'inherit' });
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; ` +
  `$zip=Join-Path $PWD '${base}.zip'; if(Test-Path -LiteralPath $zip){ Remove-Item -LiteralPath $zip }; ` +
  `[IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $PWD 'Trio'), $zip, 'Optimal', $true)`],
{ cwd: release, stdio: 'inherit', windowsHide: true });

const assets = [`${base}-setup.exe`, `${base}.zip`].map(name => {
  const data = fs.readFileSync(path.join(release, name));
  return { name, size: data.length, digest: `sha256:${createHash('sha256').update(data).digest('hex')}`,
    browser_download_url: `https://github.com/3393350798/Trio/releases/download/v${version}/${name}` };
});
const manifest = { tag_name: `v${version}`, draft: false, prerelease: false,
  body: process.env.TRIO_RELEASE_NOTES || '请在 GitHub 发布页查看此版本的更新说明。', assets };
fs.writeFileSync(path.join(release, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(release, 'SHA256SUMS.txt'), assets.map(asset => `${asset.digest.slice(7)}  ${asset.name}\n`).join(''));
console.log('Windows release ready:', assets);
