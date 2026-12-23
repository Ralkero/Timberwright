/**
 * The public construction command API.
 *
 * EVERY change to a project — from the user interface, from tests and from the sample-project scripts —
 * goes through `execute(project, command)`. There is no other way to create geometry, which is what
 * guarantees that the demonstration projects can be rebuilt with the ordinary tools.
 * Commands are pure: they return a new project (sharing unchanged parts) and a report.
 */
import { DEG, dirToWorld, qFromAxisAngle, qFromHPR, qMul, qNorm, qRotate, toLocal, toWorld, v, type Quat, type Vec3 } from '../math';
import { lookupLumber } from '../lumber/library';
import {
  KIND_DEFAULT_LAYER, type Anchor, type ArrayDef, type Assembly, type Binding, type Component, type ComponentKind, type LayerState,
  type MachiningOp, type MachiningOpInput, type Measurement, type PointRef, type Project, type ProjectSettings, type Reference,
  type ReferenceInput, type SavedCamera, type Stock, type Verification,
} from '../model/types';
import { aabbCenter, placeAtCorner, placeSpan, unionAabb, worldAabb, worldCenter, type OrientationPreset } from '../geometry/bounds';
import { evaluate, pieceCenters } from '../geometry/solid';
import { refDependencies, refSegments, resolvePointRef, resolveRef } from '../geometry/reference';
import { emptyReport, geometrySignature, regenerate, resolveOp, type RegenReport } from './regen';

export interface AddComponentInput {
  kind: ComponentKind; name?: string; nominal?: string; stock?: Partial<Stock>; length?: number; material?: string;
  /** Corner where the piece starts (see placeAtCorner). */
  position?: Vec3; orientation?: OrientationPreset; headingDeg?: number; pitchDeg?: number; rollDeg?: number;
  layer?: string; assemblyId?: string; verification?: Verification; source?: string; notes?: string; species?: string; grade?: string;
  allowIntersect?: boolean;
}

export type Command =
  | ({ type: 'addComponent' } & AddComponentInput)
  | { type: 'updateComponent'; ids: string[]; patch: Partial<Pick<Component, 'name' | 'kind' | 'material' | 'species' | 'grade' | 'nominal' | 'layer' | 'notes' | 'verification' | 'source' | 'assemblyId' | 'allowIntersect'>>; stock?: Partial<Stock> }
  | { type: 'setPlacement'; id: string; position?: Vec3; rotation?: Quat; hpr?: { heading: number; pitch: number; roll: number } }
  | { type: 'move'; ids: string[]; delta: Vec3; space?: 'world' | 'local' }
  | { type: 'rotate'; ids: string[]; axis: 'x' | 'y' | 'z'; angleDeg: number; space?: 'world' | 'local'; pivot?: 'each' | 'selection' | Vec3 }
  | { type: 'duplicate'; ids: string[]; offset: Vec3 }
  | { type: 'delete'; ids: string[] }
  | { type: 'align'; ids: string[]; anchorId: string; axis: 0 | 1 | 2; mode: 'min' | 'center' | 'max' | 'after' | 'before'; clearance?: number }
  | { type: 'distribute'; ids: string[]; axis: 0 | 1 | 2 }
  | { type: 'spaceOnCenter'; ids: string[]; axis: 0 | 1 | 2; spacing: number }
  | { type: 'placeBetween'; id: string; a: Vec3 | PointRef; b: Vec3 | PointRef; justify?: 'left' | 'center' | 'right'; lift?: number }
  | { type: 'anchorTo'; id: string; ref: PointRef; centered?: boolean }
  | { type: 'group'; ids: string[]; name?: string; reference?: boolean; parentId?: string }
  | { type: 'ungroup'; assemblyId: string }
  | { type: 'renameAssembly'; assemblyId: string; name: string }
  | { type: 'setLocked'; ids: string[]; locked: boolean }
  | { type: 'setHidden'; ids: string[]; hidden: boolean }
  | { type: 'returnToPattern'; ids: string[] }
  | { type: 'addOp'; ids: string[]; op: MachiningOpInput }
  | { type: 'updateOp'; id: string; opId: string; patch: Record<string, unknown> }
  | { type: 'removeOp'; id: string; opId: string }
  | { type: 'moveOp'; id: string; opId: string; direction: -1 | 1 }
  | { type: 'cutToReference'; ids: string[]; refId: string; index?: number; keep?: 'auto' | 1 | -1 }
  | { type: 'trimToBoundary'; ids: string[]; refId: string; keep: 'inside' | 'outside'; deleteRemoved?: boolean }
  | { type: 'split'; id: string; at: number; miter?: number; bevel?: number }
  | { type: 'splitPieces'; id: string }
  | ({ type: 'addReference' } & { ref: ReferenceInput })
  | { type: 'updateReference'; id: string; patch: Record<string, unknown> }
  | { type: 'deleteReference'; id: string }
  | { type: 'createArray'; array: Omit<ArrayDef, 'id' | 'name'> & { name?: string } }
  | { type: 'updateArray'; id: string; patch: Partial<Omit<ArrayDef, 'id'>> }
  | { type: 'deleteArray'; id: string; keepCopies: boolean }
  | { type: 'addMeasurement'; measurement: Omit<Measurement, 'id' | 'bindings'> & { bindings?: Binding[] } }
  | { type: 'updateMeasurement'; id: string; patch: Partial<Omit<Measurement, 'id'>> }
  | { type: 'deleteMeasurement'; id: string }
  | { type: 'pinMeasure'; kind: 'distance' | 'angle'; anchors: Anchor[]; label?: string }
  | { type: 'unpinMeasure'; id: string }
  | { type: 'setLayerState'; layerId: string; state: LayerState }
  | { type: 'addLayer'; name: string }
  | { type: 'updateSettings'; patch: Partial<ProjectSettings> }
  | { type: 'renameProject'; name: string; description?: string }
  | { type: 'saveCamera'; camera: Omit<SavedCamera, 'id'> }
  | { type: 'deleteCamera'; id: string }
  | { type: 'markIntentional'; a: string; b: string; intentional: boolean };

