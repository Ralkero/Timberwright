/**
 * Geometric consistency checks. These find modelling mistakes only.
 * They are NOT structural engineering, design review or building-code checks.
 */
import { qRotate, toWorld, v, type Vec3 } from '../math';
import type { Component, Project } from '../model/types';
import { boxCorners, localBounds, worldAabb, type Aabb } from '../geometry/bounds';
import { TOL } from '../geometry/machining';
import { evaluate, OverlapSession } from '../geometry/solid';
import { findReferenceCycle, resolvePointRef, resolveRef } from '../geometry/reference';
import { isReferenceComponent } from '../report/inventory';

export type IssueKind = 'invalid-dimension' | 'invalid-cut' | 'lost-reference' | 'cycle' | 'intersection' | 'unsupported' | 'clearance' | 'duplicate' | 'conflict' | 'no-effect';
export interface Issue { kind: IssueKind; severity: 'error' | 'warning' | 'info'; message: string; ids: string[] }

export const ISSUE_LABEL: Record<IssueKind, string> = {
  'invalid-dimension': 'Invalid dimension', 'invalid-cut': 'Invalid cut', 'lost-reference': 'Lost reference', cycle: 'Circular dependency',
  intersection: 'Pieces overlap', unsupported: 'Not touching anything', clearance: 'Clearance conflict', duplicate: 'Duplicate piece',
  conflict: 'Locked / hand-edited conflict', 'no-effect': 'Cut removes nothing',
};

const overlap = (a: Aabb, b: Aabb, pad: number) =>
  a.min[0] - pad < b.max[0] && a.max[0] + pad > b.min[0] && a.min[1] - pad < b.max[1] && a.max[1] + pad > b.min[1] && a.min[2] - pad < b.max[2] && a.max[2] + pad > b.min[2];

interface Obb { c: Vec3; axes: [Vec3, Vec3, Vec3]; h: Vec3 }
function obbOf(c: Component): Obb {
  const b = localBounds(c);
  const mid: Vec3 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
  return {
    c: toWorld(c.placement, mid), h: [(b.max[0] - b.min[0]) / 2, (b.max[1] - b.min[1]) / 2, (b.max[2] - b.min[2]) / 2],
    axes: [qRotate(c.placement.rotation, [1, 0, 0]), qRotate(c.placement.rotation, [0, 1, 0]), qRotate(c.placement.rotation, [0, 0, 1])],
  };
}
/** Separating-axis test for two oriented boxes. Returns the smallest overlap depth (≤ 0 means apart). */
export function obbPenetration(a: Obb, b: Obb): number {
  const d = v.sub(b.c, a.c);
  let min = Infinity;
  const test = (axis: Vec3) => {
    const l = v.len(axis);
    if (l < 1e-9) return true;
    const n = v.scale(axis, 1 / l);
    const ra = a.h[0] * Math.abs(v.dot(a.axes[0], n)) + a.h[1] * Math.abs(v.dot(a.axes[1], n)) + a.h[2] * Math.abs(v.dot(a.axes[2], n));
    const rb = b.h[0] * Math.abs(v.dot(b.axes[0], n)) + b.h[1] * Math.abs(v.dot(b.axes[1], n)) + b.h[2] * Math.abs(v.dot(b.axes[2], n));
    const depth = ra + rb - Math.abs(v.dot(d, n));
    if (depth < min) min = depth;
    return depth > 0;
  };
  for (const ax of a.axes) if (!test(ax)) return min;
  for (const ax of b.axes) if (!test(ax)) return min;
  for (const x of a.axes) for (const y of b.axes) if (!test(v.cross(x, y))) return min;
  return min;
}

