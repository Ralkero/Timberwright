import { beforeAll, describe, expect, test } from 'vitest';
import { execute } from '../src/core/commands/commands';
import { evaluate, initKernel } from '../src/core/geometry/solid';
import { resolveRef } from '../src/core/geometry/reference';
import { parseProject, serializeProject } from '../src/core/io/format';
import { emptyProject } from '../src/core/model/types';
import { buildInventory } from '../src/core/report/inventory';
import { buildCarpentryExample, buildCircularExample } from '../src/core/samples/examples';
import { buildKristensDeck, deckFacts } from '../src/core/samples/kristensDeck';
import { runChecks, worldPoints } from '../src/core/validate/checks';

beforeAll(() => initKernel());

describe("Kristen's Deck sample", () => {
  const t0 = performance.now();
  let s: ReturnType<typeof buildKristensDeck>;
  beforeAll(() => { s = buildKristensDeck(); });

  test('is produced purely by replaying public commands from an empty project (Demonstration D)', () => {
    let p = emptyProject(s.project.name);
    for (const cmd of s.log) { const r = execute(p, cmd); expect(r.report.ok).toBe(true); p = r.project; }
    const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, val) => (k === 'id' && typeof val === 'string' && val.startsWith('p-') ? 'P' : k === 'createdAt' || k === 'modifiedAt' ? 'T' : val)));
    expect(strip(p)).toEqual(strip(s.project));
    console.log(`Kristen's Deck: ${s.log.length} commands → ${Object.keys(p.components).length} components, built in ${(performance.now() - t0).toFixed(0)} ms`);
  });
  test('every piece has valid geometry and the full set of expected parts exists', () => {
    const f = deckFacts(s.project);
    expect(f.invalid).toEqual([]);
    expect(f.components).toBeGreaterThan(600);
    const kinds = new Set(Object.values(s.project.components).map((c) => c.kind));
    for (const k of ['post', 'beam', 'joist', 'rim', 'decking', 'rail', 'baluster', 'stair', 'footing', 'generic']) expect(kinds.has(k as never)).toBe(true);
  });
  test('the walkway goes the full 360° around the pool', () => {
    const pool = Object.values(s.project.references).find((r) => r.name.startsWith('Pool wall'))!;
    if (pool.type !== 'circle') throw new Error();
    const covered = new Array(72).fill(false);
    for (const c of Object.values(s.project.components)) {
      if (c.kind !== 'decking' || c.layer !== 'decking') continue;
      for (const p of worldPoints(c)) {
        const r = Math.hypot(p[0] - pool.center[0], p[1] - pool.center[1]);
        if (r > pool.radius - 0.1 && r < pool.radius + 40) covered[Math.floor((((Math.atan2(p[1] - pool.center[1], p[0] - pool.center[0]) * 180) / Math.PI + 360) % 360) / 5)] = true;
      }
    }
    expect(covered.filter(Boolean).length).toBe(72); // decking present in every 5° sector around the pool
  });
  test('no new decking or framing intrudes into the pool', () => {
    const pool = Object.values(s.project.references).find((r) => r.name.startsWith('Pool wall'))!;
    if (pool.type !== 'circle') throw new Error();
    for (const c of Object.values(s.project.components)) {
      if (c.layer === 'pool' || !['decking', 'joist', 'rim', 'beam'].includes(c.kind)) continue;
      for (const p of worldPoints(c)) expect(Math.hypot(p[0] - pool.center[0], p[1] - pool.center[1])).toBeGreaterThan(pool.radius - 0.02);
    }
  });
  test('consistency checks: no invalid cuts, lost references or cycles', () => {
    const issues = runChecks(s.project);
    const count = (k: string) => issues.filter((i) => i.kind === k).length;
    expect(count('invalid-cut')).toBe(0); expect(count('lost-reference')).toBe(0); expect(count('cycle')).toBe(0); expect(count('invalid-dimension')).toBe(0);
    console.log('Deck checks:', Object.fromEntries([...new Set(issues.map((i) => i.kind))].map((k) => [k, count(k)])));
    for (const i of issues.filter((x) => x.kind === 'intersection' || x.kind === 'unsupported')) console.log('  ', i.message);
    for (const i of issues.filter((x) => x.kind === 'no-effect' || x.kind === 'clearance')) console.log('  ', i.message);
  });
  test('changing the pool diameter moves the pool, walkway layout and fitted framing together', () => {
    const m = Object.values(s.project.measurements).find((x) => x.name.startsWith('Pool diameter'))!;
    const r = execute(s.project, { type: 'updateMeasurement', id: m.id, patch: { value: 264 } });
    expect(r.report.ok).toBe(true);
    const walk = Object.values(r.project.references).find((x) => x.name.startsWith('Walkway outside edge'))!;
    const res = resolveRef(r.project, walk.id); expect(res.kind === 'circle' && res.radius).toBe(132 + 36);
    const wall = Object.values(r.project.components).find((c) => c.name === 'Pool wall')!;
    expect(wall.stock.width).toBe(264);
    const rim = Object.values(r.project.components).find((c) => c.name === 'Walkway rim')!;
    expect(rim.stock.length).toBeCloseTo(2 * 168 * Math.tan(Math.PI / 16), 6);
    expect(evaluate(rim.stock, rim.ops).errors).toEqual([]);
  });
  test('saves, reloads and reports', () => {
    const loaded = parseProject(serializeProject(s.project));
    expect(Object.keys(loaded.components).length).toBe(Object.keys(s.project.components).length);
    const rows = buildInventory(loaded);
    expect(rows.every((r) => !r.reference)).toBe(true);
    expect(rows.length).toBeGreaterThan(300);
    const unresolved = Object.values(loaded.measurements).filter((m) => m.status !== 'field-verified' && m.status !== 'owner-specified');
    expect(unresolved.length).toBeGreaterThan(10);
  });
});

