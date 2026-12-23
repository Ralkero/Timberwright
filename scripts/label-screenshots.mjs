/**
 * Captures the viewport-label screenshots (docs/screenshots/labels-after) from the built application.
 * Lesson 8 is carried out through the ordinary controls. Wherever the lesson asks for a circle, line or point,
 * the script clicks the LABEL shown in the drawing (found by its visible text), not an internal id.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 4189, out = process.argv[2] ?? 'docs/screenshots/labels-after/';
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* ignore */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
const T = (id) => page.getByTestId(id);
const shot = async (name) => { await page.mouse.move(4, 4); await page.waitForTimeout(650); await page.screenshot({ path: `${out}${name}.png` }); console.log('  ' + name); };
const settled = async () => { await page.waitForFunction(() => !window.__timberwright.useTutor.getState().busy); await page.waitForTimeout(350); };
const stepIs = (id) => page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') === s, id);
const next = async () => { await T('tut-next').click(); await settled(); };
const type = async (id, text) => { await T(id).fill(text); await T(id).press('Enter'); };
/** A label in the drawing, found by the words on it. */
const label = (text, tag) => page.locator('[data-testid="ann-label"]', { hasText: text }).filter(tag ? { hasText: tag } : {}).first();
const done = () => page.waitForFunction(() => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-status') === 'done');

await page.goto(`http://localhost:${PORT}/`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
await T('tut-welcome').waitFor(); await T('welcome-browse').click();
await T('lesson-pool-walkway-start').click(); await T('tut-card').waitFor(); await settled();
await next(); // intro

// look straight down first
await stepIs('overhead'); await T('tab-view').click(); await T('view-overhead').click(); await done(); await next();
// 1 pool circle
await stepIs('circle'); await settled();
await T('tab-layout').click(); await T('tool-ref-circle').click(); await type('ref-diameter', "18'");
await shot('01a-pool-circle-preview');
await T('ref-add').click(); await done(); await shot('01b-pool-circle-added'); await next();

// 2 offset
await stepIs('offset'); await T('tool-ref-offset').click(); await settled();
await shot('02a-offset-which-line');
await label('Circle 1').click();
await type('ref-distance', "3'"); await shot('02b-offset-preview');
await T('ref-add').click(); await done(); await shot('02c-offset-added'); await next();

// 3 ring
await stepIs('ring'); await T('tool-ref-ngon').click(); await settled();
await shot('03a-ring-which-circle');
await label('Offset boundary 2').click();
await type('ref-sides', '12'); await T('ref-fit').selectOption('corners'); await shot('03b-ring-preview');
await T('ref-add').click(); await done(); await next();

// 4 radial lines: inner, then outer
await stepIs('radial'); await T('tool-ref-radial').click(); await settled();
await shot('04a-radial-inner-requested');
await T('ref-source').focus(); await shot('04b-radial-inner-field-focused');
await label('Circle 1').click(); await page.waitForTimeout(200);
await shot('04c-radial-inner-chosen-outer-requested');
await T('ref-outer').hover(); await shot('04d-radial-outer-field-hovered');
await label('Segmented perimeter 3').click();
await type('ref-count', '12'); await shot('04e-radial-preview');
await T('ref-add').click(); await done(); await shot('04f-radial-layout'); await next();

// 6 rim
await stepIs('rim'); await T('tab-build').click(); await T('tool-add-rim').click(); await T('add-place').click(); await done(); await next();
// 7 fit between: click the labelled corners
await stepIs('between'); await T('tab-modify').click(); await T('tool-between').click(); await settled();
await T('between-a').click(); await shot('07a-between-first-point');
await label('Corner 1').click(); await T('between-b').click(); await label('Corner 2').click();
await shot('07b-between-both-points');
await T('between-apply').click(); await done(); await next();
// 8 cut to line
await stepIs('cut1'); await T('tab-cut').click(); await T('tool-cut-ref').click(); await settled();
await shot('08a-cut-to-line-requested');
await label('Section line 1').click(); await shot('08b-cut-line-chosen');
await T('cutref-apply').click(); await done(); await next();
await stepIs('cut2'); await settled(); await type('cutref-index', '2'); await shot('08c-cut-second-line'); await T('cutref-apply').click(); await done(); await next();
// 9 pattern
await stepIs('pattern'); await T('tab-modify').click(); await T('tool-radial-array').click(); await settled();
await type('array-count', '12'); await shot('09a-pattern-around');
await label('Circle 1').click(); await shot('09b-pattern-centre');
await T('array-apply').click(); await done(); await next();
await stepIs('look'); await next();
// 10 decking
await stepIs('board'); await T('tab-build').click(); await T('tool-add-decking').click();
await type('add-length', "10'"); await type('add-heading', '90'); await type('add-pos-x', "8'"); await type('add-pos-y', "-5'"); await type('add-pos-z', '7 1/4');
await T('add-place').click(); await done(); await next();
await stepIs('row'); await T('tab-modify').click(); await T('tool-linear-array').click(); await settled();
await type('array-count', '9'); await type('array-step-x', '5 5/8'); await type('array-step-y', '0'); await shot('10-row-pattern');
await T('array-apply').click(); await done(); await next();
await stepIs('select-boards'); await T('left-tab-parts').click(); await T('parts-filter').fill('deck'); await T('parts-select-found').click(); await done(); await next();
// 11 trims
await stepIs('trim-pool'); await T('tab-cut').click(); await T('tool-cut-boundary').click(); await settled();
await shot('11a-trim-boundary-requested');
await label('Circle 1').click(); await shot('11b-trim-pool-kept-removed');
await T('bound-apply').click(); await done(); await next();
await stepIs('trim-edge'); await settled(); await shot('11c-trim-edge-requested');
await label('Segmented perimeter 3').click(); await T('bound-keep').selectOption('inside'); await shot('11d-trim-edge-kept-removed');
await T('bound-apply').click(); await done(); await next();
await stepIs('inspect'); await next();
await stepIs('resize'); await settled(); await shot('12-resize-which-circle');
await page.evaluate(() => window.__timberwright.useTutor.getState()); // no shortcuts: use the controls
await T('left-tab-layout').click(); await T('ref-row-Circle 1').click(); await type('refedit-diameter', "20'");
if (await T('pending-apply').count()) await T('pending-apply').click();
await done(); await next();
await stepIs('followed'); await next();
await stepIs('retrim'); await T('left-tab-parts').click(); await T('parts-filter').fill('deck'); await T('parts-select-found').click();
await T('tab-cut').click(); await T('tool-cut-boundary').click(); await settled(); await label('Circle 1').click(); await T('bound-apply').click(); await done(); await next();
await stepIs('done'); await shot('13-completed-walkway');

// ───────── other tools, outside any lesson: an ordinary new project ─────────
await page.goto(`http://localhost:${PORT}/?fresh`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
const tool = async (tab, id) => { await T(`tab-${tab}`).click(); await T(`tool-${id}`).click(); await page.waitForTimeout(250); };
await tool('build', 'add-lumber'); await T('add-place').click();
await T('tab-view').click(); await T('view-fit').click();
await tool('cut', 'cut-cross'); await type('cut-miter', '30'); await shot('20-crosscut-miter');
await tool('cut', 'cut-rip'); await shot('21-rip');
await tool('modify', 'move'); await type('move-x', '24'); await shot('22-move');
await tool('modify', 'duplicate'); await shot('23-duplicate'); await T('dup-apply').click();
await page.keyboard.press('Control+a'); await tool('modify', 'align'); await shot('24-align');
await T('tool-done').click(); await page.keyboard.press('Escape');
await T('left-tab-parts').click(); await page.locator('[data-testid^="part-row-"]').first().click();
await tool('modify', 'linear-array'); await shot('25-row-pattern');
await T('tool-done').click();
await T('prop-length').focus(); await page.waitForTimeout(300); await page.screenshot({ path: `${out}26-details-stock-length-focused.png` }); console.log('  26-details-stock-length-focused');
await T('prop-length').blur();
await tool('measure', 'measure');
const ends = await page.evaluate(() => { const tw = window.__timberwright, c = Object.values(tw.useApp.getState().project.components)[0], vp = tw.viewportRef.current; return [[0, 0, 0], [c.stock.length, 0, 0]].map((p) => vp.screenOfPoint(tw.toWorld(c.placement, p))); });
for (const p of ends) { await page.mouse.move(p.x - 3, p.y - 3); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); }
await shot('27-measure-two-points');
// choosing among several layout lines with no lesson: every candidate named, one that cannot be used says so
await page.keyboard.press('Escape');
for (const [id, v] of [['ref-circle', "8'"], ['ref-circle', "12'"]]) { await tool('layout', id); await type('ref-diameter', v); await T('ref-add').click(); if (await T('tool-done').count()) await T('tool-done').click(); }
await tool('layout', 'ref-line'); await type('ref-b-x', "9'"); await T('ref-add').click(); if (await T('tool-done').count()) await T('tool-done').click();
await T('tab-view').click(); await T('view-overhead').click(); await T('view-fit').click();
await tool('layout', 'ref-radial'); await shot('28-free-choice-inner-circle');
await T('ref-source').focus(); await page.waitForTimeout(300); await label('Circle 2').hover(); await page.waitForTimeout(400); await page.screenshot({ path: `${out}29-hover-label-links-field.png` }); console.log('  29-hover-label-links-field');
await page.getByTestId('tab-settings').click(); await page.screenshot({ path: `${out}30-settings-label-mode.png` }); console.log('  30-settings-label-mode');
console.log(errors.length ? 'PAGE ERRORS: ' + errors.join(' | ') : 'no page errors');
await browser.close(); server.kill(); process.exit(errors.length ? 1 : 0);
