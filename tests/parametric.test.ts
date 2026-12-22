import { beforeAll, describe, expect, test } from 'vitest';
import { v } from '../src/core/math';
import { evaluate, geometryKey, initKernel } from '../src/core/geometry/solid';
import { resolveRef } from '../src/core/geometry/reference';
import { worldAabb } from '../src/core/geometry/bounds';
import { newHistory, pushHistory, redo, undo } from '../src/core/commands/history';
import { parseProject, ProjectFormatError, serializeProject, validateProject } from '../src/core/io/format';
import { buildInventory, inventoryCsv, summarizeInventory } from '../src/core/report/inventory';
import { runChecks } from '../src/core/validate/checks';
import { Builder } from './helpers';

beforeAll(() => initKernel());

/** A small pool-walkway: circle → 36" offset → 8-section perimeter → fitted beam → radial copies → trimmed decking. */
function walkway() {
  const b = new Builder();
  const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: 108, name: 'Pool wall' } });
  const offset = b.add({ type: 'addReference', ref: { type: 'offset', sourceId: circle, distance: 36 } });
  const ngon = b.add({ type: 'addReference', ref: { type: 'ngon', sourceId: offset, center: [0, 0, 0], radius: 0, sides: 8, fit: 'corners', rotationDeg: 0 } });
  const radial = b.add({ type: 'addReference', ref: { type: 'radial', sourceId: circle, outerId: ngon, count: 8, startDeg: 0, innerRadius: 0 } });
  const beam = b.add({ type: 'addComponent', kind: 'beam', nominal: '2x8', length: 100 });
  b.run({ type: 'placeBetween', id: beam, a: { refId: ngon, index: 0 }, b: { refId: ngon, index: 1 }, justify: 'left', lift: 0 });
  b.run({ type: 'cutToReference', ids: [beam], refId: radial, index: 0 });
  b.run({ type: 'cutToReference', ids: [beam], refId: radial, index: 1 });
  const array = b.add({ type: 'createArray', array: { type: 'radial', sourceIds: [beam], count: 8, countFromRef: ngon, centerRef: circle, sweepDeg: 360 } });
  const board = b.add({ type: 'addComponent', kind: 'decking', nominal: '5/4x6', length: 60, position: [100, -2.75, 7.25] });
  b.run({ type: 'trimToBoundary', ids: [board], refId: circle, keep: 'outside' });
  const diameter = b.add({ type: 'addMeasurement', measurement: { name: 'Pool diameter', value: 216, unit: 'length', source: 'test', status: 'estimated', bindings: [{ target: 'reference', id: circle, field: 'radius', scale: 0.5 }] } });
  return { b, circle, offset, ngon, radial, beam, array, board, diameter };
}
const beams = (b: Builder) => Object.values(b.project.components).filter((c) => c.kind === 'beam');

