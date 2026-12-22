/**
 * Solid evaluation: original stock + ordered machining operations → finished solid.
 * Uses the Manifold kernel (WASM, Apache-2.0) for robust boolean operations. The construction model
 * stays analytic (see machining.ts); the triangle mesh produced here is a derived representation.
 */
import type { Manifold as ManifoldT, ManifoldToplevel } from 'manifold-3d';
import { frameToMat4, qBetween, v, type Frame, type Vec3 } from '../math';
import type { MachiningOp, Stock } from '../model/types';
import { TOL, circleSegments, crosscutPlane, holeCylinder, notchBox, ripPlane, type CutCylinder } from './machining';

let wasm: ManifoldToplevel | null = null;
let initPromise: Promise<void> | null = null;

/** Load the kernel once. In the browser pass the URL of manifold.wasm; in Node it is found automatically. */
export function initKernel(wasmUrl?: string): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const { default: Module } = await import('manifold-3d');
      const m = await Module(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
      m.setup();
      wasm = m;
    })();
  }
  return initPromise;
}
export const kernelReady = () => wasm !== null;

export interface MeshData { positions: Float32Array; indices: Uint32Array }
export interface SolidResult {
  /** null when the piece is still its untouched stock shape (rendered from a shared primitive). */
  mesh: MeshData | null;
  /** Finished extents in the piece's own frame. */
  min: Vec3; max: Vec3;
  volume: number;
  /** Number of separate pieces the operations left (1 normally). */
  pieces: number;
  /** Ids of the enabled cuts this result was computed for (the ids in `errors` / `noEffect` refer to these). */
  activeIds?: string[];
  /** Problems found while applying operations, keyed by operation id. */
  errors: { opId?: string; message: string }[];
  /** Operations that removed no material at all. */
  noEffect: string[];
}

class Scope {
  private items: ManifoldT[] = [];
  add<T extends ManifoldT>(m: T): T { this.items.push(m); return m; }
  free() { for (const m of this.items) m.delete(); this.items = []; }
}

function stockVolume(s: Stock): number {
  if (s.shape === 'box') return s.length * s.width * s.thickness;
  const r = s.width / 2;
  const ri = s.shape === 'tube' ? Math.max(0, r - (s.wall ?? 0)) : 0;
  return Math.PI * (r * r - ri * ri) * s.length;
}

function stockSolid(k: ManifoldToplevel, sc: Scope, s: Stock): ManifoldT {
  if (s.shape === 'box') return sc.add(k.Manifold.cube([s.length, s.width, s.thickness]));
  const r = s.width / 2;
  const seg = circleSegments(r);
  let m = sc.add(k.Manifold.cylinder(s.length, r, r, seg));
  if (s.shape === 'tube' && s.wall && s.wall < r) {
    const inner = sc.add(sc.add(k.Manifold.cylinder(s.length + 2, r - s.wall, r - s.wall, seg)).translate([0, 0, -1]));
    m = sc.add(m.subtract(inner));
  }
  // kernel cylinder runs along Z; ours runs along local X with the section centred in the stock box
  return sc.add(sc.add(m.rotate([0, 90, 0])).translate([0, r, r]));
}

function cylinderSolid(k: ManifoldToplevel, sc: Scope, c: CutCylinder, reach: number): ManifoldT {
  const from = c.from ?? -reach, to = c.to ?? reach;
  const cyl = sc.add(k.Manifold.cylinder(to - from, c.radius, c.radius, circleSegments(c.radius)));
  const frame: Frame = { position: v.add(c.center, v.scale(v.norm(c.axis), from)), rotation: qBetween([0, 0, 1], v.norm(c.axis)) };
  return sc.add(cyl.transform(frameToMat4(frame) as never));
}

