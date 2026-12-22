import { beforeAll, describe, expect, test } from 'vitest';
import { DEG, qFromHPR, qRotate, qToHPR, toWorld, v, type Vec3 } from '../src/core/math';
import { circleSegments, crosscutPlane, TOL } from '../src/core/geometry/machining';
import { evaluate, initKernel, intersectionVolume } from '../src/core/geometry/solid';
import { keyPoints, polygonMetrics, resolveRef } from '../src/core/geometry/reference';
import { worldAabb } from '../src/core/geometry/bounds';
import { runChecks, worldPoints } from '../src/core/validate/checks';
import type { CrosscutOp, MachiningOp, Stock } from '../src/core/model/types';
import { Builder } from './helpers';

beforeAll(() => initKernel());
const tan = (d: number) => Math.tan(d * DEG);
const box = (length: number, width: number, thickness: number): Stock => ({ shape: 'box', length, width, thickness });
const cut = (o: Partial<CrosscutOp>): CrosscutOp => ({ id: 'x', enabled: true, type: 'crosscut', end: 'end', at: 96, miter: 0, bevel: 0, measuredAt: 'long', ...o });

describe('stock and transforms', () => {
  test('a 2x10 is 1-1/2 × 9-1/4 and keeps its entered length', () => {
    const b = new Builder();
    const id = b.add({ type: 'addComponent', kind: 'joist', nominal: '2x10', length: 99.625 });
    const c = b.c(id);
    expect(c.stock).toEqual({ shape: 'box', length: 99.625, width: 9.25, thickness: 1.5 });
    // on edge: 9-1/4 stands vertical, 1-1/2 is horizontal
    const bb = worldAabb(c);
    expect(bb.min).toEqual([0, 0, 0]);
    expect(bb.max[0]).toBeCloseTo(99.625, 12); expect(bb.max[1]).toBeCloseTo(1.5, 12); expect(bb.max[2]).toBeCloseTo(9.25, 12);
    expect(evaluate(c.stock, c.ops).volume).toBe(99.625 * 9.25 * 1.5);
  });
  test('heading / pitch / roll round trip and rotate as a carpenter expects', () => {
    for (const [h, p, r] of [[0, 0, 0], [30, 0, 90], [-135, 20, 0], [90, -90, 0], [45, 10, -30]] as const) {
      const back = qToHPR(qFromHPR(h, p, r));
      const q1 = qFromHPR(h, p, r), q2 = qFromHPR(back.heading, back.pitch, back.roll);
      for (const axis of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]) expect(v.dist(qRotate(q1, axis), qRotate(q2, axis))).toBeLessThan(1e-9);
    }
    // heading 90 turns "along X" into "along Y"; an upright post points up
    expect(v.dist(qRotate(qFromHPR(90, 0, 0), [1, 0, 0]), [0, 1, 0])).toBeLessThan(1e-12);
    expect(v.dist(qRotate(qFromHPR(0, -90, 0), [1, 0, 0]), [0, 0, 1])).toBeLessThan(1e-12);
  });
  test('move, rotate about own centre, and face alignment with clearance', () => {
    const b = new Builder();
    const a = b.add({ type: 'addComponent', kind: 'post', nominal: '6x6', length: 96, position: [0, 0, 0] });
    const j = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x4', length: 48, position: [40, 20, 0] });
    b.run({ type: 'move', ids: [j], delta: [6, 0, 0] });
    expect(worldAabb(b.c(j)).min[0]).toBeCloseTo(46, 12);
    b.run({ type: 'align', ids: [j], anchorId: a, axis: 0, mode: 'after', clearance: 0.5 });
    expect(worldAabb(b.c(j)).min[0]).toBeCloseTo(5.5 + 0.5, 12); // post is 5-1/2 wide
    b.run({ type: 'align', ids: [j], anchorId: a, axis: 2, mode: 'max' });
    expect(worldAabb(b.c(j)).max[2]).toBeCloseTo(96, 12);
    const before = worldAabb(b.c(j));
    b.run({ type: 'rotate', ids: [j], axis: 'z', angleDeg: 90 });
    const after = worldAabb(b.c(j));
    // a 48 x 3.5 footprint turned 90° about its own centre becomes 3.5 x 48 about the same centre
    expect((after.min[0] + after.max[0]) / 2).toBeCloseTo((before.min[0] + before.max[0]) / 2, 9);
    expect(after.max[0] - after.min[0]).toBeCloseTo(3.5, 9); expect(after.max[1] - after.min[1]).toBeCloseTo(48, 9);
  });
  test('distribute evenly and space on centre', () => {
    const b = new Builder();
    const ids = [0, 10, 50, 64].map((x) => b.add({ type: 'addComponent', kind: 'joist', length: 96, headingDeg: 90, position: [x, 0, 0] }));
    b.run({ type: 'spaceOnCenter', ids, axis: 0, spacing: 16 });
    expect(ids.map((id) => worldAabb(b.c(id)).min[0])).toEqual([-1.5, 14.5, 30.5, 46.5].map((x) => expect.closeTo(x, 9)));
    b.run({ type: 'move', ids: [ids[3]!], delta: [12, 0, 0] });
    b.run({ type: 'distribute', ids, axis: 0 });
    const xs = ids.map((id) => worldAabb(b.c(id)).min[0]);
    expect(xs[1]! - xs[0]!).toBeCloseTo(20, 9); expect(xs[2]! - xs[1]!).toBeCloseTo(20, 9); expect(xs[3]! - xs[2]!).toBeCloseTo(20, 9);
  });
});

