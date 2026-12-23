/**
 * Where annotations are collected. Deliberately not React state: sources replace their list, the label layer
 * is told, and nothing else re-renders.
 */
import { create } from 'zustand';
import type { Annot, LabelMode, Slot, StepLabel } from './types';

const KEY = 'timberwright.labels.v1';
function loadMode(): LabelMode {
  try { const t = localStorage.getItem(KEY); if (t === 'auto' || t === 'tutorial' || t === 'selected' || t === 'off') return t; } catch { /* storage unavailable */ }
  return 'auto';
}

/** The user's label preference (remembered) and the quick show/hide switch (this sitting only). */
export const useLabels = create<{ mode: LabelMode; hidden: boolean; setMode: (m: LabelMode) => void; setHidden: (h: boolean) => void }>((set) => ({
  mode: loadMode(), hidden: false,
  setMode: (mode) => { try { localStorage.setItem(KEY, mode); } catch { /* this sitting only */ } set({ mode, hidden: false }); },
  setHidden: (hidden) => set({ hidden }),
}));

export interface TutorialLabels { labels: StepLabel[]; dimOthers: boolean; /** Leave out the open tool's own names. */ mute?: boolean }
const annots = new Map<string, Annot[]>();
const slots = new Map<string, Slot[]>();
let tutorial: TutorialLabels | null = null;
const listeners = new Set<() => void>();
let queued = false;
function changed() {
  if (queued) return;
  queued = true;
  queueMicrotask(() => { queued = false; for (const l of [...listeners]) l(); });
}

export const registry = {
  setAnnots(source: string, list: Annot[] | null) { if (list && list.length) annots.set(source, list); else if (!annots.delete(source)) return; changed(); },
  setSlots(source: string, list: Slot[] | null) { if (list && list.length) slots.set(source, list); else if (!slots.delete(source)) return; changed(); },
  setTutorial(t: TutorialLabels | null) { if (!t && !tutorial) return; tutorial = t; changed(); },
  /** Everything registered, or one source's. */
  annots: (only?: string) => (only ? annots.get(only) ?? [] : [...annots.values()].flat()),
  slots: () => [...slots.values()].flat(),
  tutorial: () => tutorial,
  empty: () => annots.size === 0 && slots.size === 0 && !tutorial,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};
