import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

export function renderInstallerBitmap(svg) {
  const image = new Resvg(svg).render();
  const { width, height, pixels } = image;
  const pixelOffset = 54;
  const bitmap = Buffer.alloc(pixelOffset + pixels.length);
  bitmap.write('BM');
  bitmap.writeUInt32LE(bitmap.length, 2);
  bitmap.writeUInt32LE(pixelOffset, 10);
  bitmap.writeUInt32LE(40, 14);
  bitmap.writeInt32LE(width, 18);
  bitmap.writeInt32LE(height, 22);
  bitmap.writeUInt16LE(1, 26);
  bitmap.writeUInt16LE(32, 28);
  const stride = width * 4;
  let target = pixelOffset;
  for (let row = height - 1; row >= 0; row--) {
    for (let source = row * stride; source < (row + 1) * stride; source += 4) {
      bitmap[target++] = pixels[source + 2];
      bitmap[target++] = pixels[source + 1];
      bitmap[target++] = pixels[source];
      bitmap[target++] = 255;
    }
  }
  return bitmap;
}

export function buildInstallerArtwork(outputDir) {
  const logo = `data:image/png;base64,${fs.readFileSync('dist-electron/trio.png', 'base64')}`;
  const wizard = fs.readFileSync('resources/wizard.svg', 'utf8').replace('trio.png', logo);
  const header = `
    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="300" height="114" viewBox="0 0 150 57">
      <rect width="150" height="57" fill="white"/>
      <image x="54" y="11" width="35" height="35" xlink:href="${logo}"/>
      <text x="95" y="36" font-family="Segoe UI" font-weight="700" font-size="21" fill="#191921">Trio</text>
    </svg>`;
  fs.writeFileSync(path.join(outputDir, 'wizard.bmp'), renderInstallerBitmap(wizard));
  fs.writeFileSync(path.join(outputDir, 'header.bmp'), renderInstallerBitmap(header));
}

export function brandExecutable(exePath, version, outputDir) {
  const svg = fs.readFileSync('resources/trio.svg');
  const icon = new Data.IconFile();
  for (const size of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) {
    const image = new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } });
    icon.icons.push({ data: Data.RawIconItem.from(image.render().asPng(), size, size, 32) });
  }
  fs.writeFileSync(path.join(outputDir, 'trio.ico'), Buffer.from(icon.generate()));

  const exe = NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const resources = NtExecutableResource.from(exe);
  const { entries } = resources;
  const [group] = Resource.IconGroupEntry.fromEntries(entries);
  const [info] = Resource.VersionInfo.fromEntries(entries);
  if (!group || !info) throw new Error('Missing Electron icon or version resource');
  Resource.IconGroupEntry.replaceIconsForResource(entries, group.id, group.lang, icon.icons.map(item => item.data));
  info.setFileVersion(version);
  info.setProductVersion(version);
  for (const language of info.getAllLanguagesForStringValues()) {
    info.setStringValues(language, {
      CompanyName: 'Trio', ProductName: 'Trio', ProductVersion: version,
      FileDescription: 'Trio 三重奏', InternalName: 'Trio.exe', OriginalFilename: 'Trio.exe',
    });
  }
  info.outputToResourceEntries(entries);
  resources.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
}
