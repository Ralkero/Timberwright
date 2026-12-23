/**
 * Assistance state: the user's preference, the explanation currently being given for something that was tried, and
 * a short memory of repeated unsuccessful tries. Everything is local and event-driven: `watchAssist()` listens to
 * the application store and does a handful of comparisons per change. Nothing is sent, stored or timed in the background.
 */
import { create } from 'zustand';
import { registry } from '../annotate/store';
import { useApp, type AppState, type ToolId } from '../state/store';
import type { OpId } from './ops';
import { blocker } from './rules';
import type { AssistLevel, Guidance, World } from './types';

const KEY = 'timberwright.assist.v1';
function loadLevel(): AssistLevel {
  try { const t = localStorage.getItem(KEY); if (t === 'guided' || t === 'standard' || t === 'minimal') return t; } catch { /* storage unavailable */ }
  return 'guided';
}

export interface Active {
  g: Guidance;
  /** Where the note is already on show: in the tool panel ('panel') or nowhere yet ('bar'). */
  at: 'panel' | 'bar';
  /** Tried several times without success: offer a hand. */
  stuck: boolean;
  /** Asked again each time something relevant changes; the note goes when it no longer applies. */
  op?: OpId;
  /** Grows with every try, so that a repeated try is visibly acknowledged. */
  n: number;
}
export interface AssistState {
  level: AssistLevel;
  active: Active | null;
  /** What was selected before the selection was last emptied. */
  last: string[];
  /** A tool that was left in order to draw something it needs. */
  returnTo: ToolId | null;
  setLevel: (l: AssistLevel) => void;
}
export const useAssist = create<AssistState>((set) => ({
  level: loadLevel(), active: null, last: [], returnTo: null,
  setLevel: (level) => { try { localStorage.setItem(KEY, level); } catch { /* this sitting only */ } set({ level }); },
}));

export const worldOf = (s: AppState): World => ({
  project: s.project, selection: s.selection, selectedRef: s.selectedRef, tool: s.tool, pick: s.pick, isolate: s.isolate, displayMode: s.displayMode,
  leftOpen: s.leftOpen, rightOpen: s.rightOpen, ribbon: s.ribbon, last: useAssist.getState().last,
});

// ───────────────────────── repeated tries ─────────────────────────
const MEMORY = 12, WINDOW_MS = 90_000;
const tries: { id: string; t: number }[] = [];
/** Unsuccessful tries of the same thing within a minute and a half. Bounded; forgotten as soon as something works. */
export function countTry(id: string, now = Date.now()): number {
  tries.push({ id, t: now });
  if (tries.length > MEMORY) tries.shift();
  return tries.filter((x) => x.id === id && now - x.t < WINDOW_MS).length;
}
export const forgetTries = () => { tries.length = 0; };
export const triesHeld = () => tries.length;
/** How many tries before a hand is offered; exploring once or twice is not being stuck. */
export const stuckAfter = (l: AssistLevel) => (l === 'guided' ? 2 : l === 'standard' ? 3 : Infinity);

/** The user pressed something that cannot go ahead. Explain it — once; pressing again only acknowledges the press. */
export function attempt(g: Guidance, at: Active['at'], op?: OpId) {
  const n = countTry(g.id);
  useAssist.setState({ active: { g, at, stuck: n >= stuckAfter(useAssist.getState().level), n, ...(op ? { op } : {}) } });
}
export function dismiss() { useAssist.setState({ active: null }); }

// ───────────────────────── pointing something out ─────────────────────────
let spot: string[] = [];
let guide: ((ids: string[]) => void) | null = null;
/** Set by the viewport host; keeps this module free of the renderer. */
export const setGuideSink = (fn: typeof guide) => { guide = fn; };
export const spotPieces = () => spot;
/** Outline and name pieces in the drawing, through the same label layer everything else uses. */
export function pointOut(ids: string[], tag = 'This one') {
  const p = useApp.getState().project;
  spot = ids.filter((id) => p.components[id]);
  guide?.(spot);
  registry.setAnnots('assist', spot.length === 0 ? null : spot.length <= 4
    ? spot.map((id, i) => ({ key: `spot-${id}`, geo: { piece: id }, tag, label: p.components[id]!.name, role: 'requested' as const, priority: 10, bias: i * 0.3 }))
    : [{ key: 'spot', geo: { pieces: spot }, tag, label: `${spot.length} pieces`, role: 'requested' as const, priority: 10 }]);
}
export function clearSpot() { if (spot.length) pointOut([]); }

// ───────────────────────── staying up to date ─────────────────────────
/** Listen for the changes that can make an explanation out of date. Returns a function that stops listening. */
export function watchAssist(): () => void {
  return useApp.subscribe((s, p) => {
    const sel = s.selection !== p.selection, proj = s.project !== p.project, tool = s.tool !== p.tool;
    if (!sel && !proj && !tool && s.ribbon === p.ribbon && s.isolate === p.isolate && s.displayMode === p.displayMode && s.pick === p.pick) return;
    const a = useAssist.getState();
    // remember what was selected before a click on empty ground emptied the selection
    if (sel && p.selection.length && !s.selection.length) useAssist.setState({ last: p.selection });
    if ((sel || proj) && spot.length && (sel ? spot.some((id) => s.selection.includes(id)) : spot.some((id) => !s.project.components[id]))) clearSpot();
    if (proj) forgetTries();
    if (tool && a.returnTo && (s.tool === a.returnTo || !s.tool.startsWith('ref-'))) useAssist.setState({ returnTo: null });
    if (!a.active) return;
    if (tool || s.ribbon !== p.ribbon) { dismiss(); return; }
    if (a.active.op) {
      const g = blocker(a.active.op, worldOf(s));
      if (!g) { forgetTries(); dismiss(); } else if (g.id !== a.active.g.id || g.text !== a.active.g.text) useAssist.setState({ active: { ...a.active, g } });
    } else if (sel || proj || s.pick !== p.pick) dismiss();
  });
}
