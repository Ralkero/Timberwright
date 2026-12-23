/** Small shared helpers for writing lessons: targets, predicates over real state, and demonstration actions. */
import type { StepLabel } from '../../annotate/types';
import { worldAabb } from '../../core/geometry/bounds';
import { keyPoints, resolveRef } from '../../core/geometry/reference';
import { evaluate, kernelReady } from '../../core/geometry/solid';
import type { Vec3 } from '../../core/math';
import type { Component, Reference } from '../../core/model/types';
import { parseLength } from '../../core/units/length';
import type { ViewPreset } from '../../render/viewport';
import { useApp } from '../../state/store';
import { reducedMotion } from '../engine';
import type { CameraPose, Ctx, Step, Target } from '../types';

// ── targets ──
export const U = (id: string | ((c: Ctx) => string)): Target => ({ ui: id });
export const P = (...names: string[]): Target => ({ pieces: (c) => names.map((n) => c.named(n)?.id).filter((x): x is string => !!x) });
export const PM = (key: string): Target => ({ pieces: (c) => { const v = c.memo[key]; return Array.isArray(v) ? (v as string[]).filter((id) => c.project.components[id]) : typeof v === 'string' && c.project.components[v] ? [v] : []; } });
export const PTS = (fn: (c: Ctx) => Vec3[]): Target => ({ points: fn });
export const VIEW: Target = { area: 'viewport' };

// ── reading the real interface ──
export const el = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
export const attr = (id: string, name: string) => el(id)?.getAttribute(name) ?? null;
export const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;
/** The length a real box or readout currently shows, in inches (any equivalent way of writing it counts). */
export const lengthIn = (c: Ctx, id: string): number | null => { const t = c.text(id); if (t === null) return null; const r = parseLength(t.trim()); return r.ok ? r.inches : null; };
export const layerState = (c: Ctx, id: string) => c.project.layers.find((l) => l.id === id)?.state;
export const onlySel = (c: Ctx, name: string) => c.app.selection.length === 1 && c.project.components[c.app.selection[0]!]?.name === name;
export const selNames = (c: Ctx) => c.selected().map((p) => p.name);
export const refs = (c: Ctx, type?: Reference['type']) => Object.values(c.project.references).filter((r) => !type || r.type === type);
export const arrays = (c: Ctx, type?: 'linear' | 'radial') => Object.values(c.project.arrays).filter((a) => !type || a.type === type);
export const box = (p: Component) => worldAabb(p);

// ── which object an exercise is about ──
/**
 * The object an exercise asked for. It is the one accepted earlier under `key` if that still qualifies, or else one
 * made DURING this step that qualifies. Its id is then remembered under `key` for the rest of the lesson, so later
 * steps talk about the very object the learner was credited for — not "the first radial lines in the project".
 * Things that were already there when the step began (and were not accepted for it) can never satisfy it.
 */
