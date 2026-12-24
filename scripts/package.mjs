/** Builds the single-file portable copy and puts it in release/Timberwright-v<version>.html (the version in package.json) with a short read-me. */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const r = spawnSync(npx, ['vite', 'build', '--mode', 'portable'], { stdio: 'inherit', shell: process.platform === 'win32' });
if (r.status !== 0) process.exit(r.status ?? 1);
const html = readFileSync('dist-portable/index.html', 'utf8');
if (/<script[^>]+src=|<link[^>]+href="(?!data:)/.test(html)) { console.error('The portable page still refers to separate files. Not packaging.'); process.exit(1); }
if (/https?:\/\/(?!www\.w3\.org)/.test(html.replace(/https?:\/\/[^\s"'`)]*(react\.dev|reactjs\.org|github\.com|vite\.dev|threejs\.org|mozilla\.org|w3\.org|khronos\.org)[^\s"'`)]*/g, ''))) console.warn('Note: the bundle contains other web addresses in library text (not loaded at run time).');
mkdirSync('release', { recursive: true });
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const name = `Timberwright-v${version}.html`;
copyFileSync('dist-portable/index.html', `release/${name}`);
writeFileSync('release/READ-ME-FIRST.txt', [
  `Timberwright ${version} - portable copy`,
  '',
  `To start: double-click ${name}. It opens in your web browser (Microsoft Edge or Google Chrome).`,
  'Nothing is installed and it works without the internet. Your drawings are saved as .timberwright files wherever you choose.',
  '',
  'When the computer is online it asks GitHub once whether a newer version exists, and tells you if so.',
  'Nothing about you or your drawings is sent. Settings > Updates switches this off.',
  '',
  'Tip: in Edge, use the "..." menu > Apps > "Install this site as an app" is NOT needed; a desktop shortcut to the file works.',
  '',
  'IMPORTANT: drawings are preliminary planning aids. Timberwright does not check strength, spans, footings or building code.',
  '',
].join('\r\n'));
console.log(`release/${name}  ${(statSync(`release/${name}`).size / 1048576).toFixed(2)} MB`);
