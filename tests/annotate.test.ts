import { describe, expect, it } from 'vitest';
import { emptyProject, type Project } from '../src/core/model/types';
import { execute } from '../src/core/commands/commands';
import { geoKey, resolveDraft, shapeOf } from '../src/annotate/geometry';
import { distToLine, leaderEnd, placeLabels, type LayoutItem } from '../src/annotate/layout';
import { LESSONS as lessons } from '../src/tutorial/lessons';

function pool(): { p: Project; circle: string; edge: string; ring: string; spokes: string } {
  let p = emptyProject('t');
  const add = (ref: Record<string, unknown>) => { const r = execute(p, { type: 'addReference', ref } as never); p = r.project; return r.report.createdRefs[0]!; };
  const circle = add({ type: 'circle', center: [0, 0, 0], radius: 108 });
  const edge = add({ type: 'offset', sourceId: circle, distance: 36 });
  const ring = add({ type: 'ngon', sourceId: edge, center: [0, 0, 0], radius: 1, sides: 12, fit: 'corners', rotationDeg: 0 });
  const spokes = add({ type: 'radial', sourceId: circle, outerId: ring, count: 12, startDeg: 0 });
  return { p, circle, edge, ring, spokes };
}
const R = (pt: number[]) => Math.hypot(pt[0]!, pt[1]!);

describe('annotation geometry', () => {
  it('anchors a circle label on its circumference, not its centre', () => {
    const { p, circle, edge } = pool();
    const a = shapeOf(p, { ref: circle })!, b = shapeOf(p, { ref: edge })!;
    for (const pt of a.anchors) expect(R(pt)).toBeCloseTo(108, 6);
    for (const pt of b.anchors) expect(R(pt)).toBeCloseTo(144, 6);
    for (const pt of a.paths[0]!.pts) expect(R(pt)).toBeCloseTo(108, 6);
    expect(a.paths[0]!.closed).toBe(true);
  });
  it('puts the first anchors of concentric circles at different places round the circumference', () => {
    const { p, circle, edge } = pool();
    const a = shapeOf(p, { ref: circle }, 0)!.anchors[0]!, b = shapeOf(p, { ref: edge }, 0.31)!.anchors[0]!;
    const ang = (q: number[]) => Math.atan2(q[1]!, q[0]!);
    expect(Math.abs(ang(a) - ang(b))).toBeGreaterThan(0.5);
  });
  it('points at the actual centre', () => {
    const { p, circle, ring } = pool();
    expect(shapeOf(p, { refCenter: circle })!.dot).toEqual([0, 0, 0]);
    expect(shapeOf(p, { refCenter: ring })!.dot!.map((x) => Math.abs(x) < 1e-9)).toEqual([true, true, true]);
  });
  it('draws every radial line and marks one representative', () => {
    const { p, spokes } = pool();
    const s = shapeOf(p, { ref: spokes })!;
    expect(s.paths).toHaveLength(12);
    expect(s.paths.filter((x) => x.main)).toHaveLength(1);
    // each line runs from the pool wall to a corner of the ring
    for (const l of s.paths) { expect(R(l.pts[0]!)).toBeCloseTo(108, 4); expect(R(l.pts[1]!)).toBeCloseTo(144, 4); }
    const one = shapeOf(p, { ref: spokes, index: 3 })!;
    expect(one.paths).toHaveLength(1);
    expect(R(one.anchors[0]!)).toBeGreaterThan(108); expect(R(one.anchors[0]!)).toBeLessThan(144);
  });
  it('distinguishes the round edge from the straight-sided ring', () => {
    const { p, edge, ring } = pool();
    expect(shapeOf(p, { ref: ring })!.paths[0]!.pts).toHaveLength(12);
    expect(shapeOf(p, { ref: edge })!.paths[0]!.pts.length).toBeGreaterThan(40);
    expect(geoKey({ ref: ring })).not.toBe(geoKey({ ref: edge }));
    expect(geoKey({ ref: ring, index: 1 })).not.toBe(geoKey({ ref: ring }));
  });
  it('returns nothing for geometry that no longer exists', () => {
    const { p, spokes } = pool();
    const gone = execute(p, { type: 'deleteReference', id: spokes } as never).project;
    expect(gone.references[spokes]).toBeUndefined();
    expect(shapeOf(gone, { ref: spokes })).toBeNull();
    expect(shapeOf(gone, { ref: spokes, index: 2 })).toBeNull();
    expect(shapeOf(gone, { refCenter: spokes })).toBeNull();
    expect(shapeOf(p, { piece: 'nope' })).toBeNull();
    expect(shapeOf(p, { pieces: ['nope'] })).toBeNull();
  });
  it('follows regeneration: the offset label moves when the pool circle changes', () => {
    const { p, circle, edge } = pool();
    const bigger = execute(p, { type: 'updateReference', id: circle, patch: { radius: 120 } } as never).project;
    for (const pt of shapeOf(bigger, { ref: edge })!.anchors) expect(R(pt)).toBeCloseTo(156, 6);
  });
  it('previews a reference that has not been added, without touching the project', () => {
    const { p, circle } = pool();
    const before = Object.keys(p.references).length;
    const res = resolveDraft(p, { type: 'offset', sourceId: circle, distance: 12 });
    expect(res && res.kind === 'circle' && res.radius).toBeCloseTo(120, 6);
    expect(resolveDraft(p, { type: 'radial', sourceId: '', count: 8, startDeg: 0 })).toBeNull();
    expect(Object.keys(p.references)).toHaveLength(before);
  });
  it('outlines a piece and its ends', () => {
    let { p } = pool();
    const r = execute(p, { type: 'addComponent', kind: 'lumber', nominal: '2x6', length: 96, position: [10, 0, 0] } as never);
    p = r.project; const id = r.report.created[0]!;
    const s = shapeOf(p, { piece: id })!;
    expect(s.paths).toHaveLength(12);
    expect(shapeOf(p, { piece: id, part: 'start' })!.center[0]).toBeCloseTo(10, 6);
    expect(shapeOf(p, { piece: id, part: 'end' })!.center[0]).toBeCloseTo(106, 6);
  });
});

