/**
 * The assistance rules: pure functions from application state to an explanation. They look only at what an
 * operation itself depends on (the selection, the pieces in it, their layers), so they cost a few lookups and can
 * be asked again on every relevant change. No rule reads the screen; nothing here imports React or the viewport.
 */
import { crosscutPlane } from '../core/geometry/machining';
import { resolveRef } from '../core/geometry/reference';
import { patternsBrokenBy } from '../core/commands/commands';
import type { Component, Project, Reference } from '../core/model/types';
import type { ToolId } from '../state/store';
import { OPS, opSpec, type OpId } from './ops';
import type { Fix, Guidance, World } from './types';

export const q = (name: string) => `“${name}”`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "“A”", "“A” and “B”", "“A”, “B” and 3 more". */
export function listNames(p: Project, ids: string[], max = 2): string {
  const names = ids.map((id) => p.components[id]?.name).filter((x): x is string => !!x).map(q);
  if (names.length <= max) return names.join(' and ');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}
const live = (w: World) => w.selection.filter((id) => w.project.components[id]);

// ───────────────────────── is it in the drawing? ─────────────────────────
export type HiddenBy = 'layer' | 'hidden' | 'isolated' | 'framing' | null;
/** Why a piece is not drawn, or null if it is. The same conditions, in the same order, as the viewport's own. */
export function hiddenBy(w: Pick<World, 'project' | 'isolate' | 'displayMode'>, c: Component): HiddenBy {
  if (c.hidden) return 'hidden';
  if (w.project.layers.find((l) => l.id === c.layer)?.state === 'hidden') return 'layer';
  if ((w.isolate?.layer && c.layer !== w.isolate.layer) || (w.isolate?.ids && !w.isolate.ids.includes(c.id))) return 'isolated';
  if (w.displayMode === 'framing' && (c.layer === 'decking' || c.layer === 'railing' || c.kind === 'decking')) return 'framing';
  return null;
}
/** Explain why these pieces cannot be seen, and offer to show them. Null when at least one of them is drawn. */
export function notDrawn(w: World, ids: string[]): Guidance | null {
  const cs = ids.map((id) => w.project.components[id]).filter((c): c is Component => !!c);
  if (!cs.length) return null;
  const why = cs.map((c) => hiddenBy(w, c));
  if (why.some((x) => x === null)) return null;
  const c = cs[0]!, one = cs.length === 1, name = one ? q(c.name) : `These ${cs.length} pieces`, is = one ? 'is' : 'are';
  const base = { severity: 'block' as const, pieces: ids };
  switch (why[0]) {
    case 'layer': {
      const layer = w.project.layers.find((l) => l.id === c.layer)!;
      return { ...base, id: 'seen:layer', title: `${name} ${is} on the hidden ${layer.name} layer.`, text: 'It is still in the project; it is just not being drawn. Show the layer to see it and click it.', fixes: [{ do: 'showLayer', layerId: layer.id, label: `Show the ${layer.name} layer` }, { do: 'openProject', tab: 'layers', label: 'Open the layer list' }] };
    }
    case 'hidden': return { ...base, id: 'seen:hidden', title: `${name} ${is} hidden.`, text: 'It was hidden with the Hide button. It is still in the project and in the lists.', fixes: [{ do: 'showPieces', ids, label: one ? 'Show it again' : 'Show them again' }] };
    case 'isolated': return { ...base, id: 'seen:isolated', title: `${name} ${is} out of sight because only some pieces are being shown.`, text: 'Isolate, or “Only” on a layer, is switched on. Everything else is still in the project.', fixes: [{ do: 'showAll', label: 'Show everything' }] };
    default: return { ...base, id: 'seen:framing', title: `${name} ${is} left out of the Framing view.`, text: 'The Framing view hides decking and railings so the frame can be seen.', fixes: [{ do: 'shaded', label: 'Show all pieces' }] };
  }
}

