/**
 * Timberwright benchmark. Drives the BUILT application in headless Chromium.
 *
 *   npm run build && npm run bench            (starts its own preview server)
 *   npm run bench -- --headed --gpu           (on a real machine: use the real graphics hardware)
 *
 * IMPORTANT: without --gpu the browser renders with SwiftShader, a CPU software rasteriser. Frame rates from
 * that say nothing about an Intel-graphics laptop (they are usually far LOWER than real integrated graphics).
 * Counts (draw calls, triangles), rebuild times and memory are meaningful anywhere; frame rates only on the
 * actual target hardware.
 */
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';

const args = new Set(process.argv.slice(2));
const useGpu = args.has('--gpu');
const sizes = [100, 500, 2000, 5000];
const PORT = 4188;

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' }); // run directly so it can be stopped cleanly
const stop = () => { try { server.kill(); } catch { /* ignore */ } };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://localhost:${PORT}/`); if (r.ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({
  headless: !args.has('--headed'),
  args: [...(useGpu ? ['--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--enable-precise-memory-info', '--js-flags=--expose-gc'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('dialog', (d) => d.accept()); // "discard unsaved changes?" when a sample replaces a benchmark scene

const t0 = Date.now();
await page.goto(`http://localhost:${PORT}/?fresh`);
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 60000 });
const coldLoadMs = Date.now() - t0;
const t1 = Date.now();
await page.reload();
await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 60000 });
const warmLoadMs = Date.now() - t1;
const renderer = await page.evaluate(() => window.__timberwright.viewportRef.current.stats().renderer);
const software = /swiftshader|llvmpipe|software/i.test(renderer);

/** A synthetic framed platform of roughly n pieces, made only with ordinary construction commands. */
async function buildScene(n) {
  return page.evaluate(async (n) => {
    const tw = window.__timberwright;
    let p = tw.useApp.getState().project;
    p = { ...p, components: {}, references: {}, arrays: {}, measurements: {}, assemblies: {}, pinned: [], nextId: 1 };
    const t = performance.now();
    const run = (cmd) => { const r = tw.execute(p, cmd); if (!r.report.ok) throw new Error(r.report.errors.join(';')); p = r.project; return r.report; };
    // bays 12 ft deep: per bay 10 joists, 26 decking boards, 2 rims, 2 posts, 2 footings, 2 mitered braces = 44 pieces
    const bays = Math.max(1, Math.round(n / 44));
    const cols = Math.ceil(Math.sqrt(bays));
    let made = 0;
    for (let b = 0; b < bays && made < n; b++) {
      const ox = (b % cols) * 160, oy = Math.floor(b / cols) * 150;
      const add = (o) => { made++; return run({ type: 'addComponent', ...o }).created[0]; };
      for (let i = 0; i < 10 && made < n; i++) add({ kind: 'joist', nominal: '2x8', length: 141, position: [ox + 1.5 + i * 16, oy + 1.5, 36], headingDeg: 90 });
      for (let i = 0; i < 2 && made < n; i++) add({ kind: 'rim', nominal: '2x8', length: 147, position: [ox, oy + i * 142.5, 36] });
      for (let i = 0; i < 26 && made < n; i++) {
        const id = add({ kind: 'decking', nominal: '5/4x6', length: 147, position: [ox, oy + i * 5.6, 43.25] });
        if (i % 4 === 0) run({ type: 'addOp', ids: [id], op: { type: 'notch', face: 'front', at: 20 + i, length: 5.5, depth: 1.5 } }); // machined pieces: about 1 in 7 overall
      }
      for (let i = 0; i < 2 && made < n; i++) { add({ kind: 'post', nominal: '6x6', length: 36, position: [ox + i * 141.5, oy, 0] }); if (made < n) add({ kind: 'footing', length: 8, stock: { shape: 'round', width: 14, thickness: 14 }, position: [ox + i * 141.5 - 4, oy - 4, -8] }); }
      for (let i = 0; i < 2 && made < n; i++) { const id = add({ kind: 'lumber', nominal: '2x4', length: 40, position: [ox + 8 + i * 100, oy - 2, 10], pitchDeg: -45 }); run({ type: 'addOp', ids: [id], op: { type: 'crosscut', end: 'end', at: 38, miter: 0, bevel: 45, measuredAt: 'long' } }); }
    }
    const buildMs = performance.now() - t;
    const ts = performance.now();
    tw.useApp.getState().setProject(p, null);
    tw.viewportRef.current.view('overall');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { pieces: Object.keys(p.components).length, machined: Object.values(p.components).filter((c) => c.ops.length).length, buildMs, firstDrawMs: performance.now() - ts };
  }, n);
}

