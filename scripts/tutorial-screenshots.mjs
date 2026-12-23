/**
 * Captures the tutorial screenshots in docs/screenshots (50-…) from the built application (npm run build first).
 * Every picture is the real application with the real tutorial running over it. To reach a given step quickly the
 * script uses the tutorial's own Next / Show Me buttons; nothing is drawn by hand.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4188, out = 'docs/screenshots/';
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* ignore */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const T = (id) => page.getByTestId(id);
const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}${name}.png` }); console.log('  ' + name); };
const settled = () => page.waitForFunction(() => !window.__timberwright.useTutor.getState().busy);
const step = () => T('tut-card').getAttribute('data-step');
/** Move through the open lesson with its own buttons until the named step is on screen. */
async function goTo(id) {
  for (let i = 0; i < 80; i++) {
    await settled();
    const now = await step();
    if (now === id) { await page.waitForTimeout(300); return; }
    if (await T('tut-next').count()) await T('tut-next').click();
    else if (await T('tut-show').count()) { await T('tut-show').click(); await page.waitForFunction(() => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-status') === 'done'); await T('tut-next').click(); }
    else await T('tut-skip').click();
    await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s, now);
  }
  throw new Error('step not reached: ' + id);
}
async function lesson(id) {
  if (await T('tut-exit').count()) await T('tut-exit').click();
  if (await T('complete-exit').count()) await T('complete-exit').click();
  await T('help-menu').click(); await T('help-lessons').click(); await T(`lesson-${id}-start`).click();
  await T('tut-card').waitFor(); await settled();
}

// first launch
await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
await T('tut-welcome').waitFor();
await shot('50-tutorial-welcome');
await T('welcome-browse').click();
await shot('51-tutorial-lesson-browser');
await T('lesson-getting-started-start').click(); await T('tut-card').waitFor();

// lesson 1: toolbar, left panel, details
await goTo('tab-layout'); await shot('52-tutorial-toolbar-spotlight');
await goTo('layers'); await shot('53-tutorial-left-panel');
await goTo('details'); await shot('54-tutorial-details-panel');
// lesson 2: camera
await lesson('moving-around'); await goTo('rotate'); await shot('55-tutorial-camera-instructions');
// lesson 3: a highlighted piece in the 3D view
await lesson('inspecting'); await goTo('pick-joist'); await shot('56-tutorial-highlighted-piece');
// lesson 4: typed size
await lesson('measuring'); await goTo('measure-board'); await shot('57-tutorial-measure-points');
await goTo('feet-inches'); await shot('58-tutorial-dimension-entry');
// lesson 5: placing a board
await lesson('first-assembly'); await goTo('place'); await shot('59-tutorial-board-placement');
// lesson 6: angled cut, with a wrong angle put in first to show the correction
await lesson('cutting'); await goTo('miter');
await T('tool-cut-cross').click(); await T('cut-miter').focus(); await T('cut-miter').fill('45'); await T('cut-miter').press('Tab');
await shot('60-tutorial-angled-cut');
// lesson 8: pool walkway
await lesson('pool-walkway'); await goTo('between'); await shot('61-tutorial-pool-walkway-fit-rim');
await goTo('trim-edge'); await shot('62-tutorial-pool-walkway-trim');
await goTo('retrim'); await shot('63-tutorial-pool-walkway-after-resize');
// lesson 9: reviewing a change
await lesson('modifying-deck'); await goTo('review'); await shot('64-tutorial-review-change');
// completion (lesson 2 finished with Show Me — the summary says so)
await lesson('moving-around');
for (let i = 0; i < 40 && !(await T('tut-complete').count()); i++) {
  await settled();
  if (await T('tut-next').count()) await T('tut-next').click();
  else { await T('tut-show').click(); await page.waitForFunction(() => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-status') === 'done'); await T('tut-next').click(); }
  await page.waitForTimeout(250);
}
await shot('65-tutorial-lesson-complete');
await T('complete-exit').click();
// context help
await T('tab-cut').click(); await T('help-menu').click(); await T('help-whats').click();
{ const b = await T('tool-cut-boundary').boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
await shot('66-whats-this-help');
await page.keyboard.press('Escape');
// 1920×1080
await page.setViewportSize({ width: 1920, height: 1080 });
await lesson('inspecting'); await goTo('joist-length'); await shot('67-tutorial-1920x1080');
await browser.close(); server.kill();
if (errors.length) { console.error(errors); process.exit(1); }