/** Fewest pieces an operation can work on. The interface's assistance (src/assist/ops.ts) reads the same numbers. */
export const MIN_PIECES = { distribute: 3, spaceOnCenter: 2 } as const;
/** Patterns that a cut made "where each board sits" would break apart: those with their original and a copy both in `ids`. */
export function patternsBrokenBy(p: Project, ids: string[]): ArrayDef[] {
  const set = new Set(ids);
  return Object.values(p.arrays).filter((a) => a.sourceIds.some((s) => set.has(s)) && ids.some((id) => p.components[id]?.generatedBy?.arrayId === a.id));
}

export interface CommandReport extends RegenReport { warnings: string[]; createdRefs: string[]; ok: boolean }
export interface CommandResult { project: Project; report: CommandReport }

class Ctx {
  p: Project;
  report: CommandReport = { ...emptyReport(), warnings: [], createdRefs: [], ok: true };
  constructor(p: Project) { this.p = { ...p }; }
  id(prefix: string): string { const id = `${prefix}${this.p.nextId}`; this.p.nextId += 1; return id; }
  comps(): Record<string, Component> { if (this.p.components === this.orig.components) this.p.components = { ...this.p.components }; return this.p.components; }
  orig!: Project;
  fail(msg: string) { this.report.errors.push(msg); this.report.ok = false; }
  /** Fetch a component for editing; refuses locked ones. */
  editable(id: string): Component | undefined {
    const c = this.p.components[id];
    if (!c) { this.fail(`That piece no longer exists (${id})`); return undefined; }
    if (c.locked) { this.fail(`"${c.name}" is locked. Unlock it before changing it.`); return undefined; }
    return c;
  }
  /** Store an edited component, marking generated / measurement-driven pieces as hand-edited. */
  put(c: Component, opts: { geometry?: boolean } = { geometry: true }) {
    const prev = this.p.components[c.id];
    let n = { ...c, rev: (prev?.rev ?? 0) + 1 };
    if (opts.geometry && prev && !n.manualOverride && (prev.origin === 'array' || isBound(this.p, c.id))) n = { ...n, manualOverride: true, ...(prev.generatedBy ? { patternBase: geometrySignature(prev) } : {}) };
    this.comps()[c.id] = n;
    this.report.updated.push(c.id);
  }
}
function isBound(p: Project, id: string): boolean {
  for (const m of Object.values(p.measurements)) for (const b of m.bindings) if (b.target === 'component' && b.id === id) return true;
  return false;
}

function setPath<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split('.');
  const rec = (o: unknown, i: number): unknown => {
    const k = keys[i]!;
    if (Array.isArray(o)) { const copy = [...o]; copy[Number(k)] = i === keys.length - 1 ? value : rec(o[Number(k)], i + 1); return copy; }
    const src = (o ?? {}) as Record<string, unknown>;
    return { ...src, [k]: i === keys.length - 1 ? value : rec(src[k], i + 1) };
  };
  return rec(obj, 0) as T;
}
export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), obj);
}

const DEFAULT_ORIENT: Record<ComponentKind, OrientationPreset> = {
  lumber: 'flat', post: 'upright', beam: 'edge', joist: 'edge', rim: 'edge', blocking: 'edge', decking: 'flat',
  rail: 'flat', baluster: 'upright', stair: 'flat', footing: 'upright', generic: 'flat',
};
const DEFAULT_NOMINAL: Partial<Record<ComponentKind, string>> = {
  lumber: '2x4', post: '6x6', beam: '2x8', joist: '2x10', rim: '2x10', blocking: '2x10', decking: '5/4x6', rail: '2x4',
};
const DEFAULT_LENGTH: Partial<Record<ComponentKind, number>> = { post: 96, footing: 12, baluster: 36, blocking: 14.5 };

function makeStock(p: Project, input: AddComponentInput): { stock: Stock; nominal?: string; warning?: string } {
  const nominal = input.nominal ?? (input.stock?.width === undefined ? DEFAULT_NOMINAL[input.kind] : undefined);
  let width = input.stock?.width, thickness = input.stock?.thickness;
  let warning: string | undefined;
  if (nominal) {
    const size = lookupLumber(nominal, p.settings.lumberOverrides);
    if (size) { width ??= size.width; thickness ??= size.thickness; }
    else warning = `"${nominal}" is not in the lumber library; enter its actual dimensions`;
  }
  const shape = input.stock?.shape ?? (input.kind === 'footing' ? 'round' : 'box');
  width ??= input.kind === 'footing' ? 12 : 3.5;
  thickness ??= shape === 'box' ? 1.5 : width;
  if (shape !== 'box') thickness = width;
  const length = input.length ?? input.stock?.length ?? DEFAULT_LENGTH[input.kind] ?? 96;
  return { stock: { shape, length, width, thickness, ...(input.stock?.wall !== undefined ? { wall: input.stock.wall } : {}) }, nominal: nominal && lookupLumber(nominal, p.settings.lumberOverrides) ? nominal.toLowerCase() : undefined, warning };
}

function addOpTo(ctx: Ctx, c: Component, input: MachiningOpInput): { comp: Component; opId: string } | undefined {
  let op = { ...input, id: ctx.id('op'), enabled: input.enabled ?? true } as MachiningOp;
  const r = resolveOp(ctx.p, c, op);
  if ('error' in r) { ctx.fail(r.error); return undefined; }
  op = r;
  const ops = [...c.ops, op];
  const res = evaluate(c.stock, ops);
  const err = res.errors.find((e) => e.opId === op.id);
  if (err) { ctx.fail(`${c.name}: ${err.message}`); return undefined; }
  if (res.noEffect.includes(op.id)) ctx.report.warnings.push(`${c.name}: this cut does not touch the piece (no material removed).`);
  if (res.pieces > 1) ctx.report.warnings.push(`${c.name}: the cut leaves ${res.pieces} separate pieces. Use "Split into pieces" to track each one.`);
  return { comp: { ...c, ops }, opId: op.id };
}

