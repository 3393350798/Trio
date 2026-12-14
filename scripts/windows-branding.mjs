import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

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