async function measure(label) {
  return page.evaluate(async (label) => {
    const tw = window.__timberwright, vp = tw.viewportRef.current;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const orbit = await vp.benchmarkOrbit(3000);
    const ids = Object.keys(tw.useApp.getState().project.components);
    // selection latency: select a piece, wait until it has been drawn (never less than two display refreshes, about 33 ms at 60 Hz)
    const sel = [];
    for (let i = 0; i < 8; i++) { const t = performance.now(); tw.useApp.getState().select([ids[(i * 37) % ids.length]]); await frame(); sel.push(performance.now() - t); }
    // edit latency: move one piece (history + regeneration + display update + draw)
    const edit = [];
    for (let i = 0; i < 5; i++) { const t = performance.now(); tw.useApp.getState().dispatch({ type: 'move', ids: [ids[(i * 53) % ids.length]], delta: [0.5, 0, 0] }); await frame(); edit.push(performance.now() - t); }
    // cut latency: a new miter on a piece (kernel evaluation + display update + draw)
    const tc = performance.now();
    tw.useApp.getState().dispatch({ type: 'addOp', ids: [ids[1]], op: { type: 'crosscut', end: 'start', at: 6, miter: 30, bevel: 0, measuredAt: 'long' } });
    await frame();
    const cutMs = performance.now() - tc;
    const st = vp.stats();
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    globalThis.gc?.();
    return {
      label, pieces: ids.length, drawCalls: st.drawCalls, triangles: st.triangles, geometries: st.geometries,
      orbitAvgMs: +orbit.avgMs.toFixed(2), orbitP95Ms: +orbit.p95Ms.toFixed(2), orbitWorstMs: +orbit.maxMs.toFixed(2), orbitFps: +(1000 / orbit.avgMs).toFixed(1),
      pixelRatio: st.pixelRatio, selectMs: +med(sel).toFixed(1), editMs: +med(edit).toFixed(1), cutMs: +cutMs.toFixed(1), displayRebuildMs: +st.syncMs.toFixed(1),
      heapMb: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    };
  }, label);
}

const results = [];
for (const n of sizes) {
  const built = await buildScene(n);
  const m = await measure(`${n} pieces (synthetic framing)`);
  results.push({ ...m, target: n, machined: built.machined, buildMs: +built.buildMs.toFixed(0), firstDrawMs: +built.firstDrawMs.toFixed(0) });
  console.log(JSON.stringify(results[results.length - 1]));
}
// the real sample
const ts = Date.now();
await page.click('[data-testid=examples]'); await page.click('[data-testid=sample-deck]');
await page.waitForFunction(() => window.__timberwright.useApp.getState().project.name.startsWith('Kristen'), null, { timeout: 60000 });
await page.waitForTimeout(300);
const deck = { ...(await measure("Kristen's Deck sample")), loadSampleMs: Date.now() - ts };
console.log(JSON.stringify(deck));

// idle: with nothing changing the view must not be redrawn
const idle = await page.evaluate(async () => {
  const vp = window.__timberwright.viewportRef.current; const r = vp.renderer; // private field, read-only use
  await new Promise((res) => setTimeout(res, 500));
  const f0 = r.info.render.frame; await new Promise((res) => setTimeout(res, 2000));
  return { framesDrawnIn2sIdle: r.info.render.frame - f0 };
});

// repeated load / dispose: memory and GPU buffers must not keep growing
const leak = [];
for (let i = 0; i < 6; i++) {
  await buildScene(i % 2 ? 500 : 2000);
  leak.push(await page.evaluate(() => { globalThis.gc?.(); const st = window.__timberwright.viewportRef.current.stats(); return { heapMb: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, geometries: st.geometries }; }));
}
await browser.close(); stop();

const report = {
  date: new Date().toISOString(), node: process.version,
  machine: { cpu: os.cpus()[0]?.model, cores: os.cpus().length, memGb: +(os.totalmem() / 2 ** 30).toFixed(1), platform: `${os.platform()} ${os.release()}` },
  renderer, softwareRendering: software, viewport: '1366x768',
  note: software ? 'SOFTWARE RENDERING (SwiftShader). Frame rates are NOT representative of a real laptop with Intel graphics; they must be measured on the target machine.' : 'Hardware rendering on this machine.',
  coldLoadMs, warmLoadMs, results, deck, idle, repeatedLoads: leak,
};
mkdirSync('docs/benchmarks', { recursive: true });
writeFileSync('docs/benchmarks/latest.json', JSON.stringify(report, null, 2));
console.log(`\nRenderer: ${renderer}\n${report.note}\nApp load: cold ${coldLoadMs} ms, warm ${warmLoadMs} ms. Idle frames in 2 s: ${idle.framesDrawnIn2sIdle}`);
console.table([...results, deck].map((r) => ({ scene: r.label, pieces: r.pieces, calls: r.drawCalls, tris: r.triangles, 'orbit ms': r.orbitAvgMs, 'p95 ms': r.orbitP95Ms, fps: r.orbitFps, 'select ms': r.selectMs, 'edit ms': r.editMs, 'cut ms': r.cutMs, 'heap MB': r.heapMb })));
console.log('Repeated loads (heap MB / geometry buffers):', leak.map((l) => `${l.heapMb}/${l.geometries}`).join('  '));
console.log('Saved docs/benchmarks/latest.json');
process.exit(0);
