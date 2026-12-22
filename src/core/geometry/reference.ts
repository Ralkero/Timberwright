/**
 * Resolution of reference (layout) geometry into concrete world-space shapes, with dependency
 * tracking and cycle detection. Circles stay analytic (centre + radius); nothing here is tessellated.
 */
import { DEG, v, type Vec3 } from '../math';
import type { PointRef, Project, Reference } from '../model/types';

export type Resolved =
  | { kind: 'point'; at: Vec3 }
  | { kind: 'segments'; segments: [Vec3, Vec3][]; centerline?: boolean }
  | { kind: 'circle'; center: Vec3; radius: number; startDeg?: number; endDeg?: number }
  | { kind: 'polygon'; points: Vec3[]; center: Vec3; /** for regular polygons */ regular?: { radius: number; sides: number; apothem: number } }
  | { kind: 'plane'; point: Vec3; normal: Vec3 }
  | { kind: 'error'; message: string };

export class ReferenceError_ extends Error {}

export function refDependencies(r: Reference): string[] {
  const out: string[] = [];
  if ('sourceId' in r && r.sourceId) out.push(r.sourceId);
  if (r.type === 'radial' && r.outerId) out.push(r.outerId);
  return out;
}

/** Returns the ids forming a dependency cycle, or null. */
export function findReferenceCycle(refs: Record<string, Reference>): string[] | null {
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  const visit = (id: string): string[] | null => {
    const s = state.get(id);
    if (s === 2) return null;
    if (s === 1) return stack.slice(stack.indexOf(id));
    const r = refs[id];
    if (!r) return null;
    state.set(id, 1); stack.push(id);
    for (const d of refDependencies(r)) { const c = visit(d); if (c) return c; }
    stack.pop(); state.set(id, 2);
    return null;
  };
  for (const id of Object.keys(refs)) { const c = visit(id); if (c) return c; }
  return null;
}

const polar = (c: Vec3, r: number, deg: number): Vec3 => [c[0] + r * Math.cos(deg * DEG), c[1] + r * Math.sin(deg * DEG), c[2]];

export function resolveRef(project: Pick<Project, 'references'>, id: string, seen: Set<string> = new Set()): Resolved {
  const r = project.references[id];
  if (!r) return { kind: 'error', message: `Reference "${id}" no longer exists` };
  if (seen.has(id)) return { kind: 'error', message: 'References depend on each other in a loop' };
  seen = new Set(seen).add(id);
  switch (r.type) {
    case 'point': return { kind: 'point', at: r.at };
    case 'line': return { kind: 'segments', segments: [[r.a, r.b]], centerline: r.centerline };
    case 'rect': {
      const c = Math.cos(r.rotationDeg * DEG), s = Math.sin(r.rotationDeg * DEG);
      const p = (x: number, y: number): Vec3 => [r.origin[0] + x * c - y * s, r.origin[1] + x * s + y * c, r.origin[2]];
      const pts = [p(0, 0), p(r.width, 0), p(r.width, r.depth), p(0, r.depth)];
      return { kind: 'polygon', points: pts, center: p(r.width / 2, r.depth / 2) };
    }
    case 'circle': return { kind: 'circle', center: r.center, radius: r.radius };
    case 'arc': return { kind: 'circle', center: r.center, radius: r.radius, startDeg: r.startDeg, endDeg: r.endDeg };
    case 'polygon': {
      const n = r.points.length || 1;
      const c = r.points.reduce<Vec3>((a, p) => v.add(a, p), [0, 0, 0]);
      return { kind: 'polygon', points: r.points, center: v.scale(c, 1 / n) };
    }
    case 'ngon': {
      let center = r.center, base = r.radius;
      if (r.sourceId) {
        const src = resolveRef(project, r.sourceId, seen);
        if (src.kind === 'error') return src;
        if (src.kind !== 'circle') return { kind: 'error', message: 'A segmented perimeter must follow a circle or a circular offset' };
        center = src.center; base = src.radius;
      }
      if (r.sides < 3) return { kind: 'error', message: 'A perimeter needs at least 3 sections' };
      // 'corners': corners lie on the circle. 'flats': the flat sides touch the circle (polygon is outside it).
      const radius = r.fit === 'corners' ? base : base / Math.cos(Math.PI / r.sides);
      const apothem = radius * Math.cos(Math.PI / r.sides);
      const pts: Vec3[] = [];
      for (let i = 0; i < r.sides; i++) pts.push(polar(center, radius, r.rotationDeg + (360 * i) / r.sides));
      return { kind: 'polygon', points: pts, center, regular: { radius, sides: r.sides, apothem } };
    }
    case 'offset': {
      const src = resolveRef(project, r.sourceId, seen);
      if (src.kind === 'error') return src;
      if (src.kind === 'circle') {
        const radius = src.radius + r.distance;
        if (radius <= 0) return { kind: 'error', message: 'Offset is larger than the circle it is offset from' };
        return { ...src, radius };
      }
      if (src.kind === 'polygon') return offsetPolygon(src.points, src.center, r.distance);
      return { kind: 'error', message: 'Only closed shapes (circle, rectangle, polygon) can be offset' };
    }
    case 'radial': {
      const src = resolveRef(project, r.sourceId, seen);
      if (src.kind === 'error') return src;
      if (src.kind !== 'circle' && src.kind !== 'polygon') return { kind: 'error', message: 'Radial lines need a circle or polygon to centre on' };
      if (r.count < 1) return { kind: 'error', message: 'Need at least one radial line' };
      const center = src.center;
      const inner = r.innerRadius ?? (src.kind === 'circle' ? src.radius : 0);
      let outer: Resolved | undefined;
      if (r.outerId) { outer = resolveRef(project, r.outerId, seen); if (outer.kind === 'error') return outer; }
      const segments: [Vec3, Vec3][] = [];
      for (let i = 0; i < r.count; i++) {
        const deg = r.startDeg + (360 * i) / r.count;
        const dir: Vec3 = [Math.cos(deg * DEG), Math.sin(deg * DEG), 0];
        let outR = r.outerRadius ?? inner + 36;
        if (outer?.kind === 'circle') outR = outer.radius;
        else if (outer?.kind === 'polygon') outR = rayPolygonDistance(center, dir, outer.points) ?? outR;
        segments.push([v.add(center, v.scale(dir, inner)), v.add(center, v.scale(dir, outR))]);
      }
      return { kind: 'segments', segments };
    }
    case 'plane': return { kind: 'plane', point: r.point, normal: v.norm(r.normal) };
    case 'elevation': return { kind: 'plane', point: [0, 0, r.z], normal: [0, 0, 1] };
  }
}