describe('saw cuts', () => {
  test('square crosscut to length', () => {
    const r = evaluate(box(96, 9.25, 1.5), [cut({ at: 80.4375 })]);
    expect(r.max[0]).toBeCloseTo(80.4375, 9);
    expect(r.volume).toBeCloseTo(80.4375 * 9.25 * 1.5, 6);
  });
  test('45° miter on a 3-1/2" face: long point minus short point = 3-1/2"', () => {
    const info = crosscutPlane(box(96, 3.5, 1.5), cut({ miter: 45 }));
    expect(info.longX).toBeCloseTo(96, 12);
    expect(info.longX - info.shortX).toBeCloseTo(3.5, 12);
    const r = evaluate(box(96, 3.5, 1.5), [cut({ miter: 45 })]);
    expect(r.volume).toBeCloseTo(96 * 3.5 * 1.5 - (3.5 * 3.5 / 2) * 1.5, 6);
  });
  test.each([15, 22.5, 30, 45, 60])('miter %s°: long − short = width × tan(angle); included angle = 90° − miter', (m) => {
    const s = box(120, 9.25, 1.5);
    const info = crosscutPlane(s, cut({ miter: m, at: 120 }));
    expect(info.longX - info.shortX).toBeCloseTo(9.25 * tan(m), 10);
    // direction of the cut line across the face vs the board edge (X axis)
    const line: Vec3 = [-info.normal[1], info.normal[0], 0];
    const included = Math.acos(Math.abs(v.dot(v.norm(line), [1, 0, 0]))) / DEG;
    expect(included).toBeCloseTo(90 - m, 9);
  });
  test('positive miter puts the long point on the front edge at both ends; negative on the back edge', () => {
    const s = box(96, 5.5, 1);
    const ops: MachiningOp[] = [cut({ id: 'a', end: 'start', at: 0, miter: 30 }), cut({ id: 'b', end: 'end', at: 96, miter: 30 })];
    const r = evaluate(s, ops);
    // trapezoid: long edge (front, y=0) = 96, short edge (back) = 96 − 2 × 5.5 tan30
    expect(r.max[0] - r.min[0]).toBeCloseTo(96, 9);
    expect(r.volume).toBeCloseTo((96 + 96 - 2 * 5.5 * tan(30)) / 2 * 5.5 * 1, 6);
    const pts = r.mesh!.positions; let backMin = Infinity, backMax = -Infinity;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1]! - 5.5) < 1e-4) { backMin = Math.min(backMin, pts[i]!); backMax = Math.max(backMax, pts[i]!); }
    expect(backMin).toBeCloseTo(5.5 * tan(30), 4); expect(backMax).toBeCloseTo(96 - 5.5 * tan(30), 4);
    const neg = crosscutPlane(s, cut({ miter: -30 }));
    expect(neg.edgeX[1]).toBeCloseTo(96, 12); // corner (y = width, z = 0) is now the long point
  });
  test('bevel 30° through 1-1/2": long − short = 1.5 × tan30, long point on the bottom face', () => {
    const s = box(96, 5.5, 1.5);
    const info = crosscutPlane(s, cut({ bevel: 30 }));
    expect(info.longX - info.shortX).toBeCloseTo(1.5 * tan(30), 12);
    expect(info.edgeX[0]).toBeCloseTo(96, 12); expect(info.edgeX[2]).toBeCloseTo(96 - 1.5 * tan(30), 12);
    expect(evaluate(s, [cut({ bevel: 30 })]).volume).toBeCloseTo(96 * 5.5 * 1.5 - (1.5 * 1.5 * tan(30) / 2) * 5.5, 6);
  });
  test('compound cut (miter 30°, bevel 20°) matches the plane x = −y·tan(m) − z·tan(b)/cos(m)', () => {
    const W = 5.5, T = 1.5, m = 30, bv = 20;
    const s = box(96, W, T);
    const info = crosscutPlane(s, cut({ miter: m, bevel: bv }));
    const drop = W * tan(m) + T * tan(bv) / Math.cos(m * DEG);
    expect(info.longX - info.shortX).toBeCloseTo(drop, 10);
    // removed volume = ∫∫ (W tan m · y/W + …) = W·T·(W tan m / 2 + T tan b / (2 cos m))
    const removed = W * T * (W * tan(m) / 2 + T * tan(bv) / (2 * Math.cos(m * DEG)));
    expect(evaluate(s, [cut({ miter: m, bevel: bv })]).volume).toBeCloseTo(96 * W * T - removed, 6);
  });
  test('short-point and centre referencing', () => {
    const s = box(96, 3.5, 1.5);
    expect(crosscutPlane(s, cut({ miter: 45, at: 60, measuredAt: 'short' })).longX).toBeCloseTo(63.5, 12);
    expect(crosscutPlane(s, cut({ miter: 45, at: 60, measuredAt: 'center' })).longX).toBeCloseTo(61.75, 12);
  });
  test('rip and bevelled rip', () => {
    const r = evaluate(box(96, 9.25, 1.5), [{ id: 'r', enabled: true, type: 'rip', axis: 'width', keep: 7, from: 'near', bevel: 0 }]);
    expect(r.max[1]).toBeCloseTo(7, 9); expect(r.volume).toBeCloseTo(96 * 7 * 1.5, 6);
    const b = evaluate(box(96, 9.25, 1.5), [{ id: 'r', enabled: true, type: 'rip', axis: 'width', keep: 7, from: 'near', bevel: 15 }]);
    expect(b.volume).toBeCloseTo(96 * (7 * 1.5 - 1.5 * 1.5 * tan(15) / 2), 6);
  });
  test('rectangular notch removes exactly its own volume and keeps overall size', () => {
    const s = box(96, 9.25, 1.5);
    const r = evaluate(s, [{ id: 'n', enabled: true, type: 'notch', face: 'front', at: 12, length: 5.5, depth: 3.5 }]);
    expect(r.volume).toBeCloseTo(96 * 9.25 * 1.5 - 5.5 * 3.5 * 1.5, 6);
    expect(r.max).toEqual([96, 9.25, 1.5].map((x) => expect.closeTo(x, 9)));
    const endNotch = evaluate(s, [{ id: 'n', enabled: true, type: 'notch', face: 'back', at: 90, length: 6, depth: 2 }]);
    expect(endNotch.volume).toBeCloseTo(96 * 9.25 * 1.5 - 6 * 2 * 1.5, 6);
    const pocket = evaluate(box(96, 5.5, 5.5), [{ id: 'n', enabled: true, type: 'notch', face: 'top', at: 10, length: 3.5, depth: 1.5, across: { offset: 1, size: 3.5 } }]);
    expect(pocket.volume).toBeCloseTo(96 * 5.5 * 5.5 - 3.5 * 1.5 * 3.5, 6);
  });
  test('drilled hole', () => {
    const r = evaluate(box(24, 3.5, 1.5), [{ id: 'h', enabled: true, type: 'hole', face: 'top', at: 12, offset: 1.75, diameter: 1 }]);
    const removed = 24 * 3.5 * 1.5 - r.volume;
    expect(removed).toBeGreaterThan(Math.PI * 0.25 * 1.5 * 0.995); // facets are inscribed, so slightly less than the true cylinder expect(removed).toBeLessThanOrEqual(Math.PI * 0.25 * 1.5 + 1e-9);
  });
  test('invalid cuts are rejected, not silently applied', () => {
    const all = evaluate(box(96, 3.5, 1.5), [cut({ at: -5 })]);
    expect(all.errors[0]!.message).toMatch(/entire piece/);
    expect(all.volume).toBeCloseTo(96 * 3.5 * 1.5, 6); // the bad cut was skipped
    expect(() => crosscutPlane(box(96, 3.5, 1.5), cut({ miter: 90 }))).toThrow();
    const b = new Builder();
    const id = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x4', length: 96 });
    expect(b.tryRun({ type: 'addOp', ids: [id], op: { type: 'crosscut', end: 'end', at: -1, miter: 0, bevel: 0, measuredAt: 'long' } }).report.ok).toBe(false);
    expect(b.c(id).ops).toHaveLength(0);
    expect(b.tryRun({ type: 'updateComponent', ids: [id], patch: {}, stock: { length: 0 } }).report.ok).toBe(false);
    expect(b.tryRun({ type: 'addOp', ids: [id], op: { type: 'notch', face: 'front', at: 4, length: 0, depth: 1 } }).report.ok).toBe(false);
  });
  test('a notch through the full width leaves two pieces, which is reported and can be split into tracked pieces', () => {
    const b = new Builder();
    const id = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x4', length: 96, orientation: 'flat' });
    const r = b.run({ type: 'addOp', ids: [id], op: { type: 'notch', face: 'front', at: 40, length: 4, depth: 3.5 } });
    expect(r.report.warnings.join()).toMatch(/2 separate pieces/);
    expect(runChecks(b.project).some((i) => i.kind === 'invalid-cut')).toBe(true);
    const s = b.run({ type: 'splitPieces', id });
    const other = b.c(s.report.created[0]!);
    expect(other.splitFrom).toBe(id);
    const a = evaluate(b.c(id).stock, b.c(id).ops), o = evaluate(other.stock, other.ops);
    expect(a.pieces).toBe(1); expect(o.pieces).toBe(1);
    expect([a.max[0] - a.min[0], o.max[0] - o.min[0]].sort((x, y) => x - y)).toEqual([expect.closeTo(40, 6), expect.closeTo(52, 6)]);
  });
  test('splitting a board at a saw line preserves both identities and total material', () => {
    const b = new Builder();
    const id = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x6', length: 120 });
    const r = b.run({ type: 'split', id, at: 70, miter: 20 });
    const A = b.c(id), B = b.c(r.report.created[0]!);
    expect(B.splitFrom).toBe(id);
    expect(evaluate(A.stock, A.ops).volume + evaluate(B.stock, B.ops).volume).toBeCloseTo(120 * 5.5 * 1.5, 6);
  });
});

