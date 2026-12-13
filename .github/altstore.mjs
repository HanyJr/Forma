// Writes docs/altstore.json (an AltStore / SideStore source) so the app updates itself from the latest release.
// Usage: node .github/altstore.mjs <version> <buildNumber> <ipaPath> <tag>
import { readFileSync, statSync, writeFileSync, existsSync } from 'fs';
const [version, build, ipa, tag] = process.argv.slice(2);
const path = 'docs/altstore.json';
const notes = existsSync('web/dev/release-notes.txt') ? readFileSync('web/dev/release-notes.txt', 'utf8').trim() : `Forma ${version}`;
const prev = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
const entry = {
  version, buildVersion: String(build), date: new Date().toISOString(),
  localizedDescription: notes,
  downloadURL: `https://github.com/HanyJr/Forma/releases/download/${tag}/${ipa.split('/').pop()}`,
  size: statSync(ipa).size, minOSVersion: '17.0',
};
const old = prev?.apps?.[0]?.versions?.filter((v) => !(v.version === version && v.buildVersion === String(build))) ?? [];
const source = {
  name: 'Forma', identifier: 'io.github.hanyjr.forma', subtitle: 'The strength coach that learns you', website: 'https://hanyjr.github.io/Forma/',
  iconURL: 'https://hanyjr.github.io/Forma/media/n/icon-180.png', tintColor: '#C8F135',
  apps: [{
    name: 'Forma', bundleIdentifier: 'com.hanyjr.forma', developerName: 'HanyJr', subtitle: 'The strength coach that learns you',
    localizedDescription: 'Your free, offline personal trainer: research-based Upper/Lower and Push/Pull/Legs plans, weight progression, nutrition, progress photos and Egyptian Arabic.',
    iconURL: 'https://hanyjr.github.io/Forma/media/n/icon-180.png', tintColor: '#C8F135', category: 'utilities',
    versions: [entry, ...old].slice(0, 10),
    appPermissions: { entitlements: ['com.apple.security.application-groups'], privacy: {
      NSCameraUsageDescription: 'Forma uses the camera for your monthly progress photos. They stay on this iPhone.',
      NSPhotoLibraryUsageDescription: 'Pick progress photos from your library. They stay on this iPhone.',
      NSPhotoLibraryAddUsageDescription: 'Save your before/after comparison to Photos.',
    } },
  }],
  news: [],
};
writeFileSync(path, JSON.stringify(source, null, 1) + '\n');
console.log('altstore.json ->', version, build);