/** World-space sample points of a piece's finished solid (mesh vertices, or box corners for untouched stock). */
export function worldPoints(c: Component): Vec3[] {
  const r = evaluate(c.stock, c.ops);
  if (!r.mesh && c.stock.shape !== 'box') {
    // round stock: sample the true circle at both ends rather than the corners of its bounding box
    const rad = c.stock.width / 2, out: Vec3[] = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; for (const x of [0, c.stock.length]) out.push(toWorld(c.placement, [x, rad + rad * Math.cos(a), rad + rad * Math.sin(a)])); }
    return out;
  }
  if (!r.mesh) return boxCorners(localBounds(c)).map((p) => toWorld(c.placement, p));
  const out: Vec3[] = [];
  for (let i = 0; i < r.mesh.positions.length; i += 3) out.push(toWorld(c.placement, [r.mesh.positions[i]!, r.mesh.positions[i + 1]!, r.mesh.positions[i + 2]!]));
  return out;
}

export interface CheckOptions { intersections?: boolean; maxPairs?: number }

export function runChecks(p: Project, opts: CheckOptions = {}): Issue[] {
  const issues: Issue[] = [];
  const comps = Object.values(p.components);

  const cycle = findReferenceCycle(p.references);
  if (cycle) issues.push({ kind: 'cycle', severity: 'error', message: `Layout references depend on each other in a loop: ${cycle.map((id) => p.references[id]?.name ?? id).join(' → ')}`, ids: [] });
  for (const r of Object.values(p.references)) { const res = resolveRef(p, r.id); if (res.kind === 'error') issues.push({ kind: 'lost-reference', severity: 'error', message: `${r.name}: ${res.message}`, ids: [] }); }

  for (const c of comps) {
    const s = c.stock;
    if (!(s.length > 0 && s.width > 0 && s.thickness > 0)) { issues.push({ kind: 'invalid-dimension', severity: 'error', message: `${c.name} has a zero or negative dimension.`, ids: [c.id] }); continue; }
    const r = evaluate(c.stock, c.ops);
    for (const e of r.errors) issues.push({ kind: 'invalid-cut', severity: 'error', message: `${c.name}: ${e.message}`, ids: [c.id] });
    if (r.noEffect.length) issues.push({ kind: 'no-effect', severity: 'info', message: `${c.name}: ${r.noEffect.length} cut${r.noEffect.length > 1 ? 's do' : ' does'} not touch the piece.`, ids: [c.id] });
    if (r.max[0] - r.min[0] < TOL.length) issues.push({ kind: 'invalid-dimension', severity: 'error', message: `${c.name} has zero finished length.`, ids: [c.id] });
    if (c.conflict) issues.push({ kind: 'conflict', severity: 'warning', message: `${c.name}: ${c.conflict}`, ids: [c.id] });
    for (const op of c.ops) if ((op.type === 'plane' || op.type === 'boundary') && op.ref && !p.references[op.ref.refId]) issues.push({ kind: 'lost-reference', severity: 'error', message: `${c.name}: a cut follows layout geometry that no longer exists.`, ids: [c.id] });
    if (c.between && (!resolvePointRef(p, c.between.a) || !resolvePointRef(p, c.between.b))) issues.push({ kind: 'lost-reference', severity: 'error', message: `${c.name} spans between layout points that no longer exist.`, ids: [c.id] });
    if (c.generatedBy && !p.arrays[c.generatedBy.arrayId]) issues.push({ kind: 'lost-reference', severity: 'warning', message: `${c.name} belongs to a pattern that no longer exists.`, ids: [c.id] });
  }

  // broad phase on world boxes (sweep along X)
  const boxes = comps.filter((c) => c.stock.length > 0).map((c) => ({ c, b: worldAabb(c), ref: isReferenceComponent(p, c), obb: undefined as Obb | undefined })).sort((a, b) => a.b.min[0] - b.b.min[0]);
  const touching = new Set<string>();
  const intentional = new Set(p.intentionalIntersections);
  const dupKeys = new Map<string, string>();
  let pairBudget = opts.maxPairs ?? 4000;
  let session: OverlapSession | undefined;
  for (let i = 0; i < boxes.length; i++) {
    const A = boxes[i]!;
    const key = `${A.c.stock.shape}|${A.c.stock.length.toFixed(3)}|${A.c.stock.width.toFixed(3)}|${A.c.stock.thickness.toFixed(3)}|${A.c.placement.position.map((x) => x.toFixed(3)).join(',')}|${A.c.placement.rotation.map((x) => Math.abs(x).toFixed(4)).join(',')}`;
    const dup = dupKeys.get(key);
    if (dup) issues.push({ kind: 'duplicate', severity: 'warning', message: `${A.c.name} is in exactly the same place as ${p.components[dup]?.name ?? dup}.`, ids: [A.c.id, dup] });
    else dupKeys.set(key, A.c.id);
    if (A.b.min[2] <= TOL.contact * 4) touching.add(A.c.id); // resting on the ground plane
    for (let j = i + 1; j < boxes.length; j++) {
      const B = boxes[j]!;
      if (B.b.min[0] > A.b.max[0] + 0.25) break;
      if (!overlap(A.b, B.b, 0.125)) continue;
      touching.add(A.c.id); touching.add(B.c.id);
      if (opts.intersections === false || pairBudget <= 0) continue;
      if (A.ref && B.ref) continue;
      if (A.c.allowIntersect || B.c.allowIntersect) continue;
      if (!overlap(A.b, B.b, -TOL.contact)) continue;
      if (intentional.has([A.c.id, B.c.id].sort().join('|'))) continue;
      // mid phase: oriented boxes around the finished pieces must overlap by more than a skin
      if (obbPenetration((A.obb ??= obbOf(A.c)), (B.obb ??= obbOf(B.c))) <= TOL.contact) continue;
      pairBudget--;
      const vol = (session ??= new OverlapSession()).volume({ stock: A.c.stock, ops: A.c.ops, frame: A.c.placement }, { stock: B.c.stock, ops: B.c.ops, frame: B.c.placement });
      // ignore skin-deep overlaps: volume must exceed a 1/32" film over a 1" square
      if (vol > 0.05) issues.push({ kind: 'intersection', severity: 'warning', message: `${A.c.name} and ${B.c.name} occupy the same space (${vol.toFixed(2)} cu in overlap).`, ids: [A.c.id, B.c.id] });
    }
  }
  (session as OverlapSession | undefined)?.dispose();
  if (pairBudget <= 0) issues.push({ kind: 'intersection', severity: 'info', message: 'Overlap checking stopped early because the project is very large. Check a selection instead.', ids: [] });
  for (const { c, ref } of boxes) {
    if (ref || touching.has(c.id)) continue;
    issues.push({ kind: 'unsupported', severity: 'warning', message: `${c.name} is not touching the ground or any other piece.`, ids: [c.id] });
  }

  // keep-out clearances around circular references (for example a pool wall)
  for (const r of Object.values(p.references)) {
    if (r.type !== 'circle' || r.clearance === undefined) continue;
    const limit = r.radius + r.clearance;
    for (const { c, b, ref } of boxes) {
      // decking is meant to be scribed to the pool edge; the clearance applies to structure
      if (ref || c.layer === 'pool' || c.kind === 'decking') continue;
      if (b.min[0] > r.center[0] + limit || b.max[0] < r.center[0] - limit || b.min[1] > r.center[1] + limit || b.max[1] < r.center[1] - limit) continue;
      let worst = Infinity;
      for (const pt of worldPoints(c)) worst = Math.min(worst, Math.hypot(pt[0] - r.center[0], pt[1] - r.center[1]));
      if (worst < limit - TOL.curve * 2) issues.push({ kind: 'clearance', severity: 'warning', message: `${c.name} comes within ${(worst - r.radius).toFixed(2)}" of "${r.name}" (required clearance ${r.clearance}").`, ids: [c.id] });
    }
  }
  return issues;
}
