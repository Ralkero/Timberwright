/**
 * Tutorial engine: a small state machine that walks a lesson's steps, watches the real application for the
 * requested result, and keeps progress. It observes — it never drives the construction model itself except
 * through a step's own `require` / `showMe`, which use the same store actions as the interface.
 *
 * Nothing here runs while no lesson is open: every listener is attached in `attach()` and released in `detach()`.
 */
import { create } from 'zustand';
import type { Vec3 } from '../core/math';
import { viewportRef } from '../render/viewport';
import { useApp, type AppState } from '../state/store';
import { enterPractice, isPracticing, leavePractice } from './sandbox';
import { registry } from '../annotate/store';
import { labelLayerRef } from '../annotate/layer';
import { clearSpot, spotPieces } from '../assist/store';
import type { Guidance } from '../assist/types';
import { piecesOf, recovery } from './needs';
import { shapeOf } from '../annotate/geometry';
import type { StepLabel } from '../annotate/types';
import type { Project } from '../core/model/types';
import type { Ctx, Lesson, LessonProgress, Step, StepResult, Target } from './types';

export type Screen = 'none' | 'welcome' | 'browser' | 'lesson' | 'complete';
interface Saved { progress: Record<string, LessonProgress>; introDismissed: boolean; last: string | null }
const KEY = 'timberwright.tutorial.v1';
let memoryStore: Saved | null = null; // used when the browser refuses local storage
function load(): Saved {
  try { const t = localStorage.getItem(KEY); if (t) { const s = JSON.parse(t) as Saved; if (s && typeof s === 'object' && s.progress) return { progress: s.progress, introDismissed: !!s.introDismissed, last: s.last ?? null }; } } catch { /* fall through */ }
  return memoryStore ?? { progress: {}, introDismissed: false, last: null };
}
function save(s: Saved) { memoryStore = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* kept in memory for this sitting */ } }

export interface TutorState {
  screen: Screen;
  lessonId: string | null;
  step: number;
  status: 'active' | 'done';
  /** How the current step was completed (set when status becomes 'done'). */
  result: StepResult | null;
  /** Short correction shown when the learner did something else. */
  note: string | null;
  tries: number;
  /** Something the exercise relies on is no longer in place, and how to put it back. Never affects completion. */
  assist: Guidance | null;
  /** A neutral remark about the learner's progress in this step (not an error). */
  coach: string | null;
  /** A demonstration is running or has run for this step. */
  assisted: boolean;
  /** A demonstration ran but the step's own check did not pass afterwards. It is never counted as completed. */
  demoFailed: boolean;
  /**
   * Repeating an earlier step puts the practice project back to before it, which undoes the later steps.
   * The learner is asked first; this holds what they asked for.
   */
  rewindAsk: null | 'reset' | 'demo';
  busy: boolean;
  /** "What's this?" mode. */
  help: boolean;
  progress: Record<string, LessonProgress>;
  introDismissed: boolean;
  last: string | null;
}
const saved = load();
export const useTutor = create<TutorState>(() => ({
  screen: 'none', lessonId: null, step: 0, status: 'active', result: null, note: null, coach: null, assist: null, tries: 0, assisted: false, demoFailed: false, rewindAsk: null, busy: false, help: false,
  progress: saved.progress, introDismissed: saved.introDismissed, last: saved.last,
}));
const persist = () => { const s = useTutor.getState(); save({ progress: s.progress, introDismissed: s.introDismissed, last: s.last }); };