/** Distance from origin along dir (in plan) to where the ray leaves a polygon. */
export function rayPolygonDistance(o: Vec3, dir: Vec3, pts: Vec3[]): number | undefined {
  let best: number | undefined;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dir[0] * ey - dir[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((a[0] - o[0]) * ey - (a[1] - o[1]) * ex) / den;
    const s = ((a[0] - o[0]) * dir[1] - (a[1] - o[1]) * dir[0]) / den;
    if (t > 1e-9 && s >= -1e-9 && s <= 1 + 1e-9 && (best === undefined || t < best)) best = t;
  }
  return best;
}

/** Offset a convex polygon's sides by `d` (outward positive) and re-intersect neighbours. */
function offsetPolygon(pts: Vec3[], center: Vec3, d: number): Resolved {
  const n = pts.length;
  if (n < 3) return { kind: 'error', message: 'Polygon needs at least 3 corners' };
  const lines: { p: Vec3; dir: Vec3 }[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i]!, b = pts[(i + 1) % n]!;
    const dir = v.norm(v.sub(b, a));
    let nrm: Vec3 = [dir[1], -dir[0], 0];
    if (v.dot(nrm, v.sub(a, center)) < 0) nrm = v.neg(nrm);
    lines.push({ p: v.add(a, v.scale(nrm, d)), dir });
  }
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i + n - 1) % n]!, l2 = lines[i]!;
    const den = l1.dir[0] * l2.dir[1] - l1.dir[1] * l2.dir[0];
    if (Math.abs(den) < 1e-12) { out.push(l2.p); continue; }
    const t = ((l2.p[0] - l1.p[0]) * l2.dir[1] - (l2.p[1] - l1.p[1]) * l2.dir[0]) / den;
    out.push([l1.p[0] + l1.dir[0] * t, l1.p[1] + l1.dir[1] * t, pts[i]![2]]);
  }
  return { kind: 'polygon', points: out, center };
}

/** Key points of a reference in a stable order (used by "between two reference points" and snapping). */
export function keyPoints(res: Resolved): Vec3[] {
  switch (res.kind) {
    case 'point': return [res.at];
    case 'segments': return res.segments.flatMap(([a, b]) => [a, b]);
    case 'polygon': return res.points;
    case 'circle': {
      if (res.startDeg !== undefined && res.endDeg !== undefined) return [res.center, polar(res.center, res.radius, res.startDeg), polar(res.center, res.radius, res.endDeg)];
      return [res.center, polar(res.center, res.radius, 0), polar(res.center, res.radius, 90), polar(res.center, res.radius, 180), polar(res.center, res.radius, 270)];
    }
    case 'plane': return [res.point];
    case 'error': return [];
  }
}
export function resolvePointRef(project: Pick<Project, 'references'>, p: PointRef): Vec3 | undefined {
  return keyPoints(resolveRef(project, p.refId))[p.index];
}

/** Straight edges of a resolved reference (for snapping and drawing). Circles are returned separately. */
export function refSegments(res: Resolved): [Vec3, Vec3][] {
  if (res.kind === 'segments') return res.segments;
  if (res.kind === 'polygon') return res.points.map((p, i) => [p, res.points[(i + 1) % res.points.length]!] as [Vec3, Vec3]);
  return [];
}

export interface PolygonMetrics { sideLengths: number[]; interiorAnglesDeg: number[]; perimeter: number; closed: boolean }
export function polygonMetrics(points: Vec3[]): PolygonMetrics {
  const n = points.length;
  const sideLengths = points.map((p, i) => v.dist(p, points[(i + 1) % n]!));
  const interiorAnglesDeg = points.map((p, i) => {
    const a = v.norm(v.sub(points[(i + n - 1) % n]!, p)), b = v.norm(v.sub(points[(i + 1) % n]!, p));
    return Math.acos(Math.max(-1, Math.min(1, v.dot(a, b)))) / DEG;
  });
  // closure: sum of edge vectors must return to the start
  const sum = points.reduce<Vec3>((acc, p, i) => v.add(acc, v.sub(points[(i + 1) % n]!, p)), [0, 0, 0]);
  return { sideLengths, interiorAnglesDeg, perimeter: sideLengths.reduce((a, b) => a + b, 0), closed: v.len(sum) < 1e-9 };
}