function applyOp(k: ManifoldToplevel, sc: Scope, cur: ManifoldT, stock: Stock, op: MachiningOp): ManifoldT {
  const reach = 4 * (stock.length + stock.width + stock.thickness) + 100;
  switch (op.type) {
    case 'crosscut': { const p = crosscutPlane(stock, op); return sc.add(cur.trimByPlane(v.neg(p.normal), -p.offset)); }
    case 'rip': {
      const full = op.axis === 'width' ? stock.width : stock.thickness;
      if (op.keep <= 0) throw new Error('The kept size must be greater than zero');
      if (op.keep >= full && op.bevel === 0) throw new Error('The kept size is not smaller than the stock');
      const p = ripPlane(stock, op); return sc.add(cur.trimByPlane(v.neg(p.normal), -p.offset));
    }
    case 'plane': {
      const n = v.norm(op.normal);
      if (v.len(n) === 0) throw new Error('Cutting plane has no direction');
      return sc.add(cur.trimByPlane(v.neg(n), -v.dot(n, op.point)));
    }
    case 'notch': {
      if (op.length <= 0 || op.depth <= 0) throw new Error('Notch length and depth must be greater than zero');
      const b = notchBox(stock, op);
      const box = sc.add(sc.add(k.Manifold.cube(v.sub(b.max, b.min))).translate(b.min));
      return sc.add(cur.subtract(box));
    }
    case 'hole': {
      if (op.diameter <= 0) throw new Error('Hole diameter must be greater than zero');
      return sc.add(cur.subtract(cylinderSolid(k, sc, holeCylinder(stock, op), reach)));
    }
    case 'boundary': {
      let cutter: ManifoldT;
      if (op.shape.kind === 'circle') {
        if (op.shape.radius <= 0) throw new Error('Boundary radius must be greater than zero');
        const d = v.len(v.sub(op.shape.center, [0, 0, 0]));
        cutter = cylinderSolid(k, sc, { center: op.shape.center, axis: op.shape.axis, radius: op.shape.radius }, reach + d);
      } else {
        const { origin, u, v: vv, points } = op.shape;
        if (points.length < 3) throw new Error('Boundary needs at least 3 corners');
        const w = v.cross(u, vv);
        // counter-clockwise order is required by the kernel
        let area = 0;
        for (let i = 0; i < points.length; i++) { const a = points[i]!, b = points[(i + 1) % points.length]!; area += a[0] * b[1] - b[0] * a[1]; }
        const pts = area < 0 ? [...points].reverse() : points;
        const d = v.len(origin);
        const prism = sc.add(k.Manifold.extrude([pts], 2 * (reach + d), 0, 0, 1, true));
        const m = [u[0], u[1], u[2], 0, vv[0], vv[1], vv[2], 0, w[0], w[1], w[2], 0, origin[0], origin[1], origin[2], 1];
        cutter = sc.add(prism.transform(m as never));
      }
      return sc.add(op.keep === 'outside' ? cur.subtract(cutter) : cur.intersect(cutter));
    }
    case 'keepPiece': {
      const parts = cur.decompose();
      parts.forEach((p) => sc.add(p));
      if (parts.length <= 1) return cur;
      let best = parts[0]!, bestD = Infinity;
      for (const p of parts) {
        const bb = p.boundingBox();
        const cx: Vec3 = [Math.max(bb.min[0], Math.min(op.near[0], bb.max[0])), Math.max(bb.min[1], Math.min(op.near[1], bb.max[1])), Math.max(bb.min[2], Math.min(op.near[2], bb.max[2]))];
        const d = v.dist(cx, op.near);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    }
  }
}

const cache = new Map<string, SolidResult>();
const CACHE_LIMIT = 20000;
export const solidCacheSize = () => cache.size;
export const clearSolidCache = () => cache.clear();
export let lastEvalMs = 0;
export let totalEvals = 0;

export function geometryKey(stock: Stock, ops: MachiningOp[]): string {
  const active = ops.filter((o) => o.enabled);
  const s = `${stock.shape}|${stock.length}|${stock.width}|${stock.thickness}|${stock.wall ?? ''}`;
  if (active.length === 0) return s;
  // ids and notes are irrelevant to shape; references are already resolved into numbers
  return s + JSON.stringify(active.map(({ id: _i, note: _n, enabled: _e, ...rest }) => rest), (_k, val) => (typeof val === 'number' ? Math.round(val * 1e7) / 1e7 : val));
}

function build(stock: Stock, ops: MachiningOp[], wantMesh: boolean): { result: SolidResult; solid: null } {
  const k = wasm;
  if (!k) throw new Error('Geometry kernel is not loaded yet');
  const sc = new Scope();
  const errors: SolidResult['errors'] = [];
  const noEffect: string[] = [];
  try {
    if (!(stock.length > 0 && stock.width > 0 && stock.thickness > 0)) {
      return { result: { mesh: null, min: [0, 0, 0], max: [0, 0, 0], volume: 0, pieces: 0, errors: [{ message: 'Stock dimensions must all be greater than zero' }], noEffect }, solid: null };
    }
    let cur = stockSolid(k, sc, stock);
    let vol = cur.volume();
    for (const op of ops) {
      if (!op.enabled) continue;
      try {
        const next = applyOp(k, sc, cur, stock, op);
        const nv = next.volume();
        if (next.isEmpty() || nv < TOL.minVolume) { errors.push({ opId: op.id, message: 'This cut would remove the entire piece. It has been skipped.' }); continue; }
        if (op.type !== 'keepPiece' && Math.abs(nv - vol) < 1e-7) noEffect.push(op.id);
        cur = next; vol = nv;
      } catch (e) {
        errors.push({ opId: op.id, message: e instanceof Error ? e.message : String(e) });
      }
    }
    const parts = cur.decompose();
    parts.forEach((p) => sc.add(p));
    const pieces = Math.max(1, parts.length);
    if (pieces > 1) errors.push({ message: `These cuts leave ${pieces} separate pieces. Use "Split into pieces" so each one is tracked.` });
    const bb = cur.boundingBox();
    let mesh: MeshData | null = null;
    if (wantMesh) { const m = cur.getMesh(); mesh = { positions: extractPositions(m.vertProperties, m.numProp), indices: new Uint32Array(m.triVerts) }; }
    return { result: { mesh, min: bb.min as Vec3, max: bb.max as Vec3, volume: vol, pieces, errors, noEffect }, solid: null };
  } finally { sc.free(); }
}
function extractPositions(props: Float32Array, numProp: number): Float32Array {
  if (numProp === 3) return new Float32Array(props);
  const n = props.length / numProp, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { out[i * 3] = props[i * numProp]!; out[i * 3 + 1] = props[i * numProp + 1]!; out[i * 3 + 2] = props[i * numProp + 2]!; }
  return out;
}

/** Evaluate (with caching) the finished solid of a piece. Untouched stock takes a fast path with no kernel work. */
export function evaluate(stock: Stock, ops: MachiningOp[]): SolidResult {
  const key = geometryKey(stock, ops);
  const hit = cache.get(key);
  if (hit) return rebind(hit, ops);
  let result: SolidResult;
  if (!ops.some((o) => o.enabled)) {
    const ok = stock.length > 0 && stock.width > 0 && stock.thickness > 0;
    result = {
      mesh: null, min: [0, 0, 0], max: [stock.length, stock.width, stock.thickness], volume: ok ? stockVolume(stock) : 0, pieces: ok ? 1 : 0,
      errors: ok ? [] : [{ message: 'Stock dimensions must all be greater than zero' }], noEffect: [],
    };
  } else {
    const t0 = performance.now();
    result = { ...build(stock, ops, true).result, activeIds: ops.filter((o) => o.enabled).map((o) => o.id) };
    lastEvalMs = performance.now() - t0;
    totalEvals++;
  }
  if (cache.size >= CACHE_LIMIT) { const first = cache.keys().next().value; if (first !== undefined) cache.delete(first); }
  cache.set(key, result);
  return result;
}
/**
 * The cache is shared by every piece with the same shape, so the cut ids inside a cached result belong to whichever
 * piece was evaluated first. Re-point them (by position among the active cuts) at the ids of the piece being asked about.
 */
function rebind(hit: SolidResult, ops: MachiningOp[]): SolidResult {
  if (hit.noEffect.length === 0 && !hit.errors.some((e) => e.opId !== undefined)) return hit;
  const active = ops.filter((o) => o.enabled).map((o) => o.id);
  const from = hit.activeIds ?? [];
  if (from.length === active.length && from.every((id, i) => id === active[i])) return hit;
  const map = new Map(from.map((id, i) => [id, active[i]!]));
  return { ...hit, activeIds: active, noEffect: hit.noEffect.map((id) => map.get(id) ?? id), errors: hit.errors.map((e) => (e.opId !== undefined ? { ...e, opId: map.get(e.opId) ?? e.opId } : e)) };
}

/** Mesh of the material that `op` removes when applied after `before` (for the red "waste" preview). */
export function evaluateWaste(stock: Stock, before: MachiningOp[], op: MachiningOp): MeshData | null {
  const k = wasm;
  if (!k) return null;
  const sc = new Scope();
  try {
    let cur = stockSolid(k, sc, stock);
    for (const o of before) { if (!o.enabled) continue; try { const n = applyOp(k, sc, cur, stock, o); if (!n.isEmpty()) cur = n; } catch { /* shown elsewhere */ } }
    let after: ManifoldT;
    try { after = applyOp(k, sc, cur, stock, op); } catch { return null; }
    const waste = sc.add(cur.subtract(after));
    if (waste.isEmpty()) return null;
    const m = waste.getMesh();
    return { positions: extractPositions(m.vertProperties, m.numProp), indices: new Uint32Array(m.triVerts) };
  } finally { sc.free(); }
}

/** Mesh of the raw stock (used for round stock display and previews). */
export function stockMesh(stock: Stock): MeshData {
  const k = wasm;
  if (!k) throw new Error('Geometry kernel is not loaded yet');
  const sc = new Scope();
  try { const m = stockSolid(k, sc, stock).getMesh(); return { positions: extractPositions(m.vertProperties, m.numProp), indices: new Uint32Array(m.triVerts) }; }
  finally { sc.free(); }
}

/** Volume shared by two placed pieces (cubic inches). Used by validation on candidate pairs only. */
export function intersectionVolume(a: { stock: Stock; ops: MachiningOp[]; frame: Frame }, b: { stock: Stock; ops: MachiningOp[]; frame: Frame }): number {
  const k = wasm;
  if (!k) return 0;
  const sc = new Scope();
  const make = (x: typeof a) => {
    let cur = stockSolid(k, sc, x.stock);
    for (const o of x.ops) { if (!o.enabled) continue; try { const n = applyOp(k, sc, cur, x.stock, o); if (!n.isEmpty()) cur = n; } catch { /* ignore */ } }
    return sc.add(cur.transform(frameToMat4(x.frame) as never));
  };
  try { return sc.add(make(a).intersect(make(b))).volume(); } finally { sc.free(); }
}

/** Centre points (piece's own frame) of each separate piece left by the operations. */
export function pieceCenters(stock: Stock, ops: MachiningOp[]): Vec3[] {
  const k = wasm;
  if (!k) return [];
  const sc = new Scope();
  try {
    let cur = stockSolid(k, sc, stock);
    for (const o of ops) { if (!o.enabled) continue; try { const n = applyOp(k, sc, cur, stock, o); if (!n.isEmpty()) cur = n; } catch { /* ignore */ } }
    const parts = cur.decompose();
    parts.forEach((p) => sc.add(p));
    return parts.map((p) => { const b = p.boundingBox(); return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2] as Vec3; });
  } finally { sc.free(); }
}