export function accept<T extends { id: string }>(c: Ctx, key: string, list: T[], ok: (x: T) => boolean): T | undefined {
  const had = list.find((x) => x.id === c.memo[key]);
  if (had && ok(had)) return had;
  const made = list.filter((x) => c.isNew(x.id) && ok(x));
  const pick = made[made.length - 1]; // several that all qualify are interchangeable; keep the most recent
  if (pick) c.memo[key] = pick.id;
  return pick;
}
/** The object accepted under `key` earlier in the lesson, whatever has been done to it since. */
export const held = <T extends { id: string }>(c: Ctx, key: string, list: T[]): T | undefined => list.find((x) => x.id === c.memo[key]);
/** Everything of this sort made during the current step, oldest first: the learner's attempts at it. */
export const attempts = <T extends { id: string }>(c: Ctx, list: T[]): T[] => list.filter((x) => c.isNew(x.id));
/** Attempts made during this step that were not the one accepted: left-overs worth mentioning. */
export const leftovers = <T extends { id: string; name: string }>(c: Ctx, key: string, list: T[]): T[] => attempts(c, list).filter((x) => x.id !== c.memo[key]);
export const quote = (names: string[]) => names.map((n) => `“${n}”`).join(' and ');
/** Name of a layout line by id, as the lists and labels show it. */
export const refName = (c: Ctx, id: string | undefined | null) => (id && c.project.references[id]?.name) || 'nothing';
/** Centre a pattern swings around (from its layout reference when it has one). */
export function arrayCentre(c: Ctx, a: { center?: Vec3; centerRef?: string }): Vec3 | null {
  if (a.centerRef) { if (!c.project.references[a.centerRef]) return null; const r = resolveRef(c.project, a.centerRef); return r.kind === 'circle' || r.kind === 'polygon' ? r.center : r.kind === 'point' ? r.at : null; }
  return a.center ?? null;
}
/** Geometry check: the piece as actually cut by the solid kernel. */
export function cut(p: Component): { length: number; volume: number; full: number; ok: boolean } {
  const full = p.stock.shape === 'box' ? p.stock.length * p.stock.width * p.stock.thickness : Math.PI * (p.stock.width / 2) ** 2 * p.stock.length;
  if (!kernelReady()) return { length: p.stock.length, volume: full, full, ok: false };
  const r = evaluate(p.stock, p.ops);
  return { length: r.mesh ? r.max[0] - r.min[0] : p.stock.length, volume: r.mesh ? r.volume : full, full, ok: r.errors.length === 0 };
}
export const ops = <T extends Component['ops'][number]['type']>(p: Component | undefined, type: T) => (p?.ops ?? []).filter((o): o is Extract<Component['ops'][number], { type: T }> => o.type === type && o.enabled);

const DIRS: Record<Exclude<ViewPreset, 'framing'>, Vec3> = { overall: [-0.42, -1, 0.62], overhead: [0, 0, 1], front: [0, -1, 0], rear: [0, 1, 0], left: [-1, 0, 0], right: [1, 0, 0], underneath: [-0.3, -0.75, -0.6], isometric: [-1, -1, 0.82] };
/** Is the camera looking from (about) this named direction? Getting there by hand counts as well as the button. */
export function viewIs(c: Ctx, v: Exclude<ViewPreset, 'framing'>, tolDeg = 12): boolean {
  const d = c.cam.dir; if (!d) return false;
  const e = DIRS[v], l = Math.hypot(...e);
  const dot = (d[0] * e[0] + d[1] * e[1] + d[2] * e[2]) / l;
  return Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI <= tolDeg;
}
export function refPoints(c: Ctx, refId: string): Vec3[] {
  const r = resolveRef(c.project, refId);
  return r.kind === 'polygon' ? r.points : r.kind === 'segments' ? r.segments.flatMap(([a, b]) => [a, b]) : r.kind === 'circle' ? [r.center] : r.kind === 'point' ? [r.at] : [];
}

// ── putting the application in the state a step needs (safe to repeat) ──
export const tab = (name: string) => (c: Ctx) => { if (c.app.ribbon !== name) c.app.set({ ribbon: name }); };
export const panels = (c: Ctx) => { if (!c.app.leftOpen || !c.app.rightOpen) c.app.set({ leftOpen: true, rightOpen: true }); };
export const all = (...fns: ((c: Ctx) => void)[]) => (c: Ctx) => { for (const f of fns) f(c); };
export const selectTool = (c: Ctx) => { if (c.app.tool !== 'select' || c.app.pick) c.app.setTool('select'); };