describe('dependent regeneration', () => {
  test('changing the pool diameter updates offset, perimeter, fitted beam, radial copies and the circular trim', () => {
    const w = walkway();
    const side = (R: number) => 2 * R * Math.sin(Math.PI / 8);
    expect(w.b.c(w.beam).stock.length).toBeCloseTo(side(144), 9);
    w.b.run({ type: 'updateMeasurement', id: w.diameter, patch: { value: 240 } });
    const off = resolveRef(w.b.project, w.offset); expect(off.kind === 'circle' && off.radius).toBe(156);
    expect(beams(w.b)).toHaveLength(8);
    for (const c of beams(w.b)) { const e = evaluate(c.stock, c.ops); expect(c.stock.length).toBeCloseTo(side(156), 9); expect(e.max[0] - e.min[0]).toBeCloseTo(side(156), 6); expect(e.errors).toHaveLength(0); }
    const board = w.b.c(w.board), e = evaluate(board.stock, board.ops);
    expect(100 + e.min[0]).toBeCloseTo(Math.sqrt(120 * 120 - 2.75 * 2.75), 2); // decking now starts at the larger pool wall
  });
  test('changing the number of sections recalculates angular spacing and the number of copies', () => {
    const w = walkway();
    w.b.run({ type: 'updateReference', id: w.ngon, patch: { sides: 12 } });
    w.b.run({ type: 'updateReference', id: w.radial, patch: { count: 12 } });
    expect(beams(w.b)).toHaveLength(12);
    const side = 2 * 144 * Math.sin(Math.PI / 12);
    const vols = beams(w.b).map((c) => evaluate(c.stock, c.ops).volume);
    for (const vol of vols) expect(vol).toBeCloseTo((2 * side - 2 * 1.5 * Math.tan(Math.PI / 12)) / 2 * 1.5 * 7.25, 4);
    w.b.run({ type: 'updateReference', id: w.ngon, patch: { sides: 6 } });
    expect(beams(w.b)).toHaveLength(6);
    // copies share one evaluated shape (same geometry key) while keeping separate identities
    expect(new Set(beams(w.b).map((c) => geometryKey(c.stock, c.ops))).size).toBe(1);
    expect(new Set(beams(w.b).map((c) => c.id)).size).toBe(6);
  });
  test('a hand-edited copy is kept and reported, never silently overwritten or discarded', () => {
    const w = walkway();
    const copy = beams(w.b).find((c) => c.generatedBy?.index === 3)!;
    w.b.run({ type: 'addOp', ids: [copy.id], op: { type: 'notch', face: 'front', at: 20, length: 3.5, depth: 2 } });
    expect(w.b.c(copy.id).manualOverride).toBe(true);
    const r = w.b.run({ type: 'updateMeasurement', id: w.diameter, patch: { value: 240 } });
    expect(r.report.conflicts.map((c) => c.id)).toContain(copy.id);
    expect(w.b.c(copy.id).ops.some((o) => o.type === 'notch')).toBe(true);
    expect(w.b.c(copy.id).stock.length).toBeCloseTo(2 * 144 * Math.sin(Math.PI / 8), 9); // untouched
    expect(runChecks(w.b.project).some((i) => i.kind === 'conflict' && i.ids.includes(copy.id))).toBe(true);
    // reducing the section count would remove it: it is kept and flagged instead
    const r2 = w.b.run({ type: 'updateReference', id: w.ngon, patch: { sides: 3 } });
    expect(w.b.project.components[copy.id]).toBeDefined();
    expect(r2.report.conflicts.find((c) => c.id === copy.id)!.reason).toMatch(/No longer part/);
    // handing it back to the pattern clears the override
    w.b.run({ type: 'updateReference', id: w.ngon, patch: { sides: 8 } });
    w.b.run({ type: 'returnToPattern', ids: [copy.id] });
    expect(w.b.c(copy.id).ops.some((o) => o.type === 'notch')).toBe(false);
    expect(w.b.c(copy.id).conflict).toBeUndefined();
  });
  test('a locked post is preserved and flagged when the measurement that drives it changes', () => {
    const b = new Builder();
    const p1 = b.add({ type: 'addComponent', kind: 'post', position: [0, 0, 0] });
    const p2 = b.add({ type: 'addComponent', kind: 'post', position: [0, 100, 0] });
    const m = b.add({ type: 'addMeasurement', measurement: { name: 'Deck width', value: 240, unit: 'length', source: 't', status: 'proposed', bindings: [
      { target: 'component', id: p1, field: 'placement.position.0', offset: -5.5 }, { target: 'component', id: p2, field: 'placement.position.0', offset: -5.5 }] } });
    b.run({ type: 'updateMeasurement', id: m, patch: { value: 240 } });
    b.run({ type: 'updateMeasurement', id: m, patch: { value: 264 } });
    expect(b.c(p1).placement.position[0]).toBe(258.5);
    b.run({ type: 'move', ids: [p2], delta: [6, 0, 0] });
    b.run({ type: 'setLocked', ids: [p2], locked: true });
    const r = b.run({ type: 'updateMeasurement', id: m, patch: { value: 288 } });
    expect(b.c(p1).placement.position[0]).toBe(282.5);
    expect(b.c(p2).placement.position[0]).toBe(264.5); // 258.5 + 6, untouched
    expect(r.report.conflicts.map((c) => c.id)).toEqual([p2]);
    expect(b.c(p2).conflict).toMatch(/Locked/);
    // locked pieces refuse direct edits with a clear message
    const moved = b.tryRun({ type: 'move', ids: [p2], delta: [1, 0, 0] });
    expect(moved.report.ok).toBe(false); expect(moved.report.errors[0]).toMatch(/locked/i);
    expect(b.tryRun({ type: 'delete', ids: [p2] }).report.ok).toBe(false);
  });
  test('linear array: on-centre spacing, count change, deleted copies stay deleted', () => {
    const b = new Builder();
    const j = b.add({ type: 'addComponent', kind: 'joist', length: 144, headingDeg: 90 });
    const a = b.add({ type: 'createArray', array: { type: 'linear', sourceIds: [j], count: 10, step: [16, 0, 0] } });
    const xs = () => Object.values(b.project.components).map((c) => worldAabb(c).min[0]).sort((x, y) => x - y);
    expect(xs()).toEqual(Array.from({ length: 10 }, (_, i) => expect.closeTo(-1.5 + 16 * i, 9)));
    b.run({ type: 'delete', ids: [`${a}.4.${j}`] });
    b.run({ type: 'updateArray', id: a, patch: { count: 12, step: [12, 0, 0] } });
    expect(Object.keys(b.project.components)).toHaveLength(11);
    expect(b.project.components[`${a}.4.${j}`]).toBeUndefined();
    b.run({ type: 'updateComponent', ids: [j], patch: {}, stock: { length: 120 } });
    for (const c of Object.values(b.project.components)) expect(c.stock.length).toBe(120); // copies follow the original
    b.run({ type: 'deleteArray', id: a, keepCopies: true });
    expect(Object.values(b.project.components).every((c) => c.origin === 'manual' && !c.generatedBy)).toBe(true);
  });
  test('dependency deletion and cycle detection', () => {
    const w = walkway();
    expect(w.b.tryRun({ type: 'deleteReference', id: w.circle }).report.ok).toBe(false); // offset depends on it
    const cyc = w.b.tryRun({ type: 'updateReference', id: w.offset, patch: { sourceId: w.ngon } }); // ngon ← offset ← ngon
    expect(cyc.report.ok).toBe(false); expect(cyc.report.errors[0]).toMatch(/loop/);
    // deleting the radial lines detaches the fitted cuts but keeps the timber's shape
    const before = evaluate(w.b.c(w.beam).stock, w.b.c(w.beam).ops).volume;
    const r = w.b.run({ type: 'deleteReference', id: w.radial });
    expect(r.report.warnings.join()).toMatch(/no longer follow/);
    expect(evaluate(w.b.c(w.beam).stock, w.b.c(w.beam).ops).volume).toBeCloseTo(before, 9);
    expect(runChecks(w.b.project).filter((i) => i.kind === 'lost-reference')).toHaveLength(0);
    // a hand-damaged file with a lost reference is reported by the checks
    const broken = { ...w.b.project, references: { ...w.b.project.references } }; delete broken.references[w.ngon];
    expect(runChecks(broken).some((i) => i.kind === 'lost-reference')).toBe(true);
    expect(validateProject({ ...w.b.project, references: { a: { id: 'a', name: 'a', type: 'offset', sourceId: 'b', distance: 1 }, b: { id: 'b', name: 'b', type: 'offset', sourceId: 'a', distance: 1 } } }).join()).toMatch(/loop/);
  });
  test('undo and redo restore exact previous states, including a whole regeneration', () => {
    const w = walkway();
    let h = newHistory(w.b.project);
    const before = w.b.project;
    w.b.run({ type: 'updateMeasurement', id: w.diameter, patch: { value: 300 } });
    h = pushHistory(h, w.b.project);
    w.b.run({ type: 'delete', ids: [w.board] });
    h = pushHistory(h, w.b.project);
    h = undo(h); expect(h.present.components[w.board]).toBeDefined();
    h = undo(h); expect(h.present).toBe(before);
    expect(h.present.components[w.beam]!.stock.length).toBeCloseTo(2 * 144 * Math.sin(Math.PI / 8), 9);
    h = redo(h); h = redo(h); expect(h.present.components[w.board]).toBeUndefined();
    expect(redo(h)).toBe(h);
  });
  test('editing one board leaves every other component object untouched (selective updates)', () => {
    const w = walkway();
    const before = w.b.project.components;
    w.b.run({ type: 'move', ids: [w.board], delta: [0, 0, 1] });
    const changed = Object.keys(before).filter((id) => before[id] !== w.b.project.components[id]);
    expect(changed).toEqual([w.board]);
  });
  test('duplicate is independent of the original', () => {
    const b = new Builder();
    const id = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x10', length: 99.625 });
    b.run({ type: 'addOp', ids: [id], op: { type: 'crosscut', end: 'end', at: 99.625, miter: 30, bevel: 0, measuredAt: 'long' } });
    const copy = b.add({ type: 'duplicate', ids: [id], offset: [0, 24, 0] });
    b.run({ type: 'updateOp', id: copy, opId: b.c(copy).ops[0]!.id, patch: { miter: 45 } });
    b.run({ type: 'updateComponent', ids: [copy], patch: {}, stock: { length: 80 } });
    expect(b.c(id).stock.length).toBe(99.625); expect((b.c(id).ops[0] as { miter: number }).miter).toBe(30);
    expect(v.dist(b.c(copy).placement.position, v.add(b.c(id).placement.position, [0, 24, 0]))).toBeLessThan(1e-12);
  });
});