// ───────────────────────── is the right thing selected? ─────────────────────────
/** What stops `op` right now, or null if it can go ahead. Buttons use this for their availability, notes for their words. */
export function blocker(op: OpId, w: World): Guidance | null {
  const s = opSpec(op), sel = live(w), n = sel.length, p = w.project;
  if (n < s.min) {
    if (!Object.keys(p.components).length) return { id: `${op}:empty`, severity: 'block', title: 'There are no pieces yet.', text: `${s.name} works on lumber that is already in the drawing. Add a piece first.`, fixes: [{ do: 'tool', tool: 'add-lumber', label: 'Add lumber' }] };
    if (n === 0) {
      const last = (w.last ?? []).filter((id) => p.components[id] && !hiddenBy(w, p.components[id]!));
      const fixes: Fix[] = [];
      if (last.length >= s.min && last.length <= (s.max ?? Infinity)) fixes.push({ do: 'select', ids: last, label: last.length === 1 ? `Select ${q(p.components[last[0]!]!.name)} again` : `Select the same ${last.length} pieces again` });
      fixes.push({ do: 'openProject', tab: 'parts', label: 'Choose from the Parts list' });
      return { id: `${op}:none`, severity: 'block', title: s.ask, text: s.how, fixes };
    }
    const more = s.min - n;
    return { id: `${op}:few`, severity: 'block', title: s.ask, text: `You have ${plural(n, 'piece')} selected. Hold Shift and click ${more === 1 ? 'one more' : `${more} more`}.${op === 'distribute' ? ` ${s.how}` : ''}`, fixes: [{ do: 'openProject', tab: 'parts', label: 'Choose from the Parts list' }] };
  }
  if (s.max && n > s.max) {
    const keep = sel[n - 1]!;
    return { id: `${op}:many`, severity: 'block', title: s.ask, text: `You have ${n} pieces selected. ${s.tooMany ?? `${s.name} works on ${plural(s.max, 'piece')} at a time.`}`, fixes: [{ do: 'select', ids: [keep], label: `Keep only ${q(p.components[keep]!.name)}` }, { do: 'clear', label: 'Clear the selection' }] };
  }
  if (s.assembly && !sel.some((id) => p.components[id]!.assemblyId)) return { id: `${op}:loose`, severity: 'block', title: s.ask, text: 'The current selection does not belong to a group, so there is nothing to take apart.', fixes: [{ do: 'openProject', tab: 'parts', label: 'Find a group in the Parts list' }] };
  if (s.edits) {
    const locked = (s.lastMayBeLocked ? sel.slice(0, -1) : sel).filter((id) => p.components[id]!.locked);
    if (locked.length) return lockedNote(op, w, locked, sel);
  }
  return null;
}
function lockedNote(op: OpId, w: World, locked: string[], sel: string[]): Guidance {
  const s = opSpec(op), one = locked.length === 1, free = sel.filter((id) => !w.project.components[id]!.locked);
  const verb = op === 'act-delete' ? 'deleted' : op === 'props' ? 'moved, resized or cut' : 'changed';
  const fixes: Fix[] = [{ do: 'unlock', ids: locked, label: one ? 'Unlock it' : `Unlock ${locked.length} pieces` }];
  if (free.length >= s.min && free.length <= (s.max ?? Infinity)) fixes.push({ do: 'select', ids: free, label: one ? 'Leave it out' : 'Leave them out' });
  if (sel.length === 1) fixes.push({ do: 'highlight', control: 'prop-lock', label: 'Show the Lock button' });
  return { id: `${op}:locked`, severity: 'block', title: `${listNames(w.project, locked)} ${one ? 'is' : 'are'} locked.`, text: `A locked piece cannot be ${verb} by accident. Unlock ${one ? 'it' : 'them'} first if you mean to change ${one ? 'it' : 'them'}.`, fixes, pieces: locked };
}