/** Which side of a reference's oriented plane a piece mostly lies on (+1 / −1). */
function sideOfReference(p: Project, c: Component, refId: string, index?: number): 1 | -1 {
  const res = resolveRef(p, refId);
  let point: Vec3 = [0, 0, 0], normal: Vec3 = [0, 0, 1];
  if (res.kind === 'plane') { point = res.point; normal = res.normal; }
  else { const seg = refSegments(res)[index ?? 0]; if (seg) { point = seg[0]; normal = v.norm(v.cross(v.sub(seg[1], seg[0]), [0, 0, 1])); } }
  return v.dot(v.sub(worldCenter(c), point), normal) >= 0 ? 1 : -1;
}

function applyMeasurementBindings(ctx: Ctx, m: Measurement) {
  if (m.value === null) return;
  for (const b of m.bindings) {
    const val = m.value * (b.scale ?? 1) + (b.offset ?? 0);
    if (b.target === 'reference') {
      const r = ctx.p.references[b.id];
      if (!r) { ctx.report.warnings.push(`"${m.name}" is linked to a layout reference that no longer exists.`); continue; }
      if (getPath(r, b.field) !== val) ctx.p.references = { ...ctx.p.references, [b.id]: setPath(r, b.field, val) };
    } else if (b.target === 'array') {
      const a = ctx.p.arrays[b.id];
      if (!a) { ctx.report.warnings.push(`"${m.name}" is linked to a pattern that no longer exists.`); continue; }
      if (getPath(a, b.field) !== val) ctx.p.arrays = { ...ctx.p.arrays, [b.id]: setPath(a, b.field, val) };
    } else {
      const c = ctx.p.components[b.id];
      if (!c) { ctx.report.warnings.push(`"${m.name}" is linked to a piece that no longer exists.`); continue; }
      const cur = getPath(c, b.field);
      if (typeof cur === 'number' && Math.abs(cur - val) < 1e-9) continue;
      if (c.locked || c.manualOverride) {
        const reason = `${c.locked ? 'Locked' : 'Edited by hand'}: not updated when "${m.name}" changed`;
        ctx.report.conflicts.push({ id: c.id, name: c.name, reason });
        ctx.comps()[c.id] = { ...c, conflict: reason };
        continue;
      }
      const n = setPath(c, b.field, val);
      const { conflict: _c, ...rest } = n;
      ctx.comps()[c.id] = { ...(rest as Component), rev: c.rev + 1 };
      ctx.report.updated.push(c.id);
    }
  }
}

export function execute(project: Project, cmd: Command): CommandResult {
  const ctx = new Ctx(project);
  ctx.orig = project;
  const p = ctx.p;
  run(ctx, cmd);
  if (!ctx.report.ok) return { project, report: ctx.report };
  const regen = regenerate(p);
  const r = ctx.report;
  r.updated.push(...regen.report.updated); r.created.push(...regen.report.created); r.removed.push(...regen.report.removed);
  r.conflicts.push(...regen.report.conflicts); r.errors.push(...regen.report.errors);
  if (regen.report.errors.length) { r.ok = false; return { project, report: r }; }
  const out = regen.project === p ? p : regen.project;
  return { project: { ...out, modifiedAt: new Date().toISOString() }, report: r };
}

