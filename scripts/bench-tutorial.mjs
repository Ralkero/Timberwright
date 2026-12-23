/**
 * Tutorial cost: the same scene (Kristen's Deck, 709 pieces) measured with the tutorial closed and with a lesson step
 * open that outlines a piece in the 3D view. Run "npm run build" first. Writes docs/benchmarks/tutorial.json.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readdirSync, statSync, writeFileSync } from 'node:fs';

const PORT = 4187;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* ignore */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('dialog', (d) => d.accept());
const T = (id) => page.getByTestId(id);
await page.goto(`http://localhost:${PORT}/?fresh`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });

const measure = () => page.evaluate(async () => {
  const tw = window.__timberwright, vp = tw.viewportRef.current;
  // nothing may redraw by itself: count frames over two idle seconds
  let idle = 0; const off = vp.onFrame(() => { idle++; });
  let tasks = 0; const po = new PerformanceObserver((l) => { tasks += l.getEntries().length; }); po.observe({ entryTypes: ['longtask'] });
  await new Promise((r) => setTimeout(r, 2000)); off(); po.disconnect();
  const runs = []; for (let i = 0; i < 3; i++) runs.push(await vp.benchmarkOrbit(3000));
  runs.sort((a, b) => a.avgMs - b.avgMs); const o = runs[1];
  globalThis.gc?.();
  return { idleFramesIn2s: idle, idleLongTasks: tasks, orbitAvgMs: +o.avgMs.toFixed(1), orbitP95Ms: +o.p95Ms.toFixed(1), fps: Math.round(1000 / o.avgMs), drawCalls: o.stats.calls, triangles: o.stats.triangles, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), domNodes: document.querySelectorAll('*').length, frameListeners: vp.frameListeners.size };
});

// tutorial closed: the deck loaded the ordinary way
await T('examples').click(); await T('sample-deck').click();
await page.waitForFunction(() => Object.keys(window.__timberwright.useApp.getState().project.components).length >= 700, null, { timeout: 60000 });
await page.waitForTimeout(1500);
const closed = await measure();

// tutorial open: lesson 3, on a step that outlines a joist group in the 3D view
let t0 = Date.now();
await T('help-menu').click(); await T('help-lessons').click(); await T('lesson-inspecting-start').click(); await T('tut-card').waitFor();
const enterMs = Date.now() - t0;
for (let i = 0; i < 30; i++) {
  await page.waitForFunction(() => !window.__timberwright.useTutor.getState().busy);
  const s = await T('tut-card').getAttribute('data-step'); if (s === 'joist-length') break;
  if (await T('tut-next').count()) await T('tut-next').click(); else { await T('tut-show').click(); await page.waitForFunction(() => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-status') === 'done'); await T('tut-next').click(); }
  await page.waitForFunction((x) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== x, s);
}
await page.waitForTimeout(1500);
const open = await measure();
// cost of one overlay re-measure (what runs after each drawn frame while a lesson is open)
const overlayMs = await page.evaluate(async () => { const vp = window.__timberwright.viewportRef.current; const t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); vp.invalidate(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); t.push(performance.now() - a); } t.sort((a, b) => a - b); return +t[20].toFixed(1); });
t0 = Date.now(); await T('tut-exit').click(); await page.waitForFunction(() => !window.__timberwright.useApp.getState().practice); const leaveMs = Date.now() - t0;
await page.waitForTimeout(1000);
const after = await measure();

const size = (dir, re) => readdirSync(dir).filter((f) => re.test(f)).reduce((n, f) => n + statSync(`${dir}/${f}`).size, 0);
const report = { date: new Date().toISOString().slice(0, 10), scene: "Kristen's Deck (709 pieces), 1366×768, software WebGL (SwiftShader)", tutorialClosed: closed, lessonOpenWithHighlight: open, afterLeavingLesson: after, enterLessonMs: enterMs, leaveLessonMs: leaveMs, renderPlusOverlayRoundTripMs: overlayMs, bundle: { jsBytes: size('dist/assets', /^index-.*\.js$/), cssBytes: size('dist/assets', /\.css$/) } };
writeFileSync('docs/benchmarks/tutorial.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close(); server.kill();