/**
 * Batch overlap testing. Finished solids are built once per distinct shape and reused for every pair,
 * so checking a whole project costs one kernel build per shape plus one boolean per candidate pair.
 */
export class OverlapSession {
  private sc = new Scope();
  private solids = new Map<string, ManifoldT>();
  private local(stock: Stock, ops: MachiningOp[]): ManifoldT | null {
    const k = wasm;
    if (!k) return null;
    const key = geometryKey(stock, ops);
    let m = this.solids.get(key);
    if (!m) {
      m = stockSolid(k, this.sc, stock);
      for (const o of ops) { if (!o.enabled) continue; try { const n = applyOp(k, this.sc, m, stock, o); if (!n.isEmpty()) m = n; } catch { /* reported elsewhere */ } }
      this.solids.set(key, m);
    }
    return m;
  }
  volume(a: { stock: Stock; ops: MachiningOp[]; frame: Frame }, b: { stock: Stock; ops: MachiningOp[]; frame: Frame }): number {
    const la = this.local(a.stock, a.ops), lb = this.local(b.stock, b.ops);
    if (!la || !lb) return 0;
    const wa = la.transform(frameToMat4(a.frame) as never), wb = lb.transform(frameToMat4(b.frame) as never);
    const x = wa.intersect(wb);
    const vol = x.volume();
    wa.delete(); wb.delete(); x.delete();
    return vol;
  }
  dispose() { this.sc.free(); this.solids.clear(); }
}