function run(ctx: Ctx, cmd: Command): void {
  const p = ctx.p;
  /**
   * Cuts that depend on WHERE a board sits (cut to a layout line, trim to a boundary) cannot be shared by a pattern:
   * copies repeat their original exactly. If such a cut is applied to an original together with its copies, the
   * pattern is broken apart first so every board is cut where it actually lies. (Cutting the original alone still
   * repeats the cut on every copy, which is what a radial section wants.)
   */
  const detachPatterns = (ids: string[]) => {
    for (const a of patternsBrokenBy(p, ids)) {
      p.arrays = { ...p.arrays }; delete p.arrays[a.id];
      for (const c of Object.values(p.components)) {
        if (c.generatedBy?.arrayId !== a.id) continue;
        const { generatedBy: _g, manualOverride: _m, patternBase: _pb, conflict: _c, ...rest } = c;
        ctx.comps()[c.id] = { ...(rest as Component), origin: 'manual' };
      }
      ctx.report.warnings.push(`Pattern "${a.name}" was broken apart so that each board could be cut where it sits. Its boards are now separate pieces.`);
    }
  };
  switch (cmd.type) {
    case 'addComponent': {
      const { stock, nominal, warning } = makeStock(p, cmd);
      if (warning) ctx.report.warnings.push(warning);
      if (!(stock.length > 0 && stock.width > 0 && stock.thickness > 0)) return ctx.fail('Length, width and thickness must all be greater than zero.');
      const orient = cmd.orientation ?? DEFAULT_ORIENT[cmd.kind];
      const pitch = cmd.pitchDeg ?? (orient === 'upright' ? -90 : 0);
      const roll = cmd.rollDeg ?? (orient === 'edge' ? 90 : 0);
      const id = ctx.id('c');
      const count = Object.values(p.components).filter((c) => c.kind === cmd.kind).length + 1;
      const label = cmd.kind === 'footing' || cmd.kind === 'generic' ? '' : nominal ? `${nominal.replace('x', '×')} ` : '';
      const c: Component = {
        id, name: cmd.name ?? `${label}${{ lumber: 'board', post: 'post', beam: 'beam', joist: 'joist', rim: 'rim joist', blocking: 'blocking', decking: 'decking', rail: 'rail', baluster: 'baluster', stair: 'stair part', footing: 'Footing', generic: 'Object' }[cmd.kind]} ${count}`,
        kind: cmd.kind, material: cmd.material ?? (cmd.kind === 'footing' ? 'concrete' : cmd.kind === 'generic' ? 'generic' : 'pt-pine'),
        ...(cmd.species ? { species: cmd.species } : {}), ...(cmd.grade ? { grade: cmd.grade } : {}), ...(nominal ? { nominal } : {}),
        stock, placement: placeAtCorner(stock, cmd.position ?? [0, 0, 0], cmd.headingDeg ?? 0, pitch, roll), ops: [],
        ...(cmd.assemblyId ? { assemblyId: cmd.assemblyId } : {}), layer: cmd.layer ?? KIND_DEFAULT_LAYER[cmd.kind],
        ...(cmd.notes ? { notes: cmd.notes } : {}), verification: cmd.verification ?? 'proposed', ...(cmd.source ? { source: cmd.source } : {}),
        ...(cmd.allowIntersect ? { allowIntersect: true } : {}), origin: 'manual', rev: 1,
      };
      ctx.comps()[id] = c; ctx.report.created.push(id);
      return;
    }
    case 'updateComponent': {
      for (const id of cmd.ids) {
        const c = ctx.editable(id); if (!c) return;
        let n: Component = { ...c, ...cmd.patch };
        let geometry = false;
        if (cmd.patch.nominal !== undefined && cmd.patch.nominal !== c.nominal) {
          const size = cmd.patch.nominal ? lookupLumber(cmd.patch.nominal, p.settings.lumberOverrides) : undefined;
          if (cmd.patch.nominal && !size) return ctx.fail(`"${cmd.patch.nominal}" is not in the lumber library.`);
          if (size) { n = { ...n, nominal: size.nominal, stock: { ...n.stock, width: size.width, thickness: size.thickness } }; geometry = true; }
          else { const { nominal: _n, ...rest } = n; n = rest as Component; }
        }
        if (cmd.stock) {
          const s = { ...n.stock, ...cmd.stock };
          if (s.shape !== 'box') s.thickness = s.width;
          if (!(s.length > 0 && s.width > 0 && s.thickness > 0)) return ctx.fail('Length, width and thickness must all be greater than zero.');
          // custom width/thickness means it is no longer the library size
          const size = n.nominal ? lookupLumber(n.nominal, p.settings.lumberOverrides) : undefined;
          if (size && (Math.abs(size.width - s.width) > 1e-9 || Math.abs(size.thickness - s.thickness) > 1e-9)) { const { nominal: _n, ...rest } = n; n = rest as Component; }
          n = { ...n, stock: s }; geometry = true;
          const res = evaluate(n.stock, n.ops);
          const bad = res.errors.find((e) => e.opId);
          if (bad) ctx.report.warnings.push(`${n.name}: after resizing, a cut no longer works — ${bad.message}`);
        }
        ctx.put(n, { geometry });
      }
      return;
    }
    case 'setPlacement': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const rotation = cmd.hpr ? qFromHPR(cmd.hpr.heading, cmd.hpr.pitch, cmd.hpr.roll) : cmd.rotation ? qNorm(cmd.rotation) : c.placement.rotation;
      const { between: _b, anchor: _an, ...rest } = c;
      ctx.put({ ...(rest as Component), placement: { position: cmd.position ?? c.placement.position, rotation } });
      return;
    }
    case 'move': {
      for (const id of cmd.ids) {
        const c = ctx.editable(id); if (!c) return;
        const d = cmd.space === 'local' ? dirToWorld(c.placement, cmd.delta) : cmd.delta;
        const { between: _b, anchor: _an, ...rest } = c;
        if (c.between || c.anchor) ctx.report.warnings.push(`${c.name} no longer follows its layout points (it was moved by hand).`);
        ctx.put({ ...(rest as Component), placement: { ...c.placement, position: v.add(c.placement.position, d) } });
      }
      return;
    }
    case 'rotate': {
      const list = cmd.ids.map((id) => ctx.editable(id));
      if (list.some((c) => !c)) return;
      const comps = list as Component[];
      const unit: Vec3 = cmd.axis === 'x' ? [1, 0, 0] : cmd.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
      const selCenter = comps.length ? aabbCenter(unionAabb(comps.map((c) => worldAabb(c)))) : [0, 0, 0] as Vec3;
      for (const c of comps) {
        const axis = cmd.space === 'local' ? dirToWorld(c.placement, unit) : unit;
        const q = qFromAxisAngle(axis, cmd.angleDeg * DEG);
        const pivot = Array.isArray(cmd.pivot) ? cmd.pivot : cmd.pivot === 'selection' ? selCenter : worldCenter(c);
        const { between: _b, anchor: _an, ...rest } = c;
        ctx.put({ ...(rest as Component), placement: { position: v.add(pivot, qRotate(q, v.sub(c.placement.position, pivot))), rotation: qNorm(qMul(q, c.placement.rotation)) } });
      }
      return;
    }
    case 'duplicate': {
      for (const id of cmd.ids) {
        const c = p.components[id]; if (!c) return ctx.fail('That piece no longer exists.');
        const nid = ctx.id('c');
        const { generatedBy: _g, manualOverride: _m, patternBase: _pb, conflict: _c, between: _b, anchor: _an, locked: _l, splitFrom: _s, ...rest } = c;
        ctx.comps()[nid] = {
          ...(rest as Component), id: nid, name: `${c.name} copy`, origin: 'manual', rev: 1,
          ops: c.ops.map((o) => ({ ...o, id: ctx.id('op') })),
          placement: { position: v.add(c.placement.position, cmd.offset), rotation: c.placement.rotation },
        };
        ctx.report.created.push(nid);
      }
      return;
    }
    case 'delete': {
      for (const id of cmd.ids) {
        const c = p.components[id]; if (!c) continue;
        if (c.locked) return ctx.fail(`"${c.name}" is locked. Unlock it before deleting it.`);
        if (c.generatedBy) {
          const a = p.arrays[c.generatedBy.arrayId];
          if (a) p.arrays = { ...p.arrays, [a.id]: { ...a, excluded: [...(a.excluded ?? []), id] } };
        }
        delete ctx.comps()[id]; ctx.report.removed.push(id);
      }
      // arrays that lost every source are removed; pinned measures on deleted pieces become fixed points
      for (const a of Object.values(p.arrays)) {
        const left = a.sourceIds.filter((s) => p.components[s]);
        if (left.length === 0) { p.arrays = { ...p.arrays }; delete p.arrays[a.id]; ctx.report.warnings.push(`Pattern "${a.name}" was removed because its original piece was deleted; its copies are now independent pieces.`); }
        else if (left.length !== a.sourceIds.length) p.arrays = { ...p.arrays, [a.id]: { ...a, sourceIds: left } };
      }
      p.pinned = p.pinned.map((m) => ({ ...m, anchors: m.anchors.map((an) => (an.componentId && !p.components[an.componentId] ? { point: an.point } : an)) }));
      return;
    }
    case 'align': {
      const anchor = p.components[cmd.anchorId]; if (!anchor) return ctx.fail('Pick the piece to line up with.');
      const A = worldAabb(anchor), ax = cmd.axis, cl = cmd.clearance ?? 0;
      for (const id of cmd.ids) {
        if (id === cmd.anchorId) continue;
        const c = ctx.editable(id); if (!c) return;
        const B = worldAabb(c);
        const d = cmd.mode === 'min' ? A.min[ax] + cl - B.min[ax] : cmd.mode === 'max' ? A.max[ax] - cl - B.max[ax]
          : cmd.mode === 'center' ? (A.min[ax] + A.max[ax]) / 2 - (B.min[ax] + B.max[ax]) / 2
            : cmd.mode === 'after' ? A.max[ax] + cl - B.min[ax] : A.min[ax] - cl - B.max[ax];
        const delta: Vec3 = [0, 0, 0]; delta[ax] = d;
        const { between: _b, anchor: _an, ...rest } = c;
        ctx.put({ ...(rest as Component), placement: { ...c.placement, position: v.add(c.placement.position, delta) } });
      }
      return;
    }
    case 'distribute': case 'spaceOnCenter': {
      const list = cmd.ids.map((id) => ctx.editable(id));
      if (list.some((c) => !c)) return;
      const ax = cmd.axis;
      const items = (list as Component[]).map((c) => ({ c, center: worldCenter(c)[ax] })).sort((a, b) => a.center - b.center);
      if (items.length < (cmd.type === 'distribute' ? MIN_PIECES.distribute : MIN_PIECES.spaceOnCenter)) return ctx.fail(cmd.type === 'distribute' ? 'Select at least three pieces to distribute evenly.' : 'Select at least two pieces to space on center.');
      const first = items[0]!.center, last = items[items.length - 1]!.center;
      const step = cmd.type === 'distribute' ? (last - first) / (items.length - 1) : cmd.spacing;
      items.forEach((it, i) => {
        const delta: Vec3 = [0, 0, 0]; delta[ax] = first + i * step - it.center;
        if (Math.abs(delta[ax]) < 1e-12) return;
        const { between: _b, anchor: _an, ...rest } = it.c;
        ctx.put({ ...(rest as Component), placement: { ...it.c.placement, position: v.add(it.c.placement.position, delta) } });
      });
      return;
    }
    case 'placeBetween': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const isRef = (x: Vec3 | PointRef): x is PointRef => !Array.isArray(x);
      const a = isRef(cmd.a) ? resolvePointRef(p, cmd.a) : cmd.a, b = isRef(cmd.b) ? resolvePointRef(p, cmd.b) : cmd.b;
      if (!a || !b) return ctx.fail('Could not find both points to span between.');
      if (v.dist(a, b) < 1e-6) return ctx.fail('The two points are in the same place.');
      const justify = cmd.justify ?? 'center', lift = cmd.lift ?? 0;
      const span = placeSpan(c.stock, c.placement.rotation, a, b, justify, lift);
      const { between: _b, anchor: _an, ...rest } = c;
      const n: Component = { ...(rest as Component), placement: span.placement, stock: { ...c.stock, length: span.length } };
      if (isRef(cmd.a) && isRef(cmd.b)) n.between = { a: cmd.a, b: cmd.b, justify, lift };
      ctx.put(n);
      return;
    }
    case 'anchorTo': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const pt = resolvePointRef(p, cmd.ref); if (!pt) return ctx.fail('Could not find that layout point.');
      const have = cmd.centered ? toWorld(c.placement, [c.stock.length / 2, c.stock.width / 2, c.stock.thickness / 2]) : c.placement.position;
      const { between: _b, ...rest } = c;
      ctx.put({ ...(rest as Component), anchor: { ref: cmd.ref, offset: v.sub(have, pt), ...(cmd.centered ? { centered: true } : {}) } }, { geometry: false });
      return;
    }
    case 'group': {
      if (cmd.ids.length === 0 && !cmd.name) return ctx.fail('Select the pieces to group.');
      const id = ctx.id('g');
      const asm: Assembly = { id, name: cmd.name ?? `Assembly ${Object.keys(p.assemblies).length + 1}`, ...(cmd.parentId ? { parentId: cmd.parentId } : {}), ...(cmd.reference ? { reference: true } : {}) };
      p.assemblies = { ...p.assemblies, [id]: asm };
      for (const cid of cmd.ids) { const c = p.components[cid]; if (c) ctx.comps()[cid] = { ...c, assemblyId: id, rev: c.rev + 1 }; }
      ctx.report.created.push(id);
      return;
    }
    case 'ungroup': {
      const asm = p.assemblies[cmd.assemblyId]; if (!asm) return ctx.fail('That assembly no longer exists.');
      for (const c of Object.values(p.components)) if (c.assemblyId === asm.id) { const { assemblyId: _a, ...rest } = c; ctx.comps()[c.id] = { ...(rest as Component), ...(asm.parentId ? { assemblyId: asm.parentId } : {}), rev: c.rev + 1 }; }
      p.assemblies = { ...p.assemblies };
      for (const a of Object.values(p.assemblies)) if (a.parentId === asm.id) p.assemblies[a.id] = { ...a, parentId: asm.parentId };
      delete p.assemblies[asm.id];
      return;
    }
    case 'renameAssembly': {
      const asm = p.assemblies[cmd.assemblyId]; if (!asm) return ctx.fail('That assembly no longer exists.');
      p.assemblies = { ...p.assemblies, [asm.id]: { ...asm, name: cmd.name } };
      return;
    }
    case 'setLocked': case 'setHidden': {
      for (const id of cmd.ids) {
        const c = p.components[id]; if (!c) continue;
        ctx.comps()[id] = cmd.type === 'setLocked' ? { ...c, locked: cmd.locked, rev: c.rev + 1 } : { ...c, hidden: cmd.hidden, rev: c.rev + 1 };
        ctx.report.updated.push(id);
      }
      return;
    }
    case 'returnToPattern': {
      for (const id of cmd.ids) {
        const c = ctx.editable(id); if (!c) return;
        const { manualOverride: _m, patternBase: _pb, conflict: _c, ...rest } = c;
        ctx.comps()[id] = { ...(rest as Component), rev: c.rev + 1 };
        // force the owning array / measurements to re-apply
        if (c.generatedBy && p.arrays[c.generatedBy.arrayId]) p.arrays = { ...p.arrays, [c.generatedBy.arrayId]: { ...p.arrays[c.generatedBy.arrayId]! } };
        for (const m of Object.values(p.measurements)) if (m.bindings.some((b) => b.target === 'component' && b.id === id)) applyMeasurementBindings(ctx, m);
      }
      return;
    }
    case 'addOp': {
      for (const id of cmd.ids) {
        const c = ctx.editable(id); if (!c) return;
        const r = addOpTo(ctx, c, cmd.op); if (!r) return;
        ctx.put(r.comp);
      }
      return;
    }
    case 'updateOp': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const i = c.ops.findIndex((o) => o.id === cmd.opId); if (i < 0) return ctx.fail('That cut no longer exists.');
      let op = { ...c.ops[i]!, ...cmd.patch } as MachiningOp;
      const r = resolveOp(p, c, op); if ('error' in r) return ctx.fail(r.error);
      op = r;
      const ops = c.ops.map((o, j) => (j === i ? op : o));
      if (op.enabled) { const res = evaluate(c.stock, ops); const err = res.errors.find((e) => e.opId === op.id); if (err) return ctx.fail(`${c.name}: ${err.message}`); }
      ctx.put({ ...c, ops });
      return;
    }
    case 'removeOp': {
      const c = ctx.editable(cmd.id); if (!c) return;
      ctx.put({ ...c, ops: c.ops.filter((o) => o.id !== cmd.opId) });
      return;
    }
    case 'moveOp': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const i = c.ops.findIndex((o) => o.id === cmd.opId), j = i + cmd.direction;
      if (i < 0 || j < 0 || j >= c.ops.length) return;
      const ops = [...c.ops]; [ops[i], ops[j]] = [ops[j]!, ops[i]!];
      ctx.put({ ...c, ops });
      return;
    }
    case 'cutToReference': {
      if (!p.references[cmd.refId]) return ctx.fail('Pick a layout line or plane to cut against.');
      detachPatterns(cmd.ids);
      for (const id of cmd.ids) {
        const c = ctx.editable(id); if (!c) return;
        const keepSide = cmd.keep === undefined || cmd.keep === 'auto' ? sideOfReference(p, c, cmd.refId, cmd.index) : cmd.keep;
        const r = addOpTo(ctx, c, { type: 'plane', point: [0, 0, 0], normal: [1, 0, 0], ref: { refId: cmd.refId, ...(cmd.index !== undefined ? { index: cmd.index } : {}) }, keepSide });
        if (!r) return;
        ctx.put(r.comp);
      }
      return;
    }
    case 'trimToBoundary': {
      const res = resolveRef(p, cmd.refId);
      if (res.kind !== 'circle' && res.kind !== 'polygon') return ctx.fail('Pick a circle, rectangle or polygon boundary to trim against.');
      detachPatterns(cmd.ids);
      let trimmed = 0, untouched = 0, removed = 0, split = 0;
      for (const id of cmd.ids) {
        const c = p.components[id]; if (!c) continue;
        if (c.locked) { ctx.report.warnings.push(`${c.name} is locked and was not trimmed.`); continue; }
        let op = { type: 'boundary', id: ctx.id('op'), enabled: true, keep: cmd.keep, ref: { refId: cmd.refId }, shape: { kind: 'circle', center: [0, 0, 0], axis: [0, 0, 1], radius: 1 } } as MachiningOp;
        const r = resolveOp(p, c, op); if ('error' in r) return ctx.fail(r.error);
        op = r;
        const ops = [...c.ops, op];
        const ev = evaluate(c.stock, ops);
        if (ev.errors.some((e) => e.opId === op.id)) {
          removed++;
          if (cmd.deleteRemoved) {
            const arr = c.generatedBy ? p.arrays[c.generatedBy.arrayId] : undefined; // a removed pattern copy must not grow back
            if (arr) p.arrays = { ...p.arrays, [arr.id]: { ...arr, excluded: [...(arr.excluded ?? []), id] } };
            delete ctx.comps()[id]; ctx.report.removed.push(id);
          }
          else ctx.report.warnings.push(`${c.name} lies entirely on the waste side of the boundary and was left uncut.`);
          continue;
        }
        if (ev.noEffect.includes(op.id)) { untouched++; continue; }
        if (ev.pieces > 1) {
          const centers = pieceCenters(c.stock, ops);
          centers.forEach((near, i) => {
            const pieceOps = [...ops, { type: 'keepPiece', id: ctx.id('op'), enabled: true, near } as MachiningOp];
            if (i === 0) ctx.put({ ...c, ops: pieceOps });
            else {
              const nid = ctx.id('c');
              const { generatedBy: _g, manualOverride: _m, patternBase: _pb, between: _b, anchor: _an, ...rest } = c;
              ctx.comps()[nid] = { ...(rest as Component), id: nid, name: `${c.name} (piece ${i + 1})`, origin: 'manual', splitFrom: c.id, ops: pieceOps.map((o) => ({ ...o, id: ctx.id('op') })), rev: 1 };
              ctx.report.created.push(nid);
            }
          });
          split++; trimmed++;
          continue;
        }
        ctx.put({ ...c, ops }); trimmed++;
      }
      ctx.report.warnings.push(`Trimmed ${trimmed} piece${trimmed === 1 ? '' : 's'}${split ? ` (${split} divided into separate pieces)` : ''}${untouched ? `; ${untouched} did not reach the boundary` : ''}${removed ? `; ${removed} entirely on the waste side${cmd.deleteRemoved ? ' (removed)' : ''}` : ''}.`);
      return;
    }
    case 'split': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const miter = cmd.miter ?? 0, bevel = cmd.bevel ?? 0;
      const first = addOpTo(ctx, c, { type: 'crosscut', end: 'end', at: cmd.at, miter, bevel, measuredAt: 'center' }); if (!first) return;
      const nid = ctx.id('c');
      const { generatedBy: _g, manualOverride: _m, patternBase: _pb, between: _b, anchor: _an, ...rest } = c;
      const second = addOpTo(ctx, { ...(rest as Component), id: nid, ops: c.ops.map((o) => ({ ...o, id: ctx.id('op') })) }, { type: 'crosscut', end: 'start', at: cmd.at, miter: -miter, bevel: -bevel, measuredAt: 'center' });
      if (!second) return;
      ctx.put({ ...first.comp, name: `${c.name} (A)` });
      ctx.comps()[nid] = { ...second.comp, name: `${c.name} (B)`, origin: 'manual', splitFrom: c.id, rev: 1 };
      ctx.report.created.push(nid);
      ctx.report.warnings.push('Saw kerf is not deducted: both pieces meet exactly at the cut line.');
      return;
    }
    case 'splitPieces': {
      const c = ctx.editable(cmd.id); if (!c) return;
      const centers = pieceCenters(c.stock, c.ops);
      if (centers.length < 2) return ctx.fail('This piece is still in one piece.');
      centers.forEach((near, i) => {
        if (i === 0) { ctx.put({ ...c, ops: [...c.ops, { type: 'keepPiece', id: ctx.id('op'), enabled: true, near }] }); return; }
        const nid = ctx.id('c');
        const { generatedBy: _g, manualOverride: _m, patternBase: _pb, between: _b, anchor: _an, ...rest } = c;
        ctx.comps()[nid] = { ...(rest as Component), id: nid, name: `${c.name} (piece ${i + 1})`, origin: 'manual', splitFrom: c.id, ops: [...c.ops.map((o) => ({ ...o, id: ctx.id('op') })), { type: 'keepPiece', id: ctx.id('op'), enabled: true, near }], rev: 1 };
        ctx.report.created.push(nid);
      });
      return;
    }
    case 'addReference': {
      const id = ctx.id('r');
      const typeNames: Record<Reference['type'], string> = { point: 'Point', line: 'Line', rect: 'Rectangle', circle: 'Circle', arc: 'Arc', polygon: 'Polygon', ngon: 'Segmented perimeter', offset: 'Offset boundary', radial: 'Radial lines', plane: 'Reference plane', elevation: 'Elevation' };
      const ref = { ...cmd.ref, id, name: cmd.ref.name ?? `${cmd.ref.type === 'line' && cmd.ref.centerline ? 'Centerline' : typeNames[cmd.ref.type]} ${Object.keys(p.references).length + 1}` } as Reference;
      for (const d of refDependencies(ref)) if (!p.references[d]) return ctx.fail('The shape this reference is based on no longer exists.');
      const test = { references: { ...p.references, [id]: ref } };
      const res = resolveRef(test, id);
      if (res.kind === 'error') return ctx.fail(res.message);
      p.references = test.references;
      ctx.report.createdRefs.push(id);
      return;
    }
    case 'updateReference': {
      const r = p.references[cmd.id]; if (!r) return ctx.fail('That reference no longer exists.');
      let n = r;
      for (const [k, val] of Object.entries(cmd.patch)) n = setPath(n, k, val);
      const test = { references: { ...p.references, [cmd.id]: n } };
      const res = resolveRef(test, cmd.id);
      if (res.kind === 'error') return ctx.fail(res.message);
      for (const other of Object.keys(test.references)) { const rr = resolveRef(test, other); if (rr.kind === 'error') return ctx.fail(`${test.references[other]!.name}: ${rr.message}`); }
      p.references = test.references;
      return;
    }
    case 'deleteReference': {
      if (!p.references[cmd.id]) return;
      const users = Object.values(p.references).filter((r) => refDependencies(r).includes(cmd.id));
      if (users.length) return ctx.fail(`Other layout geometry is based on this: ${users.map((u) => u.name).join(', ')}. Delete those first.`);
      p.references = { ...p.references }; delete p.references[cmd.id];
      // cuts and spans that followed it keep their last shape but stop following
      let detached = 0;
      for (const c of Object.values(p.components)) {
        const usesOp = c.ops.some((o) => (o.type === 'plane' || o.type === 'boundary') && o.ref?.refId === cmd.id);
        const usesSpan = (c.between && (c.between.a.refId === cmd.id || c.between.b.refId === cmd.id)) || c.anchor?.ref.refId === cmd.id;
        if (!usesOp && !usesSpan) continue;
        const { between, anchor, ...rest } = c;
        const n: Component = { ...(usesSpan ? (rest as Component) : c), ops: c.ops.map((o) => { if ((o.type === 'plane' || o.type === 'boundary') && o.ref?.refId === cmd.id) { const { ref: _r, ...r2 } = o; return r2 as MachiningOp; } return o; }), rev: c.rev + 1 };
        void between; void anchor;
        ctx.comps()[c.id] = n; detached++;
      }
      for (const m of Object.values(p.measurements)) if (m.bindings.some((b) => b.target === 'reference' && b.id === cmd.id)) p.measurements = { ...p.measurements, [m.id]: { ...m, bindings: m.bindings.filter((b) => !(b.target === 'reference' && b.id === cmd.id)) } };
      for (const a of Object.values(p.arrays)) if (a.centerRef === cmd.id || a.countFromRef === cmd.id) { const { centerRef: _c, countFromRef: _n, ...rest } = a; p.arrays = { ...p.arrays, [a.id]: { ...rest, ...(a.centerRef !== cmd.id && a.centerRef ? { centerRef: a.centerRef } : {}), ...(a.countFromRef !== cmd.id && a.countFromRef ? { countFromRef: a.countFromRef } : {}) } }; }
      if (detached) ctx.report.warnings.push(`${detached} piece${detached === 1 ? '' : 's'} kept their current shape but no longer follow the deleted layout geometry.`);
      return;
    }
    case 'createArray': {
      const a = cmd.array;
      if (a.sourceIds.length === 0) return ctx.fail('Select the piece(s) to repeat.');
      for (const s of a.sourceIds) if (!p.components[s]) return ctx.fail('A selected piece no longer exists.');
      if (a.type === 'linear' && (!a.step || v.len(a.step) < 1e-9)) return ctx.fail('Enter a spacing greater than zero.');
      if (a.count < 2 && !a.countFromRef) return ctx.fail('A pattern needs a total of at least 2.');
      if (a.count > 2000) return ctx.fail('That is more than 2,000 copies. Check the count.');
      const id = ctx.id('a');
      p.arrays = { ...p.arrays, [id]: { ...a, id, name: a.name ?? `${a.type === 'linear' ? 'Row' : 'Radial'} pattern ${Object.keys(p.arrays).length + 1}` } };
      ctx.report.createdRefs.push(id);
      return;
    }
    case 'updateArray': {
      const a = p.arrays[cmd.id]; if (!a) return ctx.fail('That pattern no longer exists.');
      const n = { ...a, ...cmd.patch };
      if (n.count < 1 || n.count > 2000) return ctx.fail('Pattern count must be between 1 and 2,000.');
      p.arrays = { ...p.arrays, [a.id]: n };
      return;
    }
    case 'deleteArray': {
      const a = p.arrays[cmd.id]; if (!a) return;
      p.arrays = { ...p.arrays }; delete p.arrays[cmd.id];
      if (!cmd.keepCopies) for (const c of Object.values(p.components)) if (c.generatedBy?.arrayId === a.id && !c.locked && !c.manualOverride) { delete ctx.comps()[c.id]; ctx.report.removed.push(c.id); }
      return;
    }
    case 'addMeasurement': {
      const id = ctx.id('m');
      const m: Measurement = { ...cmd.measurement, id, bindings: cmd.measurement.bindings ?? [] };
      p.measurements = { ...p.measurements, [id]: m };
      ctx.report.createdRefs.push(id);
      return;
    }
    case 'updateMeasurement': {
      const m = p.measurements[cmd.id]; if (!m) return ctx.fail('That measurement no longer exists.');
      const n = { ...m, ...cmd.patch };
      p.measurements = { ...p.measurements, [m.id]: n };
      if (n.value !== m.value || cmd.patch.bindings) applyMeasurementBindings(ctx, n);
      return;
    }
    case 'deleteMeasurement': { p.measurements = { ...p.measurements }; delete p.measurements[cmd.id]; return; }
    case 'pinMeasure': {
      const anchors = cmd.anchors.map((a) => { const c = a.componentId ? p.components[a.componentId] : undefined; return c ? { ...a, local: toLocal(c.placement, a.point) } : a; });
      p.pinned = [...p.pinned, { id: ctx.id('pm'), kind: cmd.kind, anchors, ...(cmd.label ? { label: cmd.label } : {}) }];
      return;
    }
    case 'unpinMeasure': { p.pinned = p.pinned.filter((m) => m.id !== cmd.id); return; }
    case 'setLayerState': { p.layers = p.layers.map((l) => (l.id === cmd.layerId ? { ...l, state: cmd.state } : l)); return; }
    case 'addLayer': { p.layers = [...p.layers, { id: ctx.id('layer'), name: cmd.name, state: 'visible', color: '#777777' }]; return; }
    case 'updateSettings': { p.settings = { ...p.settings, ...cmd.patch }; return; }
    case 'renameProject': { p.name = cmd.name; if (cmd.description !== undefined) p.description = cmd.description; return; }
    case 'saveCamera': { p.cameras = [...p.cameras, { ...cmd.camera, id: ctx.id('cam') }]; return; }
    case 'deleteCamera': { p.cameras = p.cameras.filter((c) => c.id !== cmd.id); return; }
    case 'markIntentional': {
      const key = [cmd.a, cmd.b].sort().join('|');
      p.intentionalIntersections = cmd.intentional ? [...new Set([...p.intentionalIntersections, key])] : p.intentionalIntersections.filter((k) => k !== key);
      return;
    }
  }
}

/** Current world position of a pinned-measurement anchor (follows its piece or layout point). */
export function anchorPoint(p: Project, a: Anchor): Vec3 {
  if (a.componentId && a.local) { const c = p.components[a.componentId]; if (c) return toWorld(c.placement, a.local); }
  if (a.ref) { const pt = resolvePointRef(p, a.ref); if (pt) return pt; }
  return a.point;
}
