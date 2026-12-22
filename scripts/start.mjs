/**
 * Timberwright launcher. Builds the application if needed, serves it on this computer only, and opens the browser.
 *   npm start            (or double-click Start-Timberwright.cmd on Windows)
 * Nothing is sent over the internet: the server listens on 127.0.0.1 only.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const step = (n, total, text) => console.log(`[${n}/${total}] ${text}`);
const run = (args) => { const r = spawnSync(npm, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }); if (r.status !== 0) { console.error(`\nStopped: "npm ${args.join(' ')}" failed.`); process.exit(r.status ?? 1); } };

const major = Number(process.versions.node.split('.')[0]);
if (major < 20) { console.error(`Timberwright needs Node.js 20 or newer (this is ${process.versions.node}). Install the current LTS from nodejs.org.`); process.exit(1); }

step(1, 3, 'Checking installed parts…');
if (!existsSync(join(root, 'node_modules', 'vite'))) { console.log('      First run: installing (needs the internet once, a few minutes).'); run(['ci']); }

step(2, 3, 'Checking the application build…');
const built = join(root, 'dist', 'index.html');
const stale = !existsSync(built) || statSync(built).mtimeMs < statSync(join(root, 'package.json')).mtimeMs || process.argv.includes('--rebuild');
if (stale) run(['run', 'build']);

step(3, 3, 'Starting Timberwright at http://127.0.0.1:4173 (close this window to stop it).');
const server = spawn(npm, ['run', 'preview', '--', '--host', '127.0.0.1', '--strictPort'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
if (!process.argv.includes('--no-open')) {
  setTimeout(() => {
    const url = 'http://127.0.0.1:4173';
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    try { spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).on('error', () => console.log(`Open ${url} in your browser.`)); } catch { console.log(`Open ${url} in your browser.`); }
  }, 1500);
}
server.on('exit', (code) => process.exit(code ?? 0));
