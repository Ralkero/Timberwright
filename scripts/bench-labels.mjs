/**
 * Viewport-label cost: the same scene (Kristen's Deck, 709 pieces) measured with labels off, with labels on but
 * nothing to label, and with a tool open that labels the drawing. Run "npm run build" first.
 * Writes docs/benchmarks/labels.json.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const PORT = 4186;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* ignore */ } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('dialog', (d) => d.accept());
const T = (id) => page.getByTestId(id);
await page.goto(`http://localhost:${PORT}/?fresh`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
await T('examples').click(); await T('sample-deck').click();
await page.waitForFunction(() => Object.keys(window.__timberwright.useApp.getState().project.components).length >= 700, null, { timeout: 60000 });
await page.waitForTimeout(1500);

const measure = () => page.evaluate(async () => {
  const tw = window.__timberwright, vp = tw.viewportRef.current, layer = tw.labelLayerRef.current;
  await new Promise((r) => setTimeout(r, 600));
  const s0 = { ...layer.stats };
  let idle = 0; const off = vp.onFrame(() => { idle++; });
  await new Promise((r) => setTimeout(r, 2000)); off();
  const s1 = { ...layer.stats };
  const runs = []; for (let i = 0; i < 3; i++) runs.push(await vp.benchmarkOrbit(3000));
  runs.sort((a, b) => a.avgMs - b.avgMs); const o = runs[1];
  // cost of the label pass alone, sampled over real redraws
  const ms = []; for (let i = 0; i < 60; i++) { vp.invalidate(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); ms.push(layer.stats.lastDrawMs); }
  ms.sort((a, b) => a - b);
  globalThis.gc?.();
  const shown = layer.describe().filter((l) => l.shown).length;
  return { labelsShown: shown, layerListening: layer.awake, idleFramesIn2s: idle, idleLabelDrawsIn2s: s1.draws - s0.draws, idleLabelComposesIn2s: s1.composes - s0.composes, orbitAvgMs: +o.avgMs.toFixed(1), orbitP95Ms: +o.p95Ms.toFixed(1), fps: Math.round(1000 / o.avgMs), drawCalls: o.stats.calls, labelPassMedianMs: shown ? +ms[30].toFixed(2) : 0, labelPassP95Ms: shown ? +ms[57].toFixed(2) : 0, heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), domNodes: document.querySelectorAll('.ann-root *').length };
});
const mode = (m) => page.evaluate((x) => window.__timberwright.useLabels.getState().setMode(x), m);

await mode('off'); const off = await measure();
await mode('auto'); const idle = await measure();
// a tool that labels one board: crosscut with a miter (board, both ends, cut line, kept, waste, long and short point)
await page.evaluate(() => { const st = window.__timberwright.useApp.getState(); const c = Object.values(st.project.components).find((x) => x.kind === 'joist') ?? Object.values(st.project.components)[0]; st.select([c.id]); });
await T('tab-cut').click(); await T('tool-cut-cross').click(); await T('cut-miter').fill('30'); await T('cut-miter').press('Enter');
const cut = await measure();
await mode('off'); const cutOff = await measure();
await mode('auto'); await T('tool-done').click();
// a form that labels layout lines: three concentric circles added to the deck, then Radial lines asking for one
for (const d of ["18'", "24'", "30'"]) { await T('tab-layout').click(); await T('tool-ref-circle').click(); await T('ref-diameter').fill(d); await T('ref-diameter').press('Enter'); await T('ref-add').click(); if (await T('tool-done').count()) await T('tool-done').click(); }
await T('tab-layout').click(); await T('tool-ref-radial').click();
const layout = await measure();
await mode('selected'); await T('tool-done').click(); await page.keyboard.press('Control+a');
const selAll = await measure();
await mode('auto');

const report = { date: new Date().toISOString().slice(0, 10), scene: "Kristen's Deck (709 pieces), 1366×768, software WebGL (SwiftShader)", labelsOff: off, automaticNothingToLabel: idle, crosscutToolLabelsOn: cut, crosscutToolLabelsOff: cutOff, radialLinesFormLabelsOn: layout, selectedObjectsModeAllSelected: selAll };
writeFileSync('docs/benchmarks/labels.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close(); server.kill();
