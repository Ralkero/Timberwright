/** Picking (ray vs. pieces) and snap-point search. Pure maths on the construction model — no renderer types. */
import { dirToLocal, toLocal, toWorld, v, type Vec3 } from '../core/math';
import type { Component, PointRef, Project } from '../core/model/types';
import { localBounds, type Aabb } from '../core/geometry/bounds';
import { evaluate } from '../core/geometry/solid';
import { keyPoints, refSegments, resolveRef, type Resolved } from '../core/geometry/reference';

export interface Ray { origin: Vec3; dir: Vec3 }
export interface PickEntry { comp: Component; bounds: Aabb }
export interface Hit { id: string; t: number; point: Vec3; comp: Component }

function rayBox(o: Vec3, d: Vec3, b: Aabb): number | null {
  let tmin = -Infinity, tmax = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]!) < 1e-12) { if (o[i]! < b.min[i]! || o[i]! > b.max[i]!) return null; continue; }
    let t1 = (b.min[i]! - o[i]!) / d[i]!, t2 = (b.max[i]! - o[i]!) / d[i]!;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : 0;
}
function rayMesh(o: Vec3, d: Vec3, pos: Float32Array, idx: Uint32Array): number | null {
  let best: number | null = null;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]! * 3, b = idx[i + 1]! * 3, c = idx[i + 2]! * 3;
    const e1: Vec3 = [pos[b]! - pos[a]!, pos[b + 1]! - pos[a + 1]!, pos[b + 2]! - pos[a + 2]!];
    const e2: Vec3 = [pos[c]! - pos[a]!, pos[c + 1]! - pos[a + 1]!, pos[c + 2]! - pos[a + 2]!];
    const p = v.cross(d, e2), det = v.dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s: Vec3 = [o[0] - pos[a]!, o[1] - pos[a + 1]!, o[2] - pos[a + 2]!];
    const u = v.dot(s, p) / det; if (u < 0 || u > 1) continue;
    const q = v.cross(s, e1), w = v.dot(d, q) / det; if (w < 0 || u + w > 1) continue;
    const t = v.dot(e2, q) / det;
    if (t > 1e-9 && (best === null || t < best)) best = t;
  }
  return best;
}

/** Nearest piece hit by the ray. Machined pieces are tested against their true finished shape. */
export function pickComponent(ray: Ray, entries: PickEntry[], exclude?: Set<string>): Hit | null {
  let best: Hit | null = null;
  for (const e of entries) {
    if (exclude?.has(e.comp.id)) continue;
    const o = toLocal(e.comp.placement, ray.origin), d = dirToLocal(e.comp.placement, ray.dir);
    let t = rayBox(o, d, e.bounds);
    if (t === null || (best && t > best.t)) continue;
    const mesh = evaluate(e.comp.stock, e.comp.ops).mesh;
    if (mesh) { t = rayMesh(o, d, mesh.positions, mesh.indices); if (t === null) continue; }
    if (!best || t < best.t) best = { id: e.comp.id, t, point: v.add(ray.origin, v.scale(ray.dir, t)), comp: e.comp };
  }
  return best;
}

export interface SnapCandidate { point: Vec3; kind: 'corner' | 'endpoint' | 'midpoint' | 'center' | 'centerline' | 'intersection' | 'edge' | 'perpendicular' | 'face' | 'reference' | 'grid' | 'free'; label: string; componentId?: string; refPoint?: PointRef; refId?: string; refIndex?: number; priority: number }

const mid = (a: Vec3, b: Vec3): Vec3 => v.scale(v.add(a, b), 0.5);

/** Snap points on one piece: corners, edge midpoints, face centres, centre and centreline ends. */
export function componentSnaps(c: Component): SnapCandidate[] {
  const b = localBounds(c);
  const out: SnapCandidate[] = [];
  const W = (p: Vec3) => toWorld(c.placement, p);
  const xs = [b.min[0], b.max[0]], ys = [b.min[1], b.max[1]], zs = [b.min[2], b.max[2]];
  const mesh = evaluate(c.stock, c.ops).mesh;
  if (mesh && c.stock.shape === 'box') {
    // true corners of the cut piece (cap the count for very faceted curved cuts)
    const step = Math.max(1, Math.ceil(mesh.positions.length / 3 / 300));
    for (let i = 0; i < mesh.positions.length; i += 3 * step) out.push({ point: W([mesh.positions[i]!, mesh.positions[i + 1]!, mesh.positions[i + 2]!]), kind: 'corner', label: 'Corner', componentId: c.id, priority: 1 });
  } else if (c.stock.shape === 'box') {
    for (const x of xs) for (const y of ys) for (const z of zs) out.push({ point: W([x, y, z]), kind: 'corner', label: 'Corner', componentId: c.id, priority: 1 });
  }
  if (c.stock.shape === 'box') {
    const mx = (xs[0]! + xs[1]!) / 2, my = (ys[0]! + ys[1]!) / 2, mz = (zs[0]! + zs[1]!) / 2;
    for (const y of ys) for (const z of zs) out.push({ point: W([mx, y, z]), kind: 'midpoint', label: 'Midpoint of edge', componentId: c.id, priority: 2 });
    for (const x of xs) for (const z of zs) out.push({ point: W([x, my, z]), kind: 'midpoint', label: 'Midpoint of edge', componentId: c.id, priority: 2 });
    for (const x of xs) for (const y of ys) out.push({ point: W([x, y, mz]), kind: 'midpoint', label: 'Midpoint of edge', componentId: c.id, priority: 2 });
    for (const x of xs) out.push({ point: W([x, my, mz]), kind: 'centerline', label: 'End of centerline', componentId: c.id, priority: 2 });
    for (const y of ys) out.push({ point: W([mx, y, mz]), kind: 'center', label: 'Centre of face', componentId: c.id, priority: 3 });
    for (const z of zs) out.push({ point: W([mx, my, z]), kind: 'center', label: 'Centre of face', componentId: c.id, priority: 3 });
  } else {
    const r = c.stock.width / 2;
    for (const x of xs) out.push({ point: W([x, r, r]), kind: 'center', label: 'Centre of round end', componentId: c.id, priority: 1 });
  }
  return out;
}

