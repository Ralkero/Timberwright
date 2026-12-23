/**
 * World-space shape of an annotation target: the lines to emphasise and the places a leader may attach.
 * Pure (no DOM, no camera) so it can be unit-tested and cached until the project changes.
 */
import { toWorld, v, type Vec3 } from '../core/math';
import { resolveRef, type Resolved } from '../core/geometry/reference';
import { boxCorners, localBounds } from '../core/geometry/bounds';
import type { Project, Reference } from '../core/model/types';
import type { Geo } from './types';

export interface Shape {
  /** Polylines to draw. `main` marks the representative line of a group. */
  paths: { pts: Vec3[]; closed: boolean; main?: boolean }[];
  /** Places on the geometry where a leader may end, best first. */
  anchors: Vec3[];
  /** A point marker (centres, picked points). */
  dot?: Vec3;
  /** Draw an arrow head at the end of the first path. */
  arrow?: boolean;
  /** Rough middle, used to push labels outward. */
  center: Vec3;
}

const polar = (c: Vec3, r: number, deg: number): Vec3 => [c[0] + r * Math.cos((deg * Math.PI) / 180), c[1] + r * Math.sin((deg * Math.PI) / 180), c[2]];
const mid = (a: Vec3, b: Vec3, t = 0.5): Vec3 => v.lerp(a, b, t);
/** Rotate a list so it starts at `bias` (0–1) of the way round. */
function startAt<T>(list: T[], bias: number): T[] { if (!list.length) return list; const k = Math.round((((bias % 1) + 1) % 1) * list.length) % list.length; return [...list.slice(k), ...list.slice(0, k)]; }
function centroid(pts: Vec3[]): Vec3 { const s: Vec3 = [0, 0, 0]; for (const p of pts) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } const n = Math.max(1, pts.length); return [s[0] / n, s[1] / n, s[2] / n]; }

export function shapeOfResolved(res: Resolved, bias = 0, index?: number): Shape | null {
  switch (res.kind) {
    case 'error': return null;
    case 'point': return { paths: [], anchors: [res.at], dot: res.at, center: res.at };
    case 'plane': return { paths: [], anchors: [res.point], dot: res.point, center: res.point };
    case 'circle': {
      const a0 = res.startDeg ?? 0, a1 = res.endDeg ?? 360, full = res.startDeg === undefined || res.endDeg === undefined;
      const n = 72, pts: Vec3[] = [];
      for (let i = 0; i <= (full ? n - 1 : n); i++) pts.push(polar(res.center, res.radius, a0 + ((a1 - a0) * i) / n));
      // leaders attach on the circumference; 16 evenly spread places, starting where `bias` says
      const places = Array.from({ length: 16 }, (_, i) => polar(res.center, res.radius, a0 + ((a1 - a0) * (i + 0.5)) / 16));
      const order = startAt(places, bias + 0.09);
      // try opposite sides before neighbours, so a crowded side is escaped quickly
      const spread = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15].map((i) => order[i]!);
      return { paths: [{ pts, closed: full }], anchors: spread, center: res.center };
    }
    case 'polygon': {
      const P = res.points; if (P.length < 2) return P[0] ? { paths: [], anchors: [P[0]], dot: P[0], center: P[0] } : null;
      if (index !== undefined) { const a = P[index % P.length]!, b = P[(index + 1) % P.length]!; return { paths: [{ pts: [a, b], closed: false, main: true }], anchors: [mid(a, b), mid(a, b, 0.3), mid(a, b, 0.7)], center: res.center }; }
      const mids = P.map((p, i) => mid(p, P[(i + 1) % P.length]!));
      return { paths: [{ pts: P, closed: true }], anchors: startAt(mids, bias + 0.09), center: res.center };
    }
    case 'segments': {
      const S = res.segments; if (!S.length) return null;
      const all = S.flat();
      if (index !== undefined) { const s = S[Math.min(S.length - 1, Math.max(0, index))]!; return { paths: [{ pts: [s[0], s[1]], closed: false, main: true }], anchors: [mid(s[0], s[1]), mid(s[0], s[1], 0.3), mid(s[0], s[1], 0.7)], center: centroid(all) }; }
      // a group: every line is drawn, one representative carries the leader
      const order = startAt(S.map((_, i) => i), bias);
      return { paths: S.map((s, i) => ({ pts: [s[0], s[1]], closed: false, main: i === order[0] })), anchors: order.slice(0, 6).map((i) => mid(S[i]![0], S[i]![1], 0.55)), center: S.length > 1 ? centroid(all) : mid(S[0]![0], S[0]![1]) };
    }
  }
}

/** Centre of a reference, if it has one. */
export function centerOfResolved(res: Resolved): Vec3 | null {
  if (res.kind === 'circle') return res.center;
  if (res.kind === 'polygon') return res.center;
  if (res.kind === 'point') return res.at;
  return null;
}

