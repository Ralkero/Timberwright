/**
 * Parametric regeneration. Recomputes everything that is DRIVEN by something else:
 *   - pieces spanning between reference points,
 *   - cuts that follow reference geometry,
 *   - linear / radial array copies.
 * Locked and hand-edited pieces are never overwritten: they are kept and reported as conflicts.
 * Objects that do not change keep their identity so the renderer only updates what moved.
 */
import { DEG, dirToLocal, qFromAxisAngle, qMul, qRotate, toLocal, toWorld, v, type Vec3 } from '../math';
import type { ArrayDef, Component, MachiningOp, Project } from '../model/types';
import { placeSpan } from '../geometry/bounds';
import { findReferenceCycle, refSegments, resolvePointRef, resolveRef, type Resolved } from '../geometry/reference';

export interface Conflict { id: string; name: string; reason: string }
export interface RegenReport { updated: string[]; created: string[]; removed: string[]; conflicts: Conflict[]; errors: string[] }
export const emptyReport = (): RegenReport => ({ updated: [], created: [], removed: [], conflicts: [], errors: [] });

const near = (a: number, b: number) => Math.abs(a - b) < 1e-7;
const vnear = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => near(x, b[i]!));
const isProtected = (c: Component) => !!c.locked || !!c.manualOverride;

/** Resolve one reference-following operation into the piece's own frame. Returns the same object if unchanged. */
export function resolveOp(project: Pick<Project, 'references'>, c: Pick<Component, 'placement'>, op: MachiningOp): MachiningOp | { error: string } {
  if ((op.type !== 'plane' && op.type !== 'boundary') || !op.ref) return op;
  const res: Resolved = resolveRef(project, op.ref.refId);
  if (res.kind === 'error') return { error: res.message };
  if (op.type === 'plane') {
    let point: Vec3, normal: Vec3;
    if (res.kind === 'plane') { point = res.point; normal = res.normal; }
    else {
      const segs = refSegments(res);
      const seg = segs[op.ref.index ?? 0];
      if (!seg) return { error: 'The layout line this cut follows no longer exists' };
      point = seg[0];
      normal = v.norm(v.cross(v.sub(seg[1], seg[0]), [0, 0, 1]));
    }
    // waste is on the +normal side of the stored local plane
    const waste = v.scale(normal, -(op.keepSide ?? 1));
    const lp = toLocal(c.placement, point), ln = dirToLocal(c.placement, waste);
    if (vnear(lp, op.point) && vnear(ln, op.normal)) return op;
    return { ...op, point: lp, normal: ln };
  }
  if (res.kind === 'circle') {
    const center = toLocal(c.placement, res.center), axis = dirToLocal(c.placement, [0, 0, 1]);
    if (op.shape.kind === 'circle' && vnear(center, op.shape.center) && vnear(axis, op.shape.axis) && near(op.shape.radius, res.radius)) return op;
    return { ...op, shape: { kind: 'circle', center, axis, radius: res.radius } };
  }
  if (res.kind === 'polygon') {
    const p0 = res.points[0]!;
    const origin = toLocal(c.placement, p0), u = dirToLocal(c.placement, [1, 0, 0]), vv = dirToLocal(c.placement, [0, 1, 0]);
    const points = res.points.map((p) => [p[0] - p0[0], p[1] - p0[1]] as [number, number]);
    if (op.shape.kind === 'polygon' && vnear(origin, op.shape.origin) && vnear(u, op.shape.u) && vnear(vv, op.shape.v)
      && op.shape.points.length === points.length && op.shape.points.every((q, i) => vnear(q, points[i]!))) return op;
    return { ...op, shape: { kind: 'polygon', origin, u, v: vv, points } };
  }
  return { error: 'A boundary trim needs a circle, rectangle or polygon' };
}

/** Short fingerprint of a piece's shape and position (used to tell whether a pattern has changed since a copy was edited by hand). */
export function geometrySignature(c: Pick<Component, 'stock' | 'placement' | 'ops'>): string {
  const text = JSON.stringify([c.stock, c.placement, c.ops], (_k, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x));
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}
function sameGeometry(a: Component, b: Component): boolean {
  return vnear(a.placement.position, b.placement.position) && vnear(a.placement.rotation, b.placement.rotation)
    && a.stock.shape === b.stock.shape && near(a.stock.length, b.stock.length) && near(a.stock.width, b.stock.width) && near(a.stock.thickness, b.stock.thickness)
    && (a.stock.wall ?? 0) === (b.stock.wall ?? 0) && (a.ops === b.ops || JSON.stringify(a.ops) === JSON.stringify(b.ops));
}