describe('circles, radial layout and polygons', () => {
  test('curve tolerance: facets never deviate more than the documented tolerance', () => {
    for (const r of [6, 54, 108, 144, 240]) { const n = circleSegments(r); expect(r * (1 - Math.cos(Math.PI / n))).toBeLessThanOrEqual(TOL.curve); }
  });
  test('circular trim keeps true-radius geometry (independent area integration)', () => {
    const R = 108, y0 = 20, W = 5.5, L = 150, T = 1;
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: R } });
    const id = b.add({ type: 'addComponent', kind: 'decking', nominal: '5/4x6', length: L, position: [0, y0, 0] });
    b.run({ type: 'trimToBoundary', ids: [id], refId: circle, keep: 'outside' });
    const c = b.c(id), res = evaluate(c.stock, c.ops);
    // every vertex of the finished board is on or outside the pool circle (within tolerance)
    for (const p of worldPoints(c)) expect(Math.hypot(p[0], p[1])).toBeGreaterThanOrEqual(R - TOL.curve - 1e-4);
    // the cut end reaches furthest along the board on its far edge: x = sqrt(R² − y²) at the near (y0) edge
    // (measured along the board the facet tolerance is magnified by 1/cos of the crossing angle)
    expect(Math.abs(res.min[0] - Math.sqrt(R * R - (y0 + W) ** 2))).toBeLessThan(TOL.curve * 1.2);
    // area outside the circle by Simpson integration of (L − sqrt(R² − y²)) over the board width
    const f = (y: number) => L - Math.sqrt(R * R - y * y); const n = 2000; let sum = f(y0) + f(y0 + W);
    for (let i = 1; i < n; i++) sum += f(y0 + (W * i) / n) * (i % 2 ? 4 : 2);
    const area = (sum * W) / n / 3;
    expect(res.volume / T).toBeCloseTo(area, 1);
    expect(Math.abs(res.volume / T - area)).toBeLessThan(W * TOL.curve * 1.01);
    // the model stores the true radius, not facets
    const op = c.ops[0]!; expect(op.type === 'boundary' && op.shape.kind === 'circle' && op.shape.radius).toBe(R);
  });
  test('a board crossing the whole pool is divided into two tracked pieces; boards beyond it are untouched', () => {
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: 60 } });
    const across = b.add({ type: 'addComponent', kind: 'decking', length: 200, position: [-100, -2.75, 0] });
    const clear = b.add({ type: 'addComponent', kind: 'decking', length: 200, position: [-100, 70, 0] });
    const inside = b.add({ type: 'addComponent', kind: 'decking', length: 20, position: [-10, 10, 0] });
    const r = b.run({ type: 'trimToBoundary', ids: [across, clear, inside], refId: circle, keep: 'outside', deleteRemoved: true });
    expect(r.report.created).toHaveLength(1);
    expect(b.c(clear).ops).toHaveLength(0);
    expect(b.project.components[inside]).toBeUndefined();
    const second = b.c(r.report.created[0]!);
    for (const c of [b.c(across), second]) { const e = evaluate(c.stock, c.ops); expect(e.pieces).toBe(1); expect(e.max[0] - e.min[0]).toBeCloseTo(100 - Math.sqrt(60 * 60 - 2.75 * 2.75), 2); }
  });
  test('octagon around a circle: closure, side length 2R·tan(π/8), interior angles 135°', () => {
    const R = 144;
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [10, -5, 0], radius: 108 } });
    const off = b.add({ type: 'addReference', ref: { type: 'offset', sourceId: circle, distance: 36 } });
    const res0 = resolveRef(b.project, off); expect(res0.kind === 'circle' && res0.radius).toBe(R); // concentric offset
    const ngon = b.add({ type: 'addReference', ref: { type: 'ngon', sourceId: off, center: [0, 0, 0], radius: 0, sides: 8, fit: 'flats', rotationDeg: 0 } });
    const res = resolveRef(b.project, ngon); if (res.kind !== 'polygon') throw new Error();
    const m = polygonMetrics(res.points);
    expect(m.closed).toBe(true);
    for (const s of m.sideLengths) expect(s).toBeCloseTo(2 * R * Math.tan(Math.PI / 8), 9);
    for (const a of m.interiorAnglesDeg) expect(a).toBeCloseTo(135, 9);
    for (const p of res.points) expect(Math.hypot(p[0] - 10, p[1] + 5)).toBeCloseTo(R / Math.cos(Math.PI / 8), 9);
    const corners = b.add({ type: 'addReference', ref: { type: 'ngon', sourceId: off, center: [0, 0, 0], radius: 0, sides: 12, fit: 'corners', rotationDeg: 15 } });
    for (const p of keyPoints(resolveRef(b.project, corners))) expect(Math.hypot(p[0] - 10, p[1] + 5)).toBeCloseTo(R, 9);
  });
  test('radial lines are evenly spaced and run from the circle to the outside boundary', () => {
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: 100 } });
    const off = b.add({ type: 'addReference', ref: { type: 'offset', sourceId: circle, distance: 36 } });
    const rad = b.add({ type: 'addReference', ref: { type: 'radial', sourceId: circle, outerId: off, count: 10, startDeg: 0 } });
    const res = resolveRef(b.project, rad); if (res.kind !== 'segments') throw new Error();
    expect(res.segments).toHaveLength(10);
    res.segments.forEach(([a, c], i) => {
      expect(Math.hypot(a[0], a[1])).toBeCloseTo(100, 9); expect(Math.hypot(c[0], c[1])).toBeCloseTo(136, 9);
      expect(((Math.atan2(c[1], c[0]) / DEG) + 360) % 360).toBeCloseTo(36 * i, 9);
    });
  });
  test('radial duplication: N copies at 360/N, equal radius, chord 2r·sin(π/N)', () => {
    const b = new Builder();
    const post = b.add({ type: 'addComponent', kind: 'post', nominal: '4x4', length: 48, position: [98.25, -1.75, 0] });
    b.run({ type: 'createArray', array: { type: 'radial', sourceIds: [post], count: 12, center: [0, 0, 0], sweepDeg: 360 } });
    const all = Object.values(b.project.components);
    expect(all).toHaveLength(12);
    const centers = all.map((c) => toWorld(c.placement, [24, 1.75, 1.75]));
    centers.forEach((p) => expect(Math.hypot(p[0], p[1])).toBeCloseTo(100, 9));
    const sorted = centers.map((p) => Math.atan2(p[1], p[0])).sort((x, y) => x - y);
    for (let i = 1; i < sorted.length; i++) expect((sorted[i]! - sorted[i - 1]!) / DEG).toBeCloseTo(30, 9);
    expect(v.dist(centers[0]!, toWorld(b.c(`${Object.keys(b.project.arrays)[0]}.1.${post}`).placement, [24, 1.75, 1.75]))).toBeCloseTo(2 * 100 * Math.sin(Math.PI / 12), 9);
  });
  test('perimeter timber fitted between polygon corners: long point = side length, ends mitered at 180°/N', () => {
    const N = 8, R = 144, W = 1.5, H = 7.25;
    const b = new Builder();
    const circle = b.add({ type: 'addReference', ref: { type: 'circle', center: [0, 0, 0], radius: R } });
    const ngon = b.add({ type: 'addReference', ref: { type: 'ngon', sourceId: circle, center: [0, 0, 0], radius: 0, sides: N, fit: 'corners', rotationDeg: 0 } });
    const rad = b.add({ type: 'addReference', ref: { type: 'radial', sourceId: circle, outerId: ngon, count: N, startDeg: 0, innerRadius: 0 } });
    const beam = b.add({ type: 'addComponent', kind: 'beam', nominal: '2x8', length: 60 });
    b.run({ type: 'placeBetween', id: beam, a: { refId: ngon, index: 0 }, b: { refId: ngon, index: 1 }, justify: 'left', lift: 0 });
    b.run({ type: 'cutToReference', ids: [beam], refId: rad, index: 0 });
    b.run({ type: 'cutToReference', ids: [beam], refId: rad, index: 1 });
    const side = 2 * R * Math.sin(Math.PI / N);
    const c = b.c(beam), e = evaluate(c.stock, c.ops);
    expect(c.stock.length).toBeCloseTo(side, 9);
    expect(e.max[0] - e.min[0]).toBeCloseTo(side, 6);
    // inside (short) face is shorter by 2 × W × tan(180°/N); trapezoid area × height
    expect(e.volume).toBeCloseTo((side + side - 2 * W * Math.tan(Math.PI / N)) / 2 * W * H, 5);
    // the whole timber lies inside the polygon
    for (const p of worldPoints(c)) expect(Math.hypot(p[0], p[1])).toBeLessThanOrEqual(R + 1e-6);
    // duplicate around the centre: neighbours meet without overlapping
    b.run({ type: 'createArray', array: { type: 'radial', sourceIds: [beam], count: N, centerRef: circle, countFromRef: ngon, sweepDeg: 360 } });
    const comps = Object.values(b.project.components); expect(comps).toHaveLength(N);
    const total = comps.reduce((s, x) => s + evaluate(x.stock, x.ops).volume, 0);
    expect(total).toBeCloseTo(N * e.volume, 4);
    expect(intersectionVolume({ stock: comps[0]!.stock, ops: comps[0]!.ops, frame: comps[0]!.placement }, { stock: comps[1]!.stock, ops: comps[1]!.ops, frame: comps[1]!.placement })).toBeLessThan(1e-6);
    expect(runChecks(b.project).filter((i) => i.kind === 'intersection')).toHaveLength(0);
  });
});