/** Things that will happen, said before they do. Never blocks. */
export function cautions(op: OpId, w: World): Guidance[] {
  const out: Guidance[] = [], sel = live(w), p = w.project;
  if (!sel.length) return out;
  if (op === 'cut-ref' || op === 'cut-boundary') {
    const broken = patternsBrokenBy(p, sel);
    if (broken.length) out.push({ id: `${op}:breaks-pattern`, severity: 'warn', title: `This will break ${broken.length === 1 ? `the pattern ${q(broken[0]!.name)}` : `${broken.length} patterns`} apart.`, text: 'Each board is cut where it lies, so the copies can no longer be exact repeats of their original. They become separate boards. Changing the count or spacing of the pattern afterwards is not possible; Undo puts it back.', fixes: [] });
  }
  if (OPS[op] && opSpec(op).skipsLocked) {
    const locked = sel.filter((id) => p.components[id]!.locked);
    if (locked.length) out.push({ id: `${op}:skips-locked`, severity: 'warn', title: `${plural(locked.length, 'locked board')} will be left as ${locked.length === 1 ? 'it is' : 'they are'}.`, text: `${listNames(p, locked)} ${locked.length === 1 ? 'is' : 'are'} locked, so only the other ${sel.length - locked.length} can be trimmed.`, fixes: [{ do: 'unlock', ids: locked, label: locked.length === 1 ? 'Unlock it' : 'Unlock them' }], pieces: locked });
  }
  // changing a copy by hand takes it out of step with its pattern
  if (opSpec(op).edits && op !== 'act-delete' && op !== 'cut-ref' && sel.length === 1) {
    const note = patternCopy(w, sel[0]!); if (note) out.push(note);
  }
  const unseen = notDrawn(w, sel);
  if (unseen) out.push({ ...unseen, severity: 'warn' });
  return out;
}
/** A pattern copy: what editing it means, and where the original is. */
export function patternCopy(w: World, id: string): Guidance | null {
  const p = w.project, c = p.components[id], a = c?.generatedBy ? p.arrays[c.generatedBy.arrayId] : undefined;
  if (!c || !a || c.manualOverride) return null;
  const src = p.components[c.generatedBy!.sourceId];
  return { id: 'pattern:copy', severity: 'info', title: `${q(c.name)} is a copy in ${q(a.name)}.`, text: 'Change it here and it stops following the pattern; the others stay as they are. To change them all, change the original instead.', fixes: src ? [{ do: 'select', ids: [src.id], label: `Select the original, ${q(src.name)}` }] : [] };
}

// ───────────────────────── is there a layout line to work from? ─────────────────────────
type RefType = Reference['type'];
const CREATE: Record<string, { tool: ToolId; label: string }> = {
  circle: { tool: 'ref-circle', label: 'Create a circle' }, line: { tool: 'ref-line', label: 'Create a line' }, rect: { tool: 'ref-rect', label: 'Create a rectangle' },
};
export interface RefNeed {
  /** Kinds of layout geometry that can be used. */
  types: RefType[];
  /** The field's caption. */
  field: string;
  /** `data-testid` of the field. */
  control: string;
  /** "Offset line needs an existing circle or closed outline to measure from." */
  why: string;
  /** What to offer to draw, best first. */
  make: ('circle' | 'line' | 'rect')[];
  /** The tool to come back to. */
  tool: ToolId;
  /** Why other kinds will not do, if some are present. */
  others?: string;
}
/** What to say while a required layout reference has not been chosen. */
export function refNeeded(p: Project, value: string, need: RefNeed): Guidance | null {
  if (value && p.references[value]) return null;
  const all = Object.values(p.references), can = all.filter((r) => need.types.includes(r.type));
  if (can.length) return { id: `${need.tool}:choose-ref`, severity: 'block', title: `Choose ${need.field === 'Boundary' ? 'the boundary' : need.field === 'Line' || need.field === 'Cut along' ? 'a layout line' : `“${need.field}”`} first.`, text: can.length === 1 ? `Pick ${q(can[0]!.name)} in the list above, or click its label in the drawing.` : `Pick one from the list above, or click its label in the drawing. ${can.length} can be used.`, fixes: [{ do: 'field', id: need.control, label: 'Show me the choices' }] };
  const make = need.make.map((k): Fix => ({ do: 'tool', tool: CREATE[k]!.tool, from: need.tool, label: CREATE[k]!.label }));
  const first = need.make[0]!;
  return { id: `${need.tool}:no-ref`, severity: 'block', title: `Create a ${first === 'rect' ? 'rectangle' : first} first.`, text: `${need.why}${all.length && need.others ? ` ${need.others}` : ''}`, fixes: make };
}
/** Would this layout geometry work? Asks the same resolver the command uses. */
export function draftProblem(p: Project, draft: Record<string, unknown>): string | null {
  try {
    const id = '__draft__';
    const r = resolveRef({ references: { ...p.references, [id]: { ...(draft as unknown as Reference), id, name: 'New' } } }, id);
    return r.kind === 'error' ? r.message : null;
  } catch { return null; }
}