describe('persistence', () => {
  test('save and reload preserves identities, machining history and regenerates identical geometry', () => {
    const w = walkway();
    const text = serializeProject(w.b.project);
    const loaded = parseProject(text);
    expect(loaded).toEqual(JSON.parse(JSON.stringify(w.b.project)));
    expect(Object.keys(loaded.components)).toEqual(Object.keys(w.b.project.components));
    for (const c of Object.values(w.b.project.components)) {
      const l = loaded.components[c.id]!;
      expect(l.ops).toEqual(c.ops);
      expect(evaluate(l.stock, l.ops).volume).toBe(evaluate(c.stock, c.ops).volume);
    }
    // the reloaded project is still parametric
    const b2 = new Builder(loaded);
    b2.run({ type: 'updateMeasurement', id: w.diameter, patch: { value: 240 } });
    expect(b2.c(w.beam).stock.length).toBeCloseTo(2 * 156 * Math.sin(Math.PI / 8), 9);
    expect(text).not.toMatch(/positions|indices|vertices/); // no display meshes in the file
  });
  test('damaged, foreign and newer files are rejected with a clear message', () => {
    expect(() => parseProject('{not json')).toThrow(ProjectFormatError);
    expect(() => parseProject('{"hello":1}')).toThrow(/not a Timberwright project/);
    const w = walkway(); const doc = JSON.parse(serializeProject(w.b.project));
    expect(() => parseProject(JSON.stringify({ ...doc, version: 99 }))).toThrow(/newer version/);
    const bad = JSON.parse(JSON.stringify(doc)); bad.components[w.beam].stock.length = 'long';
    expect(() => parseProject(JSON.stringify(bad))).toThrow(/invalid stock/);
    const noPos = JSON.parse(JSON.stringify(doc)); delete noPos.components[w.beam].placement;
    expect(() => parseProject(JSON.stringify(noPos))).toThrow(/invalid position/);
  });
  test('a project that fails its integrity check is never serialised', () => {
    const w = walkway();
    const corrupt = { ...w.b.project, components: { ...w.b.project.components, [w.beam]: { ...w.b.c(w.beam), stock: { ...w.b.c(w.beam).stock, length: NaN } } } };
    expect(() => serializeProject(corrupt)).toThrow(/integrity check/);
  });
});

