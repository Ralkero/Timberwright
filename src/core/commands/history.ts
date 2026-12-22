/** Undo / redo as a stack of immutable project snapshots (unchanged parts are shared, so this is cheap). */
import type { Project } from '../model/types';

export interface History { past: Project[]; present: Project; future: Project[]; labels: string[] }
export const HISTORY_LIMIT = 200;
export const newHistory = (p: Project): History => ({ past: [], present: p, future: [], labels: [] });
export function pushHistory(h: History, next: Project, label = ''): History {
  if (next === h.present) return h;
  const past = [...h.past, h.present], labels = [...h.labels, label];
  if (past.length > HISTORY_LIMIT) { past.shift(); labels.shift(); }
  return { past, present: next, future: [], labels };
}
export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future], labels: h.labels };
}
export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1), labels: h.labels };
}