describe('consistency checks', () => {
  test('overlaps, duplicates, floating pieces, clearance and intentional overlaps', () => {
    const b = new Builder();
    const a = b.add({ type: 'addComponent', kind: 'post', nominal: '6x6', length: 48, position: [0, 0, 0] });
    const c = b.add({ type: 'addComponent', kind: 'beam', nominal: '2x8', length: 60, position: [2, 2, 40] });
    const dup = b.add({ type: 'addComponent', kind: 'post', nominal: '6x6', length: 48, position: [0, 0, 0] });
    const floating = b.add({ type: 'addComponent', kind: 'lumber', nominal: '2x4', length: 24, position: [200, 200, 50] });
    b.add({ type: 'addReference', ref: { type: 'circle', center: [400, 0, 0], radius: 50, clearance: 2 } });
    const near = b.add({ type: 'addComponent', kind: 'joist', length: 40, position: [451, -2, 0] });
    const board = b.add({ type: 'addComponent', kind: 'decking', length: 40, position: [450.5, 20, 0] });
    const issues = runChecks(b.project);
    const has = (kind: string, id: string) => issues.some((i) => i.kind === kind && i.ids.includes(id));
    expect(has('intersection', a) && has('intersection', c)).toBe(true);
    expect(has('duplicate', dup)).toBe(true);
    expect(has('unsupported', floating)).toBe(true); expect(has('unsupported', a)).toBe(false);
    expect(has('clearance', near)).toBe(true);
    expect(has('clearance', board)).toBe(false); // decking is scribed to the edge; clearance applies to structure
    b.run({ type: 'markIntentional', a, b: c, intentional: true });
    expect(runChecks(b.project).some((i) => i.kind === 'intersection' && i.ids.includes(c) && i.ids.includes(a))).toBe(false);
  });
});

describe('shared geometry cache', () => {
  test('error and no-effect flags name the cuts of the piece being asked about, not of an identical piece evaluated earlier', () => {
    const stock = { shape: 'box' as const, length: 60, width: 5.5, thickness: 1.5 };
    const mk = (id: string) => [{ type: 'crosscut' as const, id, enabled: true, end: 'end' as const, at: 90, miter: 0, bevel: 0, measuredAt: 'center' as const }];
    const a = evaluate(stock, mk('first-piece-cut'));
    const b = evaluate(stock, mk('second-piece-cut'));
    expect(a.noEffect).toEqual(['first-piece-cut']);
    expect(b.noEffect).toEqual(['second-piece-cut']);
    const whole = (id: string) => [{ type: 'crosscut' as const, id, enabled: true, end: 'end' as const, at: -5, miter: 0, bevel: 0, measuredAt: 'center' as const }];
    expect(evaluate(stock, whole('x1')).errors[0]?.opId).toBe('x1');
    expect(evaluate(stock, whole('x2')).errors[0]?.opId).toBe('x2');
  });
});