describe('material inventory', () => {
  test('rows, finished lengths, cut text, summary and CSV', () => {
    const w = walkway();
    const house = w.b.add({ type: 'addComponent', kind: 'generic', stock: { width: 100, thickness: 100 }, length: 100, position: [500, 0, 0] });
    w.b.run({ type: 'group', ids: [house], name: 'House', reference: true });
    const rows = buildInventory(w.b.project);
    expect(rows).toHaveLength(9); // 8 beams + 1 decking board; the reference house is excluded
    const beam = rows.find((r) => r.id === w.beam)!;
    expect(beam.nominal).toBe('2×8'); expect([beam.actualThickness, beam.actualWidth]).toEqual([1.5, 7.25]);
    expect(beam.finishedLength).toBeCloseTo(2 * 144 * Math.sin(Math.PI / 8), 6);
    expect(beam.suggestedStock).toBe(120);
    expect(beam.cuts).toMatch(/Cut to fit layout line; Cut to fit layout line/);
    const deck = rows.find((r) => r.id === w.board)!;
    expect(deck.cuts).toMatch(/Curved trim to radius 108"/);
    expect(deck.finishedLength).toBeLessThan(deck.stockLength);
    const sum = summarizeInventory(rows);
    expect(sum.find((s) => s.nominal === '2×8')!.count).toBe(8);
    const csv = inventoryCsv(w.b.project, rows);
    expect(csv).toMatch(/PRELIMINARY/); expect(csv).toMatch(/Not a purchasing list/);
    expect(csv.split('\r\n').filter((l) => l.startsWith(w.beam + ',') || l.includes(`.${w.beam},`))).toHaveLength(8);
  });
});

describe('fit cuts on a pattern', () => {
  const field = () => {
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: 90 } });
    const edge = b.add({ type: 'addReference', ref: { type: 'offset', sourceId: circle, distance: 36 } });
    const first = b.add({ type: 'addComponent', kind: 'decking', nominal: '5/4x6', length: 96, position: [-48, 80, 7.25], orientation: 'flat' });
    const arr = b.add({ type: 'createArray', array: { type: 'linear', sourceIds: [first], count: 9, step: [0, 5.75, 0] } });
    return { b, circle, edge, first, arr };
  };
  const radii = (b: Builder) => {
    let min = Infinity, max = 0;
    for (const c of Object.values(b.project.components)) {
      const s = evaluate(c.stock, c.ops); if (!s.mesh) continue;
      for (let i = 0; i < s.mesh.positions.length; i += 3) {
        const local: [number, number, number] = [s.mesh.positions[i]!, s.mesh.positions[i + 1]!, s.mesh.positions[i + 2]!];
        const w = v.add(c.placement.position, local); // boards are laid flat and unrotated here, so world = corner + local
        const r = Math.hypot(w[0], w[1]); min = Math.min(min, r); max = Math.max(max, r);
      }
    }
    return { min, max };
  };

  test('trimming an original together with its copies breaks the pattern apart and cuts each board where it lies', () => {
    const { b, circle, edge, arr } = field();
    const all = () => Object.keys(b.project.components);
    b.run({ type: 'trimToBoundary', ids: all(), refId: circle, keep: 'outside', deleteRemoved: true });
    expect(b.project.arrays[arr]).toBeUndefined();
    expect(b.last.report.warnings.join(' ')).toMatch(/broken apart/);
    expect(Object.values(b.project.components).every((c) => !c.generatedBy && !c.conflict && !c.manualOverride)).toBe(true);
    b.run({ type: 'trimToBoundary', ids: all(), refId: edge, keep: 'inside', deleteRemoved: true });
    // geometry, checked from first principles: nothing inside the 90" pool circle, nothing beyond the 126" walkway edge
    const r = radii(b);
    expect(r.min).toBeGreaterThanOrEqual(90 - 0.006);
    expect(r.min).toBeLessThan(90.05);
    expect(r.max).toBeLessThanOrEqual(126 + 1e-6);
    expect(r.max).toBeGreaterThan(125.9);
    // boards wholly outside the walkway edge are gone for good: rows at y ≥ 126 (the last, starting at 126) cannot survive
    for (const c of Object.values(b.project.components)) expect(c.placement.position[1]).toBeLessThan(126);
  });

  test('a pattern copy trimmed away on its own stays removed (it does not grow back)', () => {
    const { b, edge, first, arr } = field();
    const copies = Object.keys(b.project.components).filter((id) => id !== first);
    const before = copies.length;
    b.run({ type: 'trimToBoundary', ids: copies, refId: edge, keep: 'inside', deleteRemoved: true });
    expect(b.project.arrays[arr], 'pattern is kept when only copies are cut').toBeDefined();
    const left = Object.keys(b.project.components).filter((id) => id !== first);
    expect(left.length).toBeLessThan(before);
    b.run({ type: 'move', ids: [first], delta: [1, 0, 0] }); // any later change to the original must not resurrect them
    expect(Object.keys(b.project.components).filter((id) => id !== first).length).toBe(left.length);
  });
});