export function arrayCopyId(arrayId: string, index: number, sourceId: string) { return `${arrayId}.${index}.${sourceId}`; }

export function arrayCount(project: Project, a: ArrayDef): number {
  if (a.countFromRef) {
    const r = project.references[a.countFromRef];
    if (r && (r.type === 'ngon')) return r.sides;
    if (r && r.type === 'radial') return r.count;
  }
  return Math.max(1, Math.round(a.count));
}
export function arrayCenter(project: Project, a: ArrayDef): Vec3 {
  if (a.centerRef) {
    const res = resolveRef(project, a.centerRef);
    if (res.kind === 'circle' || res.kind === 'polygon') return res.center;
    if (res.kind === 'point') return res.at;
  }
  return a.center ?? [0, 0, 0];
}

interface Memo { sources: (Component | undefined)[]; count: number; center: Vec3; excluded?: string[] }
const memo = new WeakMap<ArrayDef, Memo>();

export function regenerate(input: Project): { project: Project; report: RegenReport } {
  const report = emptyReport();
  const cycle = findReferenceCycle(input.references);
  if (cycle) { report.errors.push(`Layout references depend on each other in a loop: ${cycle.map((id) => input.references[id]?.name ?? id).join(' → ')}`); return { project: input, report }; }

  let components = input.components;
  const write = (c: Component) => { if (components === input.components) components = { ...components }; components[c.id] = c; };
  const drop = (id: string) => { if (components === input.components) components = { ...components }; delete components[id]; };
  const conflict = (c: Component, reason: string) => {
    report.conflicts.push({ id: c.id, name: c.name, reason });
    if (c.conflict !== reason) write({ ...c, conflict: reason });
  };
  const clearConflict = (c: Component): Component => { if (c.conflict === undefined) return c; const { conflict: _c, ...rest } = c; const n = rest as Component; write(n); return n; };

  // 1 + 2: spans and reference-following cuts (array copies inherit these from their source instead)
  for (const orig of Object.values(input.components)) {
    if (orig.generatedBy) continue;
    let c = orig;
    const hasDriven = !!c.between || !!c.anchor || c.ops.some((o) => (o.type === 'plane' || o.type === 'boundary') && o.ref);
    if (!hasDriven) continue;
    let next = c;
    let lost: string | undefined;
    if (c.between) {
      const a = resolvePointRef(input, c.between.a), b = resolvePointRef(input, c.between.b);
      if (!a || !b) lost = 'A layout point this piece spans between no longer exists';
      else if (v.dist(a, b) < 1e-6) lost = 'The two layout points this piece spans between are in the same place';
      else {
        const span = placeSpan(c.stock, c.placement.rotation, a, b, c.between.justify, c.between.lift);
        if (!vnear(span.placement.position, c.placement.position) || !vnear(span.placement.rotation, c.placement.rotation) || !near(span.length, c.stock.length)) {
          next = { ...next, placement: span.placement, stock: { ...next.stock, length: span.length } };
        }
      }
    }
    if (c.anchor) {
      const pt = resolvePointRef(input, c.anchor.ref);
      if (!pt) lost = 'The layout point this piece is pinned to no longer exists';
      else {
        const want = v.add(pt, c.anchor.offset);
        const have = c.anchor.centered ? toWorld(next.placement, [next.stock.length / 2, next.stock.width / 2, next.stock.thickness / 2]) : next.placement.position;
        if (!vnear(want, have)) next = { ...next, placement: { ...next.placement, position: v.add(next.placement.position, v.sub(want, have)) } };
      }
    }
    let opsChanged = false;
    const ops = next.ops.map((op) => {
      const r = resolveOp(input, next, op);
      if ('error' in r) { lost = r.error; return op; }
      if (r !== op) opsChanged = true;
      return r;
    });
    if (opsChanged) next = { ...next, ops };
    if (lost) { conflict(c, lost); continue; }
    if (next !== c) {
      if (isProtected(c)) { conflict(c, c.locked ? 'Locked: not updated to follow the changed layout' : 'Edited by hand: not updated to follow the changed layout'); continue; }
      c = { ...next, rev: c.rev + 1 }; delete c.conflict;
      write(c); report.updated.push(c.id);
    } else clearConflict(c);
  }

  // 3: arrays
  let arrays = input.arrays;
  for (const a of Object.values(input.arrays)) {
    const count = arrayCount(input, a);
    const center = arrayCenter(input, a);
    const sources = a.sourceIds.map((id) => components[id]);
    const m = memo.get(a);
    const existingIds: string[] = [];
    let allPresent = true;
    for (let i = 1; i < count && allPresent; i++) for (const s of a.sourceIds) { const id = arrayCopyId(a.id, i, s); if (!components[id] && !a.excluded?.includes(id) && components[s]) { allPresent = false; break; } }
    if (m && allPresent && m.count === count && vnear(m.center, center) && m.sources.length === sources.length && m.sources.every((s, i) => s === sources[i])) continue;
    memo.set(a, { sources, count, center });
    const wanted = new Set<string>();
    for (let i = 1; i < count; i++) {
      for (const src of sources) {
        if (!src) continue;
        const id = arrayCopyId(a.id, i, src.id);
        if (a.excluded?.includes(id)) continue;
        wanted.add(id);
        let placement = src.placement;
        if (a.type === 'linear') placement = { position: v.add(src.placement.position, v.scale(a.step ?? [0, 0, 0], i)), rotation: src.placement.rotation };
        else {
          const sweep = a.sweepDeg ?? 360;
          const ang = (Math.abs(sweep) >= 360 - 1e-9 ? (sweep * i) / count : (sweep * i) / Math.max(1, count - 1)) * DEG;
          const q = qFromAxisAngle([0, 0, 1], ang);
          placement = { position: v.add(center, qRotate(q, v.sub(src.placement.position, center))), rotation: qMul(q, src.placement.rotation) };
        }
        const existing = components[id];
        const { between: _b, anchor: _a, conflict: _c, splitFrom: _s, ...base } = src;
        const target: Component = {
          ...base, id, name: existing?.name ?? `${src.name} #${i + 1}`, placement, origin: 'array',
          generatedBy: { arrayId: a.id, index: i, sourceId: src.id }, manualOverride: undefined, locked: existing?.locked,
          hidden: existing?.hidden ?? src.hidden, notes: existing?.notes ?? src.notes, rev: (existing?.rev ?? 0) + 1,
        };
        if (!existing) { write(target); report.created.push(id); continue; }
        if (sameGeometry(existing, target) && existing.material === target.material && existing.layer === target.layer && existing.assemblyId === target.assemblyId && existing.kind === target.kind && existing.nominal === target.nominal) { clearConflict(existing); continue; }
        if (isProtected(existing)) {
          // A hand-edited copy is only a conflict once the PATTERN changes after the edit, not because of the edit itself.
          if (sameGeometry(existing, target) || (existing.patternBase !== undefined && existing.patternBase === geometrySignature(target))) clearConflict(existing);
          else conflict(existing, existing.locked ? 'Locked: kept as is, no longer matches its pattern' : 'Edited by hand: kept as is, no longer matches its pattern');
          continue;
        }
        write(target); report.updated.push(id);
      }
    }
    for (const c of Object.values(components)) {
      if (c.generatedBy?.arrayId !== a.id || wanted.has(c.id)) continue;
      if (a.excluded?.includes(c.id)) { drop(c.id); continue; }
      if (isProtected(c)) conflict(c, 'No longer part of its pattern (the pattern now has fewer members). Kept because it is locked or was edited by hand.');
      else { drop(c.id); report.removed.push(c.id); }
    }
    void existingIds;
  }
  // copies whose array was deleted become ordinary independent pieces
  for (const c of Object.values(components)) {
    if (c.generatedBy && !arrays[c.generatedBy.arrayId]) { const { generatedBy: _g, manualOverride: _m, ...rest } = c; write({ ...(rest as Component), origin: 'manual' }); }
  }
  arrays = input.arrays;
  if (components === input.components) return { project: input, report };
  return { project: { ...input, components, arrays }, report };
}
