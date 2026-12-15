import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { brandExecutable } from './windows-branding.mjs';

const projectRoot = path.resolve(process.cwd());
if (process.platform !== 'win32') throw new Error('Use npm run build:release on macOS or Linux');
const electronDistDir = path.dirname(createRequire(import.meta.url)('electron'));
const distDir = path.join(projectRoot, 'dist');
const distElectronDir = path.join(projectRoot, 'dist-electron');
const bridgeSrc = path.join(projectRoot, 'resources', 'agy_bridge.py');

const releaseRoot = path.join(projectRoot, 'release');
const appReleaseDir = path.join(releaseRoot, 'Trio');
const exeName = 'Trio.exe';
const targetExePath = path.join(appReleaseDir, exeName);
const shortcutPath = path.join(projectRoot, 'Trio.lnk');

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`[build-exe] Missing ${label}: ${targetPath}`);
  }
}

function cleanDirGracefully(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  } catch (err) {
    const code = err && typeof err === 'object' ? err.code : '';
    if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
      console.warn(`[build-exe] ${dirPath} appears locked (${code}); checking for running ${exeName}...`);
      if (process.platform === 'win32') {
        try {
          execFileSync('taskkill.exe', ['/F', '/IM', exeName], {
            stdio: 'ignore',
            windowsHide: true,
          });
        } catch {
          // Process may not be running or not killable; retry rmSync anyway
        }
        fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 6, retryDelay: 350 });
        return;
      }
    }
    throw err;
  }
}

function createWindowsShortcut(lnkPath, targetPath, workingDir) {
  if (process.platform !== 'win32') return;
  const esc = (s) => s.replace(/'/g, "''");
  const psScript = [
    '$WshShell = New-Object -ComObject WScript.Shell',
    `$Shortcut = $WshShell.CreateShortcut('${esc(lnkPath)}')`,
    `$Shortcut.TargetPath = '${esc(targetPath)}'`,
    `$Shortcut.WorkingDirectory = '${esc(workingDir)}'`,
    `$Shortcut.IconLocation = '${esc(targetPath)},0'`,
    "$Shortcut.Description = 'Trio · 三重奏 (Claude · Gemini · GPT)'",
    '$Shortcut.Save()',
  ].join('\r\n');

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    {
      stdio: 'inherit',
      windowsHide: true,
    },
  );
}

async function main() {
  assertExists(electronDistDir, 'Electron runtime dist');
  assertExists(path.join(distDir, 'index.html'), 'Vite bundle (dist/index.html)');
  assertExists(path.join(distElectronDir, 'main.cjs'), 'Electron main bundle');
  assertExists(path.join(distElectronDir, 'preload.cjs'), 'Electron preload bundle');
  assertExists(bridgeSrc, 'Antigravity bridge script');

  console.log(`[build-exe] Preparing ${appReleaseDir}...`);
  fs.mkdirSync(releaseRoot, { recursive: true });
  cleanDirGracefully(appReleaseDir);

  console.log('[build-exe] Copying Electron GUI runtime...');
  fs.cpSync(electronDistDir, appReleaseDir, { recursive: true });

  const origElectronExe = path.join(appReleaseDir, 'electron.exe');
  assertExists(origElectronExe, 'electron.exe in release folder');
  fs.renameSync(origElectronExe, targetExePath);

  const defaultAsar = path.join(appReleaseDir, 'resources', 'default_app.asar');
  if (fs.existsSync(defaultAsar)) {
    fs.rmSync(defaultAsar, { force: true });
  }

  const appDir = path.join(appReleaseDir, 'resources', 'app');
  fs.mkdirSync(appDir, { recursive: true });
  fs.copyFileSync(path.join(projectRoot, 'LICENSE'), path.join(appReleaseDir, 'LICENSE-Trio.txt'));

  const minimalPkg = {
    name: 'ai-coding-control-plane',
    productName: 'Trio',
    version: JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).version,
    main: 'dist-electron/main.cjs',
  };
  brandExecutable(targetExePath, minimalPkg.version, releaseRoot);
  fs.writeFileSync(
    path.join(appDir, 'package.json'),
    `${JSON.stringify(minimalPkg, null, 2)}\n`,
    'utf8',
  );

  fs.cpSync(distDir, path.join(appDir, 'dist'), { recursive: true });

  const appDistElectron = path.join(appDir, 'dist-electron');
  fs.mkdirSync(appDistElectron, { recursive: true });
  fs.copyFileSync(path.join(distElectronDir, 'trio.png'), path.join(appDistElectron, 'trio.png'));
  fs.copyFileSync(
    path.join(distElectronDir, 'main.cjs'),
    path.join(appDistElectron, 'main.cjs'),
  );
  fs.copyFileSync(
    path.join(distElectronDir, 'preload.cjs'),
    path.join(appDistElectron, 'preload.cjs'),
  );

  const appResourcesDir = path.join(appDir, 'resources');
  fs.mkdirSync(appResourcesDir, { recursive: true });
  fs.copyFileSync(bridgeSrc, path.join(appResourcesDir, 'agy_bridge.py'));

  console.log(`[build-exe] Creating Windows shortcut: ${shortcutPath}`);
  createWindowsShortcut(shortcutPath, targetExePath, appReleaseDir);

  const legacyDir = path.resolve(releaseRoot, 'AI研发中台');
  const legacyShortcut = path.join(projectRoot, 'AI研发中台.lnk');
  try {
    fs.rmSync(legacyShortcut, { force: true });
    if (path.dirname(legacyDir) === releaseRoot && legacyDir !== appReleaseDir) {
      fs.rmSync(legacyDir, { recursive: true, force: true });
    }
  } catch (err) {
    console.warn('[build-exe] Legacy artifact cleanup skipped:', err.message);
  }

  console.log('[build-exe] Packaging complete!');
  console.log(`  EXE: ${targetExePath}`);
  console.log(`  LNK: ${shortcutPath}`);
}

main().catch((err) => {
  console.error('[build-exe] Failed:', err);
  process.exit(1);
});
