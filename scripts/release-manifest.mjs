import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected a stable x.y.z version');
const prefix = `Trio-v${version}-`;
const formats = { windows: ['-setup.exe', '.zip'], macos: ['.dmg', '.zip'], linux: ['.AppImage', '.deb'] };
const targets = Object.keys(formats).flatMap(platform => ['x64', 'arm64'].map(arch => `${platform}-${arch}`));

export async function writeManifest(directory, platforms) {
  const assets = [];
  for (const target of platforms) {
    if (!targets.includes(target)) throw new Error(`Unsupported target: ${target}`);
    for (const suffix of formats[target.split('-')[0]]) {
      const name = `${prefix}${target}${suffix}`;
      const file = path.join(directory, name);
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || !stat.size || stat.size > 512 * 1024 * 1024) throw new Error(`Invalid artifact: ${name}`);
      const hash = createHash('sha256');
      for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
      const owner = target === 'windows-x64' ? '3393350798' : 'ZaneLiu114514';
      assets.push({ name, size: stat.size, digest: `sha256:${hash.digest('hex')}`,
        browser_download_url: `https://github.com/${owner}/Trio/releases/download/v${version}/${name}` });
    }
  }
  const manifest = { tag_name: `v${version}`, draft: false, prerelease: false,
    body: process.env.TRIO_RELEASE_NOTES || '请在 GitHub 发布页查看此版本的更新说明。', assets };
  fs.writeFileSync(path.join(directory, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(path.join(directory, 'SHA256SUMS.txt'), assets.map(asset => `${asset.digest.slice(7)}  ${asset.name}\n`).join(''));
  console.log(`Verified ${assets.length} artifacts for ${platforms.join(', ')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = path.resolve('release');
  const requested = process.argv.slice(2);
  if (!requested.length || new Set(requested).size !== requested.length) throw new Error('Pass a list of distinct release targets');
  await writeManifest(directory, requested);
}
