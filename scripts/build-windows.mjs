import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildInstallerArtwork } from './windows-branding.mjs';
import { version } from './release-manifest.mjs';
import './build-exe.mjs';

const release = path.resolve('release');
const appDir = path.join(release, 'Trio');
const base = `Trio-v${version}-windows-${process.arch}`;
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
  '/V2', '/INPUTCHARSET', 'UTF8', `/DVERSION=${version}`, `/DARCH=${process.arch}`, `/DOUT=${release}`, 'scripts/installer.nsi',
], { stdio: 'inherit' });
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; ` +
  `$zip=Join-Path $PWD '${base}.zip'; if(Test-Path -LiteralPath $zip){ Remove-Item -LiteralPath $zip }; ` +
  `[IO.Compression.ZipFile]::CreateFromDirectory((Join-Path $PWD 'Trio'), $zip, 'Optimal', $true)`],
{ cwd: release, stdio: 'inherit', windowsHide: true });