describe('label placement', () => {
  const bounds = { left: 0, top: 0, right: 800, bottom: 600 };
  const item = (id: string, x: number, y: number, more: Partial<LayoutItem> = {}): LayoutItem => ({ id, w: 140, h: 40, anchors: [{ x, y }], center: { x: 400, y: 300 }, priority: 5, lines: [], ...more });
  const boxOf = (p: { x: number; y: number }) => ({ left: p.x, top: p.y, right: p.x + 140, bottom: p.y + 40 });
  const hit = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  it('keeps labels apart, inside the view, and attached to their own anchor', () => {
    const items = [item('a', 400, 200), item('b', 405, 205), item('c', 410, 198), item('d', 398, 210)];
    const out = placeLabels(items, bounds, []);
    expect(out).toHaveLength(4);
    for (const p of out) { const b = boxOf(p); expect(b.left).toBeGreaterThanOrEqual(0); expect(b.top).toBeGreaterThanOrEqual(0); expect(b.right).toBeLessThanOrEqual(800); expect(b.bottom).toBeLessThanOrEqual(600); const it0 = items.find((i) => i.id === p.id)!; expect(p.ax).toBe(it0.anchors[0]!.x); }
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) expect(hit(boxOf(out[i]!), boxOf(out[j]!))).toBe(false);
  });
  it('never sits under a card and never points at something hidden by one', () => {
    const card = { left: 300, top: 100, right: 700, bottom: 500 };
    const out = placeLabels([item('seen', 200, 300), item('hidden', 500, 300)], bounds, [card]);
    expect(out.map((p) => p.id)).toEqual(['seen']);
    expect(hit(boxOf(out[0]!), { ...card })).toBe(false);
  });
  it('uses another anchor when the first is covered', () => {
    const card = { left: 300, top: 0, right: 800, bottom: 600 };
    const out = placeLabels([item('c', 500, 300, { anchors: [{ x: 500, y: 300 }, { x: 150, y: 300 }] })], bounds, [card]);
    expect(out[0]!.ax).toBe(150);
  });
  it('drops the lowest priority first when there is no room', () => {
    const tiny = { left: 0, top: 0, right: 420, bottom: 230 };
    const many = Array.from({ length: 12 }, (_, i) => item(`n${i}`, 210, 115, { priority: i }));
    const out = placeLabels(many, tiny, []);
    expect(out.length).toBeLessThan(12); expect(out.length).toBeGreaterThan(0);
    expect(out.map((p) => p.id)).toContain('n7');
    expect(out.map((p) => p.id)).not.toContain('n0');
  });
  it('places a required label before a higher-priority optional one', () => {
    const out = placeLabels([item('opt', 115, 55, { priority: 9 }), item('must', 115, 55, { priority: 1, must: true })], bounds, []);
    expect(out[0]!.id).toBe('must');
  });
  it('stays where it was when the anchor moves a little', () => {
    const first = placeLabels([item('a', 400, 300, { center: { x: 100, y: 100 } })], bounds, [])[0]!;
    const next = placeLabels([item('a', 404, 303, { center: { x: 100, y: 100 }, prev: { dx: first.dx, dy: first.dy, ai: first.ai } })], bounds, [])[0]!;
    expect(next.dx).toBeCloseTo(first.dx, 6); expect(next.dy).toBeCloseTo(first.dy, 6);
  });
  it('measures hits against lines', () => {
    expect(distToLine({ x: 5, y: 5 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBeCloseTo(5, 6);
    expect(distToLine({ x: 5, y: 12 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }], true)).toBeCloseTo(2, 6);
    expect(leaderEnd({ left: 10, top: 10, right: 50, bottom: 30 }, { x: 0, y: 20 })).toEqual({ x: 10, y: 20 });
  });
});

describe('lesson labels', () => {
  it('are declared on steps and never as fixed screen positions', () => {
    const withLabels = lessons.flatMap((l) => l.steps.filter((s) => s.labels).map((s) => `${l.id}/${s.id}`));
    expect(withLabels.length).toBeGreaterThanOrEqual(15);
    expect(withLabels).toContain('pool-walkway/radial');
    for (const l of lessons) for (const s of l.steps) if (s.frame) expect(s.labels, `${l.id}/${s.id} frames without labels`).toBeTruthy();
  });
  it('the label engine holds no lesson-specific names', async () => {
    const fs = await import('node:fs');
    for (const f of ['types', 'store', 'geometry', 'layout', 'layer', 'hooks']) {
      const src = fs.readFileSync(`src/annotate/${f}.ts`, 'utf8');
      expect(src).not.toMatch(/pool|walkway|Circle 1|lesson8|l08/i);
    }
  });
});