// ───────────────────────── are the numbers usable? ─────────────────────────
const bad = (id: string, title: string, text: string, field?: string): Guidance => ({ id, severity: 'block', title, text, fixes: field ? [{ do: 'field', id: field, label: 'Go to that box' }] : [] });
export const rules = {
  zeroStep: (step: readonly number[], field: string) => (Math.hypot(...step) < 1e-9 ? bad('linear-array:step', 'Enter a spacing greater than zero.', 'All three spacing boxes are zero, so every copy would land on top of the original. Fill in at least one, for example 5-3/4" in the second box.', field) : null),
  zeroMove: (d: readonly number[], field: string) => (Math.hypot(...d) < 1e-9 ? bad('move:zero', 'Enter how far to move it.', 'All three distance boxes are zero, so the piece would stay where it is.', field) : null),
  bothPoints: (a: unknown, b: unknown): Guidance | null => (a && b ? null : { id: 'between:points', severity: 'block', title: a ? 'Pick the second point.' : 'Pick the two points to fit between.', text: a ? 'The first point is set. The piece runs from there to the second point.' : 'Press First point and click in the drawing, then do the same for Second point.', fixes: [{ do: 'press', id: a ? 'between-b' : 'between-a', label: a ? 'Pick the second point now' : 'Pick the first point now' }] }),
  measurePoints: (have: number, need: number): Guidance | null => (have >= need ? null : { id: 'measure:points', severity: 'block', title: have === 0 ? `Click ${need === 2 ? 'two' : 'three'} points first.` : `Click ${need - have === 1 ? 'one more point' : `${need - have} more points`} first.`, text: 'Click corners, edges or layout lines in the drawing. The measurement can be pinned once it is complete.', fixes: [] }),
};
/** A crosscut position checked against the board, before the command is tried. */
export function crosscutProblem(c: Component, o: { end: 'start' | 'end'; at: number; miter: number; bevel: number; measuredAt: 'long' | 'short' | 'center' }, fmt: (x: number) => string): Guidance | null {
  let k: { longX: number; shortX: number };
  try { k = crosscutPlane(c.stock, { type: 'crosscut', id: 'p', enabled: true, ...o }); } catch { return null; }
  const L = c.stock.length, lo = Math.min(k.longX, k.shortX), hi = Math.max(k.longX, k.shortX);
  const field = { do: 'field', id: 'cut-at', label: 'Go to “Cut at”' } as const;
  if (o.end === 'end' ? hi <= 1e-9 : lo >= L - 1e-9) return { id: 'cut-cross:all', severity: 'block', title: 'That would cut away the whole board.', text: `“Cut at” is measured from the board’s start end. Enter a length between 0 and ${fmt(L)}.`, fixes: [field] };
  if (o.end === 'end' ? lo >= L - 1e-9 : hi <= 1e-9) return { id: 'cut-cross:miss', severity: 'warn', title: 'The cut misses the board, so nothing would be removed.', text: `${q(c.name)} is ${fmt(L)} long and “Cut at” is measured from its start end. Enter a length between 0 and ${fmt(L)}.`, fixes: [field] };
  return null;
}
/** A split has to land inside the board. */
export function splitProblem(c: Component, at: number, fmt: (x: number) => string): Guidance | null {
  if (at > 1e-9 && at < c.stock.length - 1e-9) return null;
  return bad('cut-split:outside', 'The cut has to land on the board.', `${q(c.name)} is ${fmt(c.stock.length)} long. Enter a length between 0 and ${fmt(c.stock.length)}, measured from its start end.`, 'split-at');
}
/** A rip has to leave something and remove something. */
export function ripProblem(c: Component, axis: 'width' | 'thickness', keep: number, fmt: (x: number) => string): Guidance | null {
  const full = axis === 'width' ? c.stock.width : c.stock.thickness;
  if (keep < full - 1e-9) return null;
  return { id: 'cut-rip:miss', severity: 'warn', title: 'There is nothing to rip off.', text: `${q(c.name)} is ${fmt(full)} ${axis === 'width' ? 'wide' : 'thick'}. Enter a size smaller than that to keep.`, fixes: [{ do: 'field', id: 'rip-keep', label: 'Go to “Keep”' }] };
}
/** An entry that could not be read is still in one of the form's boxes. */
export function badEntry(label: string, error: string, field: string): Guidance {
  return { id: `entry:${field}`, severity: 'block', title: `Check the ${q(label)} box.`, text: `${error.replace(/\.?$/, '.')} What you typed is still there; correct it and press Enter.`, fixes: [{ do: 'field', id: field, label: 'Go to that box' }] };
}