describe('example projects', () => {
  test('woodworking cuts example is valid', () => {
    const s = buildCarpentryExample();
    for (const c of Object.values(s.project.components)) expect(evaluate(c.stock, c.ops).errors).toEqual([]);
    expect(runChecks(s.project).filter((i) => i.severity === 'error')).toEqual([]);
  });
  test('circular walkway example is valid and follows its diameter', () => {
    const s = buildCircularExample();
    expect(runChecks(s.project).filter((i) => i.severity === 'error')).toEqual([]);
    const m = Object.values(s.project.measurements)[0]!;
    const r = execute(s.project, { type: 'updateMeasurement', id: m.id, patch: { value: 240 } });
    const beams = Object.values(r.project.components).filter((c) => c.kind === 'beam');
    expect(beams).toHaveLength(12);
    for (const b of beams) expect(b.stock.length).toBeCloseTo(2 * 156 * Math.sin(Math.PI / 12), 6);
  });
});

describe('measurement register bindings in the samples', () => {
  test('re-entering every recorded value changes nothing (each binding matches the model as built)', () => {
    const p = buildKristensDeck().project;
    const key = (q: typeof p) => JSON.stringify(Object.values(q.components).map((c) => [c.id, c.placement, c.stock, c.ops, c.conflict]));
    for (const m of Object.values(p.measurements)) {
      if (m.value === null || m.bindings.length === 0) continue;
      const r = execute(p, { type: 'updateMeasurement', id: m.id, patch: { value: m.value } });
      expect(r.report.ok, m.name).toBe(true);
      expect(r.report.conflicts, m.name).toEqual([]);
      expect(key(r.project) === key(p), `"${m.name}" should already agree with the model`).toBe(true);
    }
  });
  test('moving the main beam line 3" moves every bound post, footing and beam ply exactly 3" toward the house', () => {
    const p = buildKristensDeck().project;
    const m = Object.values(p.measurements).find((x) => x.name.startsWith('Main beam line'))!;
    const r = execute(p, { type: 'updateMeasurement', id: m.id, patch: { value: m.value! - 3 } });
    expect(r.report.ok).toBe(true);
    expect(m.bindings.length).toBeGreaterThan(8);
    for (const b of m.bindings) expect(r.project.components[b.id]!.placement.position[0] - p.components[b.id]!.placement.position[0]).toBeCloseTo(3, 9);
  });
});
