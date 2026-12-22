/**
 * Captures the screenshots in docs/screenshots from the built application (npm run build first).
 * Every picture is produced by driving the real interface; nothing is drawn by hand.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4189, out = 'docs/screenshots/';
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* ignore */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
page.on('dialog', (d) => d.accept());
const tw = (code) => page.evaluate(`(async () => { const tw = window.__timberwright, vp = tw.viewportRef.current, S = tw.useApp.getState(); ${code} })()`);
const shot = async (name, wait = 500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}${name}.png` }); console.log('  ' + name); };
const sample = async (id, min) => {
  await page.getByTestId('examples').click(); await page.getByTestId(`sample-${id}`).click();
  await page.waitForFunction((n) => Object.keys(window.__timberwright.useApp.getState().project.components).length >= n, min, { timeout: 60000 });
  await page.waitForTimeout(600);
};
await page.goto(`http://localhost:${PORT}/?fresh`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
await tw(`S.set({ graphics: 'high' })`);
await shot('01-empty-project');

// Kristen's Deck
await sample('deck', 600);
await tw(`S.dispatch({ type: 'setLayerState', layerId: 'reference', state: 'hidden' })`);
await shot('02-deck-presentation', 900);
await page.getByTestId('tab-view').click();
for (const [v, n] of [['overhead', '03-deck-overhead'], ['front', '04-deck-front'], ['rear', '05-deck-rear'], ['left', '06-deck-from-pool-side'], ['underneath', '07-deck-underneath'], ['isometric', '08-deck-isometric']]) { await page.getByTestId(`view-${v}`).click(); await shot(n); }
await tw(`vp.setCamera([-150, -260, 190], [-200, 110, 30])`); await shot('09-deck-three-levels');
await tw(`vp.setCamera([-620, -40, 170], [-330, 150, 30])`); await shot('10-deck-walkway-far-side');
await tw(`vp.setCamera([-40, -150, 120], [-70, 60, 70])`); await shot('11-deck-existing-deck-and-stairs');
await page.getByTestId('mode-framing').click(); await page.getByTestId('view-overall').click(); await shot('12-deck-framing');
await page.getByTestId('view-overhead').click(); await tw(`S.set({ ortho: true })`); await shot('13-deck-framing-plan');
await tw(`S.set({ ortho: false, displayMode: 'verification' })`); await page.getByTestId('view-overall').click(); await shot('14-deck-by-status');
await tw(`S.set({ displayMode: 'kinds' })`); await shot('15-deck-by-type');
await tw(`S.set({ displayMode: 'xray' })`); await shot('16-deck-xray');
await tw(`S.set({ displayMode: 'edges' })`); await shot('17-deck-edges');
await tw(`S.set({ displayMode: 'shaded', section: { enabled: true, axis: 1, offset: 140, flip: false } }); S.setTool('section'); vp.view('front')`); await shot('18-deck-section-cut');
await tw(`S.set({ section: { enabled: false, axis: 0, offset: 0, flip: false } }); S.setTool('select'); S.set({ bottomTab: 'register' })`); await page.getByTestId('view-overall').click(); await shot('19-deck-measurement-register');
await tw(`S.set({ bottomTab: 'inventory' })`); await shot('20-deck-materials-list');
await page.getByTestId('bottom-tab-checks').click(); await page.getByTestId('checks-run').click(); await page.getByTestId('checks-count').waitFor({ timeout: 30000 }); await shot('21-deck-checks');
await page.getByTestId('bottom-tab-diagnostics').click(); await shot('22-deck-performance-panel', 800);
await tw(`S.set({ bottomTab: 'none' }); const c = Object.values(S.project.components).find((c) => c.name.startsWith('Joist A')); S.select([c.id]); vp.fit([c.id])`); await shot('23-deck-joist-selected');

// Basic cuts
await sample('cuts', 4);
await tw(`S.dispatch({ type: 'setLayerState', layerId: 'reference', state: 'visible' }); vp.view('isometric')`); await shot('30-cuts-example');
await tw(`const c = Object.values(S.project.components).find((c) => c.ops.some((o) => o.type === 'crosscut' && o.miter && o.bevel)) ?? Object.values(S.project.components)[0]; S.select([c.id]); vp.fit([c.id]); S.set({ ribbon: 'Cut' }); S.setTool('cut-cross')`);
await page.getByTestId('cut-at').fill('24'); await page.getByTestId('cut-at').press('Enter');
await page.getByTestId('cut-miter').fill('30'); await page.getByTestId('cut-miter').press('Enter');
await shot('31-cut-preview-waste-in-red', 800);
await tw(`S.setTool('select')`);

// Circular walkway
await sample('circle', 10);
await page.getByTestId('tab-view').click(); await page.getByTestId('view-overall').click(); await shot('40-circular-example');
await page.getByTestId('view-overhead').click(); await shot('41-circular-example-plan');
await page.getByTestId('mode-framing').click(); await shot('42-circular-example-framing');
await tw(`S.set({ displayMode: 'shaded' }); S.setTool('measure')`);
await shot('43-measure-tool');
await browser.close(); server.kill();
console.log(`Screenshots written to ${out}`);
process.exit(0);