let LESSONS: Lesson[] = [];
export function registerLessons(list: Lesson[]) { LESSONS = [...list].sort((a, b) => a.number - b.number); }
export const lessons = () => LESSONS;
export const lessonById = (id: string | null) => LESSONS.find((l) => l.id === id) ?? null;
export const currentLesson = () => lessonById(useTutor.getState().lessonId);
export const currentStep = (): Step | null => currentLesson()?.steps[useTutor.getState().step] ?? null;
export const targetsOf = (s: Step | null): Target[] => (!s?.target ? [] : Array.isArray(s.target) ? s.target : [s.target]);
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────────────────────── run-time (not reactive) ─────────────────────────
type Entry = Pick<AppState, 'history' | 'project' | 'selection' | 'selectedRef' | 'tool' | 'ribbon' | 'displayMode' | 'isolate' | 'bottomTab' | 'leftOpen' | 'rightOpen' | 'ortho' | 'section' | 'pending'> & { camera: Ctx['base']['camera'] };
/** The practice session exactly as it stood before an exercise began. Project data is immutable, so this is a handful of references, not a copy. */
type Checkpoint = Entry & { memo: Record<string, unknown>; aim?: string[] };
const rt = {
  base: null as Ctx['base'] | null,
  /** One checkpoint per step reached in this sitting of the lesson. */
  checkpoints: new Map<number, Checkpoint>(),
  /** The furthest step reached; repeating an earlier one undoes the later ones. */
  furthest: 0,
  settled: null as (() => void) | null,
  /** The project as it stood the moment the current step opened: what "made during this step" is measured against. */
  start: null as Project | null,
  clicked: new Set<string>(),
  typed: new Map<string, string>(),
  memo: {} as Record<string, unknown>,
  unsub: [] as (() => void)[],
  raf: 0, advance: 0, settle: 0, labelSig: '', framed: '', reframe: 0,
  token: 0,
};
const norm = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export function makeCtx(): Ctx {
  const app = useApp.getState();
  const vp = viewportRef.current;
  const base = rt.base ?? { project: app.project, selection: app.selection, camera: vp?.cameraState() ?? null, past: app.history.past.length, future: app.history.future.length, tool: app.tool, ribbon: app.ribbon };
  const now = vp?.cameraState() ?? null;
  let cam: Ctx['cam'] = { turnedDeg: 0, panned: 0, zoom: 1, dir: null, ortho: app.ortho };
  if (now) {
    const d1 = sub(now.position, now.target), dir = norm(d1);
    cam = { ...cam, dir };
    if (base.camera) {
      const d0 = sub(base.camera.position, base.camera.target), n0 = norm(d0);
      const dot = Math.max(-1, Math.min(1, n0[0] * dir[0] + n0[1] * dir[1] + n0[2] * dir[2]));
      const l0 = Math.hypot(...d0) || 1, l1 = Math.hypot(...d1) || 1;
      const zoom = now.ortho ? (base.camera.ortho ? (vp!.cameraState().zoom || 1) / ((base as { zoom0?: number }).zoom0 || 1) : 1) : l0 / l1;
      cam = { turnedDeg: (Math.acos(dot) * 180) / Math.PI, panned: Math.hypot(...sub(now.target, base.camera.target)), zoom, dir, ortho: app.ortho };
    }
  }
  const all = () => Object.values(app.project.components);
  return {
    app, project: app.project, vp, base, cam, memo: rt.memo,
    isNew: (id) => { const p0 = rt.start; return !!p0 && !(id in p0.references) && !(id in p0.arrays) && !(id in p0.components); },
    typed: (id) => rt.typed.get(id) ?? null,
    clicked: (id) => (typeof id === 'string' ? rt.clicked.has(id) : [...rt.clicked].some((c) => id.test(c))),
    text: (id) => { const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`); if (!el) return null; return el instanceof HTMLInputElement || el instanceof HTMLSelectElement ? el.value : (el.textContent ?? ''); },
    named: (name) => all().find((c) => c.name === name),
    pieces: (test) => (test ? all().filter(test) : all()),
    selected: () => app.selection.map((id) => app.project.components[id]).filter((c): c is NonNullable<typeof c> => !!c),
  };
}

function captureBase() {
  const app = useApp.getState(), vp = viewportRef.current;
  const camera = vp?.cameraState() ?? null;
  rt.base = { project: app.project, selection: app.selection, camera, past: app.history.past.length, future: app.history.future.length, tool: app.tool, ribbon: app.ribbon, ...(camera ? { zoom0: camera.zoom } : {}) } as Ctx['base'];
  rt.clicked.clear(); rt.typed.clear();
}
/** The pieces a step points at, as they are when it opens. */
function piecesAt(index: number): string[] { const s = currentLesson()?.steps[index]; return s ? piecesOf(s, makeCtx()) : []; }
/** For tests: what the recovery check says at this instant, even while a demonstration is running. */
export function recoveryNow(): Guidance | null {
  const s = currentStep(), cp = rt.checkpoints.get(useTutor.getState().step), c = makeCtx();
  return s?.done && cp && useTutor.getState().status === 'active' && !s.done(c) ? recovery(s, c, cp) : null;
}
/** Remember how things stand before the exercise. A checkpoint that already exists is kept: it is still the state before this step. */
function captureCheckpoint(index: number): boolean {
  if (rt.checkpoints.has(index)) return false;
  const s = useApp.getState();
  rt.checkpoints.set(index, { aim: piecesAt(index), memo: { ...rt.memo }, history: s.history, project: s.project, selection: s.selection, selectedRef: s.selectedRef, tool: s.tool, ribbon: s.ribbon, displayMode: s.displayMode, isolate: s.isolate, bottomTab: s.bottomTab, leftOpen: s.leftOpen, rightOpen: s.rightOpen, ortho: s.ortho, section: s.section, pending: s.pending, camera: viewportRef.current?.cameraState() ?? null });
  return true;
}
/** Put the practice session back to a checkpoint: project, layout, undo history, selection, tool, forms, view. Later checkpoints no longer apply. */
function restoreCheckpoint(index: number): boolean {
  const cp = rt.checkpoints.get(index); if (!cp) return false;
  const s = useApp.getState();
  s.pick?.onCancel?.();
  const { camera, memo, ...state } = cp;
  // a new form epoch throws away whatever was typed into the open tool's form (see ToolPanel)
  // (a change that was waiting for review when the step opened is waiting again: `pending` is part of the checkpoint)
  useApp.setState({ ...state, pick: null, highlight: [], snapLabel: '', formEpoch: s.formEpoch + 1 });
  rt.memo = { ...memo };
  if (camera) viewportRef.current?.setCamera(camera.position, camera.target);
  for (const k of [...rt.checkpoints.keys()]) if (k > index) rt.checkpoints.delete(k);
  rt.furthest = index;
  return true;
}
/** For tests and diagnostics: how many checkpoints are held. */
export const checkpointCount = () => rt.checkpoints.size;

function guideIds(step: Step | null, c: Ctx): string[] {
  const ids: string[] = [];
  for (const t of targetsOf(step)) if ('pieces' in t) { try { ids.push(...t.pieces(c)); } catch { /* target not available yet */ } }
  return ids;
}

/** Hand the step's labels to the label layer (only when they have changed). */
function stepLabels(step: Step, c: Ctx): StepLabel[] { try { return step.labels?.(c) ?? []; } catch { return []; } }
const listSig = (l: StepLabel[]) => (l.length ? JSON.stringify(l) : '');
function publishLabels(step: Step | null, c: Ctx) {
  const list = step ? stepLabels(step, c) : [];
  const mute = !!useTutor.getState().assist?.pieces?.length;
  const sig = list.length || mute ? JSON.stringify(list) + mute : '';
  if (sig === rt.labelSig) return;
  const later = rt.labelSig !== '' || !!rt.base;
  rt.labelSig = sig;
  registry.setTutorial(list.length || mute ? { labels: list, dimOthers: list.length > 0, mute } : null);
  // something new was labelled part-way through the step (a circle just added): make sure it can be seen
  if (later && !mute && step?.frame && list.length && listSig(list) !== rt.framed) reframeSoon(step);
  rt.framed = listSig(list);
}
function reframeSoon(step: Step) {
  const token = rt.token;
  clearTimeout(rt.reframe);
  rt.reframe = window.setTimeout(() => { if (token === rt.token && !useTutor.getState().busy && !useApp.getState().pick) frameLabels(step, reducedMotion(), true); }, 140);
}
/** Move the camera so everything the step labels sits in the part of the view the card leaves free. */
function frameLabels(step: Step, instant: boolean, onlyIfHidden = false): boolean {
  const vp = viewportRef.current; if (!vp || !step.frame) return false;
  const c = makeCtx();
  // everything named in the drawing right now: the step's own labels and whatever the open tool is showing
  const pts: Vec3[] = labelLayerRef.current?.points() ?? [];
  for (const l of stepLabels(step, c)) { let sh = null; try { sh = shapeOf(c.project, l.geo); } catch { sh = null; } if (!sh) continue; for (const p of sh.paths) pts.push(...p.pts); if (sh.dot) pts.push(sh.dot); }
  if (!pts.length) return false;
  const host = vp.host.getBoundingClientRect();
  const W = host.width, H = host.height;
  let free = { left: 0, top: 0, right: W, bottom: H };
  const card = document.querySelector('.tut-card')?.getBoundingClientRect();
  if (card) {
    const k = { left: card.left - host.left, top: card.top - host.top, right: card.right - host.left, bottom: card.bottom - host.top };
    if (k.right > 0 && k.left < W && k.bottom > 0 && k.top < H) {
      const opts = [{ left: 0, top: 0, right: Math.max(0, k.left), bottom: H }, { left: Math.min(W, k.right), top: 0, right: W, bottom: H }, { left: 0, top: 0, right: W, bottom: Math.max(0, k.top) }, { left: 0, top: Math.min(H, k.bottom), right: W, bottom: H }];
      free = opts.sort((a, b) => Math.min(b.right - b.left, (b.bottom - b.top) * 1.3) - Math.min(a.right - a.left, (a.bottom - a.top) * 1.3))[0]!;
    }
  }
  if (onlyIfHidden && pts.every((p) => { const q = vp.projectPoint(p); return !q.behind && q.x >= free.left + 8 && q.x <= free.right - 8 && q.y >= free.top + 8 && q.y <= free.bottom - 8; })) return false;
  // leave room round the geometry for the labels themselves
  const padX = Math.min(64, (free.right - free.left) * 0.11), padY = Math.min(50, (free.bottom - free.top) * 0.1);
  vp.frameInto(pts, { left: free.left + padX, top: free.top + padY + 30, right: free.right - padX, bottom: free.bottom - padY }, step.frame === 'overhead' ? [0, -0.0001, 1] : undefined, instant);
  return true;
}

/** Look at the application and decide whether the current step is finished. Cheap; called only after real events. */
function evaluate() {
  const t = useTutor.getState();
  if (t.screen !== 'lesson') return;
  const step = currentStep();
  if (!step) return;
  const c = makeCtx();
  // is what the exercise relies on still there? (kept apart from the check that completes it)
  const cp = rt.checkpoints.get(t.step);
  let assist: Guidance | null = null;
  if (rt.base && cp && step.done && !t.busy && t.status === 'active') { try { assist = step.done(c) ? null : recovery(step, c, cp); } catch { assist = null; } }
  if (!sameGuidance(assist, t.assist)) { useTutor.setState({ assist }); if (!assist) clearSpot(); }
  // what has to be selected again is outlined at once; otherwise the step's own pieces are
  const lost = assist?.pieces?.length ? assist.pieces : spotPieces();
  viewportRef.current?.setGuide(lost.length ? lost : guideIds(step, c));
  publishLabels(step, c);
  if (!step.done || !rt.base || t.busy) return;
  if (t.status !== 'active') { const coach = remark(step, c); if (coach !== t.coach) useTutor.setState({ coach }); return; }
  let ok = false;
  try { ok = step.done(c); } catch { ok = false; }
  // something worth reading about the finished step (a left-over attempt): then it waits for Next instead of moving on
  if (ok) { const coach = remark(step, makeCtx()); complete(t.assisted ? 'shown' : 'done', !coach); useTutor.setState({ coach }); return; }
  let note: string | null = null;
  const acted = c.project !== rt.base.project || c.app.selection !== rt.base.selection || c.app.tool !== rt.base.tool || c.app.ribbon !== rt.base.ribbon || rt.clicked.size > 0 || rt.typed.size > 0 || c.cam.turnedDeg > 1;
  if (acted) { try { note = step.wrong?.(c) ?? null; } catch { note = null; } }
  const coach = note ? null : remark(step, c);
  if (note !== t.note || coach !== t.coach) useTutor.setState({ note, coach, tries: note && note !== t.note ? t.tries + 1 : t.tries });
}
const sameGuidance = (a: Guidance | null, b: Guidance | null) => a === b || (!!a && !!b && a.id === b.id && a.title === b.title && a.text === b.text && JSON.stringify(a.fixes) === JSON.stringify(b.fixes) && (a.pieces ?? []).join() === (b.pieces ?? []).join());
function remark(step: Step, c: Ctx): string | null { try { return step.coach?.(c) ?? null; } catch { return null; } }
export function schedule() {
  if (rt.raf) return;
  rt.raf = requestAnimationFrame(() => { rt.raf = 0; evaluate(); });
}

function record(result: StepResult) {
  const t = useTutor.getState(); const lesson = currentLesson(); const step = currentStep();
  if (!lesson || !step) return;
  const prev = t.progress[lesson.id] ?? { step: 0, completed: false, results: {} };
  // an unaided "done" is never downgraded by a later replay with help
  const keep = prev.results[step.id] === 'done' && result !== 'done' ? 'done' : result;
  useTutor.setState({ progress: { ...t.progress, [lesson.id]: { ...prev, step: t.step, results: { ...prev.results, [step.id]: keep } } } });
  persist();
}
function complete(result: StepResult, live: boolean) {
  useTutor.setState({ status: 'done', result, note: null, assist: null, demoFailed: false }); clearSpot();
  record(result);
  clearTimeout(rt.advance);
  // A step the learner did moves on by itself; a demonstration waits for Next so it can be read (or tried again).
  if (live && result === 'done') { const token = rt.token; rt.advance = window.setTimeout(() => { if (token === rt.token && useTutor.getState().status === 'done') next(); }, 1400); }
}

function attach() {
  detach();
  const onClick = (e: Event) => {
    const el = (e.target as HTMLElement | null)?.closest?.('[data-testid]');
    const id = el?.getAttribute('data-testid');
    if (id && !id.startsWith('tut-')) rt.clicked.add(id);
    schedule();
  };
  const onInput = () => schedule();
  const onType = (e: Event) => { const el = e.target as HTMLInputElement | null; const id = el?.getAttribute?.('data-testid'); if (id && typeof el!.value === 'string') rt.typed.set(id, el!.value); };
  document.addEventListener('input', onType, true);
  rt.unsub.push(() => document.removeEventListener('input', onType, true));
  const onKeyDown = (e: KeyboardEvent) => { if (!e.ctrlKey && !e.metaKey && e.key.length === 1) rt.clicked.add(`key:${e.key.toLowerCase()}`); };
  document.addEventListener('keydown', onKeyDown, true);
  rt.unsub.push(() => document.removeEventListener('keydown', onKeyDown, true));
  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onInput, true);
  document.addEventListener('keyup', onInput, true);
  rt.unsub.push(() => { document.removeEventListener('click', onClick, true); document.removeEventListener('change', onInput, true); document.removeEventListener('keyup', onInput, true); });
  rt.unsub.push(useApp.subscribe(schedule));
  const vp = viewportRef.current;
  if (vp) rt.unsub.push(vp.onFrame(schedule));
  // a tool that starts showing something new (a preview of the circle being typed in) must not be left off-screen
  rt.unsub.push(registry.subscribe(() => { const st = currentStep(); if (st?.frame && rt.base) reframeSoon(st); }));
}
function detach() {
  for (const u of rt.unsub) u();
  rt.unsub = [];
  cancelAnimationFrame(rt.raf); rt.raf = 0;
  clearTimeout(rt.advance); clearTimeout(rt.settle);
  rt.base = null; rt.start = null; rt.checkpoints.clear(); rt.furthest = 0; rt.settled?.(); rt.settled = null; rt.clicked.clear(); rt.typed.clear();
  clearSpot(); viewportRef.current?.setGuide([]);
  rt.labelSig = ''; registry.setTutorial(null);
}

function pieceTargetsVisible(step: Step, c: Ctx): boolean {
  const vp = c.vp; if (!vp) return true;
  const ids = guideIds(step, c); if (!ids.length) return true;
  const r = vp.screenRectOf(ids.filter((id) => vp.isDrawn(id)));
  const host = document.querySelector('[data-testid="viewport"]')?.getBoundingClientRect();
  if (!r || !host) return false;
  const w = r.right - r.left, h = r.bottom - r.top;
  const inside = r.left >= host.left && r.right <= host.right && r.top >= host.top && r.bottom <= host.bottom;
  return inside && Math.max(w, h) >= 28; // on screen and big enough to click
}

/** Open a step. The promise settles when the step is live (camera at rest, starting state recorded) or has been superseded. */
function enterStep(index: number, opts: { fresh?: boolean } = {}): Promise<void> {
  rt.settled?.(); rt.settled = null;
  const p = new Promise<void>((res) => { rt.settled = res; });
  enterStepNow(index, opts);
  return p;
}
function enterStepNow(index: number, opts: { fresh?: boolean }) {
  const lesson = currentLesson(); if (!lesson) { rt.settled?.(); return; }
  const i = Math.max(0, Math.min(lesson.steps.length - 1, index));
  const step = lesson.steps[i]!;
  rt.token++;
  clearSpot();
  clearTimeout(rt.advance); clearTimeout(rt.settle);
  rt.base = null;
  const t = useTutor.getState();
  const prev = t.progress[lesson.id] ?? { step: 0, completed: false, results: {} };
  rt.furthest = Math.max(rt.furthest, i);
  useTutor.setState({ step: i, status: 'active', result: null, note: null, coach: null, assist: null, tries: 0, assisted: false, demoFailed: false, rewindAsk: null, busy: false, last: lesson.id, progress: { ...t.progress, [lesson.id]: { ...prev, step: i } } });
  persist();
  try { step.require?.(makeCtx()); } catch { /* a missing target is reported by the overlay */ }
  if (opts.fresh !== false) { try { step.enter?.(makeCtx()); } catch { /* ignore */ } }
  // The starting state is recorded at once, before the camera glides: whatever the learner does from this moment
  // on belongs to this exercise, even in the half second before the card stops moving.
  const firstVisit = captureCheckpoint(i);
  rt.start = useApp.getState().project;
  const vp = viewportRef.current;
  let moved = false;
  if (vp) {
    const c = makeCtx();
    let pose = null;
    try { pose = step.camera?.(c) ?? null; } catch { pose = null; }
    if (pose && !(guideIds(step, c).length && pieceTargetsVisible(step, c))) { vp.moveCamera(pose.position, pose.target, reducedMotion()); moved = !reducedMotion(); }
  }
  const token = rt.token;
  const settle = () => {
    if (token !== rt.token) return;
    captureBase();
    if (firstVisit) { const cp = rt.checkpoints.get(i); if (cp) cp.camera = viewportRef.current?.cameraState() ?? null; } // the view the step opened with, once it has come to rest
    const done0 = rt.settled; rt.settled = null;
    const s = currentStep();
    // already satisfied on arrival (the learner got ahead, or came Back): show it as done, do not rush on
    if (s?.done) {
      let ok = false; try { ok = s.done(makeCtx()); } catch { ok = false; }
      if (ok) {
        // Coming Back to a step never upgrades how it was first completed (skipped or shown stays so).
        const t2 = useTutor.getState(); const before = t2.lessonId ? t2.progress[t2.lessonId]?.results[s.id] : undefined;
        if (before) useTutor.setState({ status: 'done', result: before, note: null }); else complete(t2.assisted ? 'shown' : 'done', false);
      }
    }
    schedule();
    done0?.();
  };
  // while the camera glides to the target the step is not yet live (its buttons wait)
  if (step.frame && step.labels) {
    // the card has to be on screen before the free part of the view is known
    publishLabels(step, makeCtx());
    useTutor.setState({ busy: true });
    rt.settle = window.setTimeout(() => {
      if (token !== rt.token) return;
      const glide = frameLabels(step, reducedMotion()) && !reducedMotion();
      rt.settle = window.setTimeout(() => { if (token === rt.token) useTutor.setState({ busy: false }); settle(); }, glide ? 480 : 0);
    }, moved ? 520 : 120);
    return;
  }
  if (moved) { useTutor.setState({ busy: true }); rt.settle = window.setTimeout(() => { if (token === rt.token) useTutor.setState({ busy: false }); settle(); }, 480); } else settle();
}

// ───────────────────────── actions ─────────────────────────
function prepareWorkspace() {
  const s = useApp.getState();
  s.setTool('select');
  s.set({ leftOpen: true, rightOpen: true, bottomTab: 'none', displayMode: 'shaded', ortho: false, isolate: null, ribbon: 'Build', highlight: [] });
}
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export async function startLesson(id: string, fromStep = 0): Promise<void> {
  const lesson = lessonById(id); if (!lesson) return;
  detach();
  useTutor.setState({ screen: 'lesson', lessonId: id, step: 0, status: 'active', result: null, note: null, coach: null, assist: null, tries: 0, assisted: false, demoFailed: false, rewindAsk: null, busy: true, help: false });
  await enterPractice();
  useApp.getState().set({ status: `Preparing practice project for lesson ${lesson.number}…` });
  await nextFrame();
  const built = lesson.setup();
  useApp.getState().setProject(built.project, null);
  prepareWorkspace();
  rt.memo = {};
  await nextFrame();
  const vp = viewportRef.current;
  if (vp) { if (built.camera && built.camera !== 'overall') vp.setCamera(built.camera.position, built.camera.target); else vp.view('overall'); }
  useApp.getState().set({ status: `Tutorial practice — lesson ${lesson.number}: ${lesson.title}` });
  await nextFrame();
  attach();
  // Resuming part-way: carry out the earlier steps' demonstrations so the practice project is in the right state.
  const start = Math.max(0, Math.min(lesson.steps.length - 1, fromStep));
  let at = 0;
  for (; at < start; at++) {
    const st = lesson.steps[at]!;
    useTutor.setState({ step: at });
    // each replayed step gets its checkpoint too, so it can be gone Back to and repeated like any other
    try { st.require?.(makeCtx()); st.enter?.(makeCtx()); } catch { /* as in enterStep */ }
    captureBase(); captureCheckpoint(at); rt.start = useApp.getState().project;
    const ok = await carryOut(st, at);
    if (useTutor.getState().lessonId !== id || useTutor.getState().screen !== 'lesson') return; // left while it was being prepared
    // Never build the rest on something that is not there: open the lesson at the step that could not be redone.
    if (!ok) break;
  }
  rt.base = null;
  useTutor.setState({ busy: false });
  void enterStep(at);
}
/** Exercises that only change how things are looked at: nothing later is built on them. */
const PASSING = new Set<Step['kind']>(['info', 'camera', 'view', 'tab', 'panel', 'button', 'select']);
/**
 * Carry a step out through its demonstration without showing it (resuming, skipping) and make sure that it worked: the
 * step's ordinary check has to pass. One more try from the step's own starting state if it did not.
 */
async function carryOut(step: Step, index: number): Promise<boolean> {
  if (!step.showMe) return true;
  const { lessonId } = useTutor.getState();
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) { restoreCheckpoint(index); await settleFrames(); }
    try { await step.showMe(makeCtx()); } catch { /* the check below decides */ }
    for (let n = 0; n < (PASSING.has(step.kind) ? 1 : 40); n++) {
      await nextFrame();
      if (useTutor.getState().lessonId !== lessonId) return false;
      try { if (!step.done || step.done(makeCtx())) return true; } catch { /* not yet */ }
    }
    if (PASSING.has(step.kind)) return true;
  }
  return false;
}
export const resumeLesson = (id: string) => startLesson(id, useTutor.getState().progress[id]?.completed ? 0 : useTutor.getState().progress[id]?.step ?? 0);
export const restartLesson = () => { const l = currentLesson(); if (l) void startLesson(l.id, 0); };

export function next() {
  const lesson = currentLesson(); if (!lesson) return;
  const t = useTutor.getState();
  if (t.status === 'active') { const s = currentStep(); if (s && !s.done) record('done'); }
  if (t.step >= lesson.steps.length - 1) { finishLesson(); return; }
  void enterStep(t.step + 1);
}
/** Back: return to the preceding step. Nothing in the practice project changes; a finished step is shown as finished. */
export function back() { const t = useTutor.getState(); if (t.step > 0) void enterStep(t.step - 1, { fresh: false }); }

/** Later steps were reached after this one, so putting this one back to its start undoes them. */
export const laterWork = () => rt.furthest > useTutor.getState().step;
const settleFrames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Reset Step: put the practice session back to exactly how it was before this exercise began — geometry, layout,
 * undo history, selection, tool, form values and view — keeping every earlier step. Failed attempts and
 * demonstrations made in this step are gone. If later steps were already reached, the learner is asked first.
 */
export function resetStep(confirmed = false): Promise<void> {
  const i = useTutor.getState().step;
  if (!rt.checkpoints.has(i)) return Promise.resolve();
  if (laterWork() && !confirmed) { useTutor.setState({ rewindAsk: 'reset' }); return Promise.resolve(); }
  restoreCheckpoint(i);
  return enterStep(i, { fresh: false });
}
/**
 * Try Again: take away what the unsuccessful attempt added (the project and its undo history go back to the start
 * of the step) but leave the tool open with its settings as typed, so one wrong setting can be corrected.
 */
export function tryAgain() {
  const cp = rt.checkpoints.get(useTutor.getState().step); if (!cp) return;
  const s = useApp.getState();
  s.pick?.onCancel?.();
  useApp.setState({ history: cp.history, project: cp.project, selection: cp.selection, selectedRef: cp.selectedRef, pick: null, pending: cp.pending });
  rt.memo = { ...cp.memo };
  rt.start = cp.project;
  captureBase();
  useTutor.setState({ note: null, coach: null, assist: null, demoFailed: false, assisted: false });
  schedule();
}
/**
 * Show Me: demonstrate the step on the real controls, always from the step's own starting state so that nothing a
 * failed attempt left behind can interfere. The demonstration only counts if the step's ordinary check then passes —
 * the same check the learner has to pass. It never moves on by itself: the learner chooses what happens next.
 */
export async function showMe(confirmed = false): Promise<void> {
  const step = currentStep(); if (!step?.showMe) return;
  const i = useTutor.getState().step;
  if (laterWork() && !confirmed) { useTutor.setState({ rewindAsk: 'demo' }); return; }
  if (rt.checkpoints.has(i)) { restoreCheckpoint(i); await enterStep(i, { fresh: false }); }
  const token = rt.token;
  if (useTutor.getState().step !== i || useTutor.getState().screen !== 'lesson') return;
  useTutor.setState({ assisted: true, busy: true, note: null, coach: null, assist: null, demoFailed: false }); clearSpot();
  try { await step.showMe(makeCtx()); } catch { /* reported below: the check will not pass */ }
  if (token !== rt.token) return;
  useTutor.setState({ busy: false });
  // give the result time to be seen by the ordinary check (camera moves take a moment)
  for (let n = 0; n < 90 && token === rt.token && useTutor.getState().status !== 'done'; n++) { schedule(); await settleFrames(); }
  if (token === rt.token && useTutor.getState().status !== 'done') useTutor.setState({ demoFailed: true });
}
/** Answer to "repeating this step undoes later ones — go ahead?" */
export function answerRewind(yes: boolean) {
  const ask = useTutor.getState().rewindAsk;
  useTutor.setState({ rewindAsk: null });
  if (!yes || !ask) return;
  if (ask === 'reset') void resetStep(true); else void showMe(true);
}
/**
 * Skip: move on without claiming the step. If later steps need what this one makes, it is carried out from its
 * clean starting state as practice setup and recorded as skipped — never as done.
 */
export async function skip() {
  const step = currentStep(); if (!step) return;
  const t = useTutor.getState();
  const i = t.step;
  if (t.status === 'active') {
    if (step.done && step.showMe) {
      if (rt.checkpoints.has(i)) { restoreCheckpoint(i); await enterStep(i, { fresh: false }); }
      if (useTutor.getState().step !== i) return;
      const token = rt.token;
      useTutor.setState({ busy: true });
      const ok = await carryOut(step, i);
      if (token !== rt.token) return;
      useTutor.setState({ busy: false });
      if (ok) useApp.getState().toast('info', `“${step.title}” was skipped. It was set up for you so the next steps work.`);
      else useApp.getState().toast('warn', `“${step.title}” was skipped, but it could not be set up for you. A later step that builds on it may not work; Back returns to it.`);
    }
    record('skipped');
  }
  const lesson = currentLesson()!;
  if (useTutor.getState().step >= lesson.steps.length - 1) finishLesson(); else void enterStep(useTutor.getState().step + 1);
}
function finishLesson() {
  const lesson = currentLesson(); if (!lesson) return;
  const t = useTutor.getState();
  const prev = t.progress[lesson.id] ?? { step: 0, completed: false, results: {} };
  detach();
  useTutor.setState({ screen: 'complete', progress: { ...t.progress, [lesson.id]: { ...prev, step: 0, completed: true } } });
  persist();
}
/** Leave the tutorial from anywhere. The user's own session comes back exactly as it was. */
export function exitTutorial() {
  detach();
  useTutor.setState({ screen: 'none', lessonId: null, status: 'active', note: null, coach: null, assist: null, demoFailed: false, rewindAsk: null, busy: false, help: false });
  if (isPracticing()) leavePractice();
}
export function openBrowser() { detach(); useTutor.setState({ screen: 'browser', help: false }); }
export function openWelcome() { useTutor.setState({ screen: 'welcome' }); }
export function dismissWelcome(forever: boolean) { useTutor.setState({ screen: 'none', introDismissed: forever || useTutor.getState().introDismissed }); persist(); }
export function closeBrowser() { if (isPracticing()) exitTutorial(); else useTutor.setState({ screen: 'none' }); }
export function resetProgress() { useTutor.setState({ progress: {}, last: null, introDismissed: false }); persist(); }
export function setHelpMode(on: boolean) { useTutor.setState({ help: on }); }
export const nextLessonAfter = (id: string | null) => { const i = LESSONS.findIndex((l) => l.id === id); return i >= 0 ? LESSONS[i + 1] ?? null : null; };
/** Which lesson "Start Guided Tutorial" / "Resume" should open. */
export function suggestedLesson(): Lesson | null {
  const t = useTutor.getState();
  const inProgress = LESSONS.find((l) => l.id === t.last && !t.progress[l.id]?.completed);
  return inProgress ?? LESSONS.find((l) => !t.progress[l.id]?.completed) ?? LESSONS[0] ?? null;
}
export function summary(lesson: Lesson, p: LessonProgress | undefined) {
  const r = p?.results ?? {};
  const act = lesson.steps.filter((s) => s.done);
  return { total: lesson.steps.length, practical: act.length, done: act.filter((s) => r[s.id] === 'done').length, shown: act.filter((s) => r[s.id] === 'shown').length, skipped: lesson.steps.filter((s) => r[s.id] === 'skipped').length };
}