export interface RefSnapData { id: string; res: Resolved; points: Vec3[]; segments: [Vec3, Vec3][] }
export function buildRefSnapData(p: Project): RefSnapData[] {
  const out: RefSnapData[] = [];
  for (const r of Object.values(p.references)) {
    if (r.hidden) continue;
    const res = resolveRef(p, r.id);
    if (res.kind === 'error') continue;
    out.push({ id: r.id, res, points: keyPoints(res), segments: refSegments(res) });
  }
  return out;
}

function closestOnSegmentToRay(ray: Ray, a: Vec3, b: Vec3): Vec3 {
  const u = v.sub(b, a), w = v.sub(a, ray.origin);
  const A = v.dot(u, u), B = v.dot(u, ray.dir), C = 1, D = v.dot(u, w), E = v.dot(ray.dir, w);
  const den = A * C - B * B;
  const s = den < 1e-12 ? 0 : Math.max(0, Math.min(1, (B * E - C * D) / den));
  return v.add(a, v.scale(u, s));
}
function segSegXY(a: [Vec3, Vec3], b: [Vec3, Vec3]): Vec3 | null {
  const d1 = v.sub(a[1], a[0]), d2 = v.sub(b[1], b[0]);
  const den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((b[0][0] - a[0][0]) * d2[1] - (b[0][1] - a[0][1]) * d2[0]) / den;
  const s = ((b[0][0] - a[0][0]) * d1[1] - (b[0][1] - a[0][1]) * d1[0]) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || s < -1e-9 || s > 1 + 1e-9) return null;
  if (Math.abs(a[0][2] + d1[2] * t - (b[0][2] + d2[2] * s)) > 1e-6) return null;
  return v.add(a[0], v.scale(d1, t));
}

/** Snap candidates on layout geometry near the ray. `from` enables perpendicular snapping from the previous point. */
export function referenceSnaps(refs: RefSnapData[], ray: Ray, from?: Vec3): SnapCandidate[] {
  const out: SnapCandidate[] = [];
  const allSegs: { seg: [Vec3, Vec3]; id: string }[] = [];
  for (const r of refs) {
    r.points.forEach((pt, index) => out.push({
      point: pt, kind: r.res.kind === 'circle' && index === 0 ? 'center' : 'endpoint',
      label: r.res.kind === 'circle' && index === 0 ? 'Centre of circle' : r.res.kind === 'point' ? 'Layout point' : 'End / corner of layout line', refPoint: { refId: r.id, index }, refId: r.id, priority: 0,
    }));
    r.segments.forEach((seg, index) => {
      allSegs.push({ seg, id: r.id });
      out.push({ point: mid(seg[0], seg[1]), kind: 'midpoint', label: 'Midpoint of layout line', refId: r.id, refIndex: index, priority: 2 });
      out.push({ point: closestOnSegmentToRay(ray, seg[0], seg[1]), kind: 'edge', label: r.res.kind === 'segments' && r.res.centerline ? 'On centerline' : 'On layout line', refId: r.id, refIndex: index, priority: 5 });
      if (from) {
        const u = v.sub(seg[1], seg[0]), t = v.dot(v.sub(from, seg[0]), u) / (v.dot(u, u) || 1);
        if (t >= 0 && t <= 1) out.push({ point: v.add(seg[0], v.scale(u, t)), kind: 'perpendicular', label: 'Square (perpendicular) to layout line', refId: r.id, refIndex: index, priority: 3 });
      }
    });
    if (r.res.kind === 'circle' && Math.abs(ray.dir[2]) > 1e-9) {
      const t = (r.res.center[2] - ray.origin[2]) / ray.dir[2];
      const p = v.add(ray.origin, v.scale(ray.dir, t));
      const d = v.sub(p, r.res.center), l = Math.hypot(d[0], d[1]);
      if (l > 1e-9) out.push({ point: [r.res.center[0] + (d[0] / l) * r.res.radius, r.res.center[1] + (d[1] / l) * r.res.radius, r.res.center[2]], kind: 'edge', label: 'On circle', refId: r.id, priority: 5 });
    }
  }
  if (allSegs.length <= 400) {
    for (let i = 0; i < allSegs.length; i++) for (let j = i + 1; j < allSegs.length; j++) {
      if (allSegs[i]!.id === allSegs[j]!.id) continue;
      const x = segSegXY(allSegs[i]!.seg, allSegs[j]!.seg);
      if (x) out.push({ point: x, kind: 'intersection', label: 'Intersection of layout lines', priority: 1 });
    }
  }
  return out;
}