/** Resolve a reference that is not in the project yet (a tool's preview). Null if it cannot be built. */
export function resolveDraft(project: Pick<Project, 'references'>, draft: Record<string, unknown>): Resolved | null {
  try {
    const id = '__draft__';
    const res = resolveRef({ references: { ...project.references, [id]: { ...(draft as unknown as Reference), id, name: 'New' } } }, id);
    return res.kind === 'error' ? null : res;
  } catch { return null; }
}

const BOX_EDGES: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
export function boxPaths(corners: Vec3[]): Shape['paths'] { return BOX_EDGES.map(([a, b]) => ({ pts: [corners[a]!, corners[b]!], closed: false })); }

export function shapeOf(project: Project, geo: Geo, bias = 0): Shape | null {
  if ('ref' in geo) { if (!project.references[geo.ref]) return null; return shapeOfResolved(resolveRef(project, geo.ref), bias, geo.index); }
  if ('refCenter' in geo) { if (!project.references[geo.refCenter]) return null; const c = centerOfResolved(resolveRef(project, geo.refCenter)); return c ? { paths: [], anchors: [c], dot: c, center: c } : null; }
  if ('draft' in geo) { const res = resolveDraft(project, geo.draft); return res ? shapeOfResolved(res, bias) : null; }
  if ('piece' in geo) {
    const c = project.components[geo.piece]; if (!c) return null;
    const b = localBounds(c);
    if (geo.part) {
      const x = geo.part === 'start' ? b.min[0] : b.max[0];
      const f = ([[b.min[1], b.min[2]], [b.max[1], b.min[2]], [b.max[1], b.max[2]], [b.min[1], b.max[2]]] as const).map(([y, z]) => toWorld(c.placement, [x, y, z]));
      const m = toWorld(c.placement, [x, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]);
      return { paths: [{ pts: f, closed: true }], anchors: [m, ...f], center: m };
    }
    const corners = boxCorners(b).map((p) => toWorld(c.placement, p));
    const cen = centroid(corners);
    // leaders prefer the top of the piece, then its corners
    const top = [...corners].sort((p, q) => q[2] - p[2]).slice(0, 4);
    return { paths: boxPaths(corners), anchors: [centroid(top), cen, ...top], center: cen };
  }
  if ('pieces' in geo) {
    const list = geo.pieces.map((id) => project.components[id]).filter((c): c is NonNullable<typeof c> => !!c);
    if (!list.length) return null;
    const boxes = list.map((c) => boxCorners(localBounds(c)).map((p) => toWorld(c.placement, p)));
    const cens = boxes.map(centroid), cen = centroid(cens);
    const order = cens.map((c, i) => ({ i, d: v.dist(c, cen) })).sort((a, b) => a.d - b.d).map((x) => x.i);
    // outline each piece while that stays cheap; otherwise only the ones nearest the middle
    const drawn = boxes.length <= 40 ? boxes : order.slice(0, 40).map((i) => boxes[i]!);
    return { paths: drawn.flatMap(boxPaths), anchors: order.slice(0, 5).map((i) => { const top = [...boxes[i]!].sort((p, q) => q[2] - p[2]).slice(0, 4); return centroid(top); }), center: cen };
  }
  if ('point' in geo) return { paths: [], anchors: [geo.point], dot: geo.point, center: geo.point };
  if ('segment' in geo) { const [a, b] = geo.segment; return { paths: [{ pts: [a, b], closed: false }], anchors: [mid(a, b), mid(a, b, 0.3), mid(a, b, 0.7)], center: mid(a, b), ...(geo.arrow ? { arrow: true } : {}) }; }
  if (geo.path.length < 2) return null;
  const P = geo.path;
  return { paths: [{ pts: P, closed: !!geo.closed }], anchors: startAt(P.slice(0, geo.closed ? P.length : P.length - 1).map((p, i) => mid(p, P[(i + 1) % P.length]!)), bias), center: centroid(P) };
}

/** A key that says two annotations point at the same thing (so they can share one label). */
export function geoKey(geo: Geo): string {
  if ('ref' in geo) return `r:${geo.ref}${geo.index !== undefined ? `#${geo.index}` : ''}`;
  if ('refCenter' in geo) return `c:${geo.refCenter}`;
  if ('piece' in geo) return `p:${geo.piece}${geo.part ? `.${geo.part}` : ''}`;
  if ('pieces' in geo) return `g:${geo.pieces.join(',')}`;
  if ('point' in geo) return `pt:${geo.point.map((x) => x.toFixed(3)).join(',')}`;
  if ('segment' in geo) return `s:${geo.segment.flat().map((x) => x.toFixed(3)).join(',')}`;
  if ('draft' in geo) return `d:${JSON.stringify(geo.draft)}`;
  return `path:${geo.path.length}:${geo.path[0]?.join(',')}`;
}