// ── demonstrations: operate the real controls ──
export const tick = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
const usable = (e: HTMLElement | null): e is HTMLElement => !!e && !(e as HTMLButtonElement).disabled && e.getAttribute('aria-disabled') !== 'true' && !(e instanceof HTMLInputElement && e.readOnly);
/** A control that can be used. One that is about to appear (its ribbon tab or form has only just been opened) is given a moment. */
async function ready(id: string): Promise<HTMLElement | null> {
  for (let n = 0; n < 30; n++) { const e = el(id); if (usable(e)) return e; await new Promise<void>((r) => requestAnimationFrame(() => r())); }
  return null;
}
export async function press(id: string): Promise<boolean> { const e = await ready(id); if (!e) return false; e.click(); await tick(); return true; }
/** Agree to a change that Timberwright has put up for review (pieces changed by hand would be left as they are). */
export async function acceptReview() { await tick(); if (useApp.getState().pending) await press('pending-apply'); }
/** Type into a real box and press Enter, as a person would. */
export async function typeIn(id: string, text: string): Promise<boolean> {
  const i = (await ready(id)) as HTMLInputElement | null; if (!i) return false;
  i.focus({ preventScroll: true });
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, text);
  i.dispatchEvent(new Event('input', { bubbles: true }));
  await tick();
  i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await tick();
  return true;
}
export async function choose(id: string, value: string): Promise<boolean> {
  const s = (await ready(id)) as HTMLSelectElement | null; if (!s) return false;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(s, value);
  s.dispatchEvent(new Event('change', { bubbles: true }));
  await tick();
  return true;
}
export async function openTool(_c: Ctx, ribbon: string, tool: string) {
  if (useApp.getState().ribbon !== ribbon) await press(`tab-${ribbon.toLowerCase()}`);
  if (useApp.getState().tool !== tool) await press(`tool-${tool}`);
}
export const selectByName = (c: Ctx, ...names: string[]) => { c.app.select(names.map((n) => c.named(n)?.id).filter((x): x is string => !!x)); };
/** Give the active "click a point" request a point, exactly as a click in the view would. */
export async function pickAt(_c: Ctx, point: Vec3, extra: Record<string, unknown> = {}) {
  useApp.getState().pick?.onPick({ point, kind: 'corner', label: 'Corner', ...extra });
  await tick();
}
export function turnCamera(c: Ctx, deg: number, lift = 0) {
  const s = c.vp?.cameraState(); if (!s || !c.vp) return;
  const o: Vec3 = [s.position[0] - s.target[0], s.position[1] - s.target[1], s.position[2] - s.target[2]];
  const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  c.vp.moveCamera([s.target[0] + o[0] * ca - o[1] * sa, s.target[1] + o[0] * sa + o[1] * ca, s.target[2] + o[2] + lift], s.target, reducedMotion());
}
export const lookAt = (names: string[], dir?: Vec3) => (c: Ctx): CameraPose | null => c.vp?.framingFor(names.map((n) => c.named(n)?.id).filter((x): x is string => !!x), dir) ?? null;

/** Label points the learner is asked to click, in order. Clicking a label picks its point through the ordinary snapping. */
export const pickLabels = (pts: (c: Ctx) => Vec3[], names: [string, string?][]) => (c: Ctx): StepLabel[] =>
  pts(c).flatMap((p, i) => (names[i] ? [{ geo: { point: p }, label: names[i]![0], ...(names[i]![1] ? { note: names[i]![1]! } : {}), role: 'requested' as const, pick: true, n: i + 1, priority: 10 }] : []));

/** An informational step. */
export const info = (id: string, title: string, body: string, target?: Step['target'], extra: Partial<Step> = {}): Step => ({ id, kind: 'info', title, body, ...(target ? { target } : {}), ...extra });

/** Answer a "click a point" request with a layout point, exactly as a snapped click on it would. */
export async function pickRefPoint(c: Ctx, refId: string, index: number) {
  const pt = keyPoints(resolveRef(c.project, refId))[index]; if (!pt) return;
  await pickAt(c, pt, { kind: 'reference', label: 'End / corner of layout line', refPoint: { refId, index }, refId });
}
export const refPoint = (c: Ctx, refId: string, index: number): Vec3 | null => keyPoints(resolveRef(c.project, refId))[index] ?? null;
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
