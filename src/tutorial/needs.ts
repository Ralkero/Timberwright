/**
 * Recovery during a lesson: is everything this exercise relies on still in place? Looked at again on every change
 * (by the engine's ordinary, event-driven `evaluate`), separately from the step's one-time set-up and from the check
 * that completes it. The answer is the same kind of `Guidance` the rest of the application uses.
 */
import { formOf, inDetails, inProjectPanel, isPieceField, ribbonOf } from '../assist/places';
import { onScreen } from '../assist/actions';
import { blocker, listNames, notDrawn, q } from '../assist/rules';
import { opOfTool, opSpec } from '../assist/ops';
import { worldOf } from '../assist/store';
import type { Fix, Guidance } from '../assist/types';
import type { AppState } from '../state/store';
import { KIND_LABEL, type Project } from '../core/model/types';
import type { Ctx, Need, Step, Target } from './types';

/** How things stood when the step opened (its checkpoint). */
export type Entry = Pick<AppState, 'project' | 'selection' | 'tool' | 'ribbon' | 'history'> & { aim?: string[] };

const targets = (s: Step): Target[] => (!s.target ? [] : Array.isArray(s.target) ? s.target : [s.target]);
export function controlsOf(s: Step, c: Ctx): string[] {
  return targets(s).flatMap((t) => { if (!('ui' in t)) return []; try { const id = typeof t.ui === 'function' ? t.ui(c) : t.ui; return id ? [id] : []; } catch { return []; } });
}
export const piecesOf = (s: Step, c: Ctx): string[] => targets(s).flatMap((t) => { if (!('pieces' in t)) return []; try { return t.pieces(c); } catch { return []; } });
const usesPoints = (s: Step) => targets(s).some((t) => 'points' in t);

/** What has to stay selected: the step's own `needs`, or else the selection it opened with if its controls work on one. */
function selectionNeed(step: Step, c: Ctx, entry: Entry): { ids: string[]; need: Need | null } | null {
  if (step.needs === null) return null;
  const picked = c.app.selection.join() !== entry.selection.join(), moved = picked || c.app.tool !== entry.tool;
  if (step.needs) { const ids = step.needs.pieces(c); return ids.length && (!step.needs.when || (moved && step.needs.when(c))) ? { ids, need: step.needs } : null; }
  const aim = entry.aim ?? [], chosen = aim.length > 0 && aim.length === entry.selection.length && aim.every((id) => entry.selection.includes(id));
  if (aim.length && !chosen) {
    // Choosing the piece is part of the exercise, so nothing is "missing" until the tool that works on it is open, or
    // some other piece has been chosen for a property.
    const ids = controlsOf(step, c), forms = ids.map(formOf).filter(Boolean);
    const inTool = forms.some((f) => f!(c.app.tool)) && !!opOfTool(c.app.tool);
    const inProps = c.app.tool === 'select' && c.app.selection.length > 0 && ids.some(isPieceField);
    return (moved && inTool) || (picked && inProps) ? { ids: aim, need: null } : null;
  }
  if (!entry.selection.length) return null;
  const works = controlsOf(step, c).some((id) => {
    if (isPieceField(id) || /^act-(group|ungroup|lock|hide|isolate|delete)$/.test(id)) return true;
    const form = formOf(id), op = form && form(entry.tool) ? opOfTool(entry.tool) : null;
    if (op) return true;
    const m = /^tool-(.+)$/.exec(id); const t = m ? opOfTool(m[1] as AppState['tool']) : null;
    return !!t && opSpec(t).min > 0;
  });
  return works ? { ids: entry.selection, need: null } : null;
}

const article = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;
const describe = (p: Project, id: string) => { const c = p.components[id]!; return `${article(KIND_LABEL[c.kind].toLowerCase())}, ${q(c.name)}`; };

export function recovery(step: Step, c: Ctx, entry: Entry): Guidance | null {
  if (!step.done || c.app.pending) return null; // a review dialog explains itself
  const w = worldOf(c.app), p = c.project;
  const help: Fix[] = [...(step.showMe ? [{ do: 'showMe', label: 'Show Me' } as const] : [])];
  const reset: Fix = { do: 'resetStep', label: 'Reset Step' };

  // Undo went back past the start of this exercise
  if (step.kind !== 'undo' && c.app.history.past.length < entry.history.past.length && c.app.history.future.length > 0 && p !== entry.project) {
    const gone = [...Object.values(entry.project.references), ...Object.values(entry.project.arrays), ...Object.values(entry.project.components)].filter((x) => !(x.id in p.references) && !(x.id in p.arrays) && !(x.id in p.components));
    return { id: 'tut:undone', severity: 'block', title: 'Undo went back past the start of this step.', text: `${gone.length === 1 ? `${q(gone[0]!.name)} from an earlier step is gone, and this one builds on it.` : gone.length ? `${gone.length} things from earlier steps are gone, and this one builds on them.` : 'Something done in an earlier step was taken back.'} Redo puts it back; Reset Step returns everything to how this step began.`, fixes: [{ do: 'redo', label: 'Redo' }, reset] };
  }

  const spoilt = step.relies?.(c); if (spoilt) return spoilt;

  const sel = selectionNeed(step, c, entry);
  if (sel) {
    const { need } = sel, missing = sel.ids.filter((id) => !p.components[id]), ids = sel.ids.filter((id) => p.components[id]);
    const noun = need?.noun ?? (ids.length === 1 ? 'Piece' : 'Pieces'), many = sel.ids.length > 1;
    // deleted (by hand or by an Undo)
    if (missing.length) {
      const name = entry.project.components[missing[0]!]?.name;
      const last = c.app.history.past[c.app.history.past.length - 1];
      const undoable = !!last && missing.every((id) => id in last.components);
      return { id: 'tut:deleted', severity: 'block', title: `${name ? q(name) : 'A piece this step needs'} is no longer in the project.`, text: `This step works on it. ${undoable ? 'It was removed by the last change, so Undo brings it back.' : 'Reset Step puts it back as it was when this step began.'}`, fixes: undoable ? [{ do: 'undo', label: 'Undo the last change' }, reset] : [reset] };
    }
    const have = c.app.selection.filter((id) => p.components[id]);
    const lacking = ids.filter((id) => !have.includes(id)), extra = have.filter((id) => !ids.includes(id));
    if (lacking.length || extra.length) {
      const unseen = lacking.length ? notDrawn(w, lacking) : null;
      if (unseen) return { ...unseen, id: `tut:${unseen.id}`, text: `This step works on ${many ? 'them' : 'it'}. ${unseen.text}`, fixes: [unseen.fixes[0]!, { do: 'select', ids, label: `Select ${noun}` }, ...help] };
      // something new made by this very exercise is selected: the step's own check speaks about that
      if (have.length && have.every((id) => !(id in entry.project.components))) return null;
      const point: Fix[] = [{ do: 'highlight', ids: lacking.length ? lacking : ids, label: `Highlight ${noun}`, note: 'Select this' }, { do: 'select', ids, label: `Select ${noun}` }, ...help];
      const what = need?.what ?? listNames(p, ids, 3);
      const away = lacking.length && !onScreen(lacking) ? ` ${many ? 'They are' : 'It is'} outside the current view; Highlight brings ${many ? 'them' : 'it'} into view.` : '';
      if (c.app.pick && !usesPoints(step) && lacking.length) return { id: 'tut:picking', severity: 'block', title: 'The drawing is waiting for a point.', text: `While it is, a click places a point instead of selecting. Stop that first, then select ${what}.`, fixes: [{ do: 'stopPick', label: 'Stop placing points' }, ...point.slice(1)], pieces: lacking };
      if (!have.length) return { id: 'tut:deselected', severity: 'block', title: need?.title ?? `Select ${what} first.`, text: `${need?.why ?? `Nothing is selected, and this step works on ${many ? 'those pieces' : 'that piece'}.`} ${need?.then ?? (many ? 'Click the first highlighted piece, then hold Shift and click the others.' : 'Click the highlighted piece in the drawing.')}${away}`, fixes: point, pieces: lacking };
      if (!lacking.length) return { id: 'tut:extra', severity: 'block', title: `${have.length} pieces are selected.`, text: `This step is about ${what} only. ${need?.extra ?? 'What you do next would be done to all of them.'}`, fixes: [{ do: 'select', ids, label: `Select Only ${ids.length === 1 ? 'That ' : 'Those '}${noun}` }, ...help], pieces: ids };
      if (many && !extra.length) return { id: 'tut:few', severity: 'block', title: `${have.length} of ${ids.length} pieces are selected.`, text: `This step needs ${what}. Hold Shift and click the rest; without Shift the selection starts again.`, fixes: point, pieces: lacking };
      return { id: 'tut:wrong', severity: 'block', title: `You have selected ${have.length === 1 ? describe(p, have[0]!) : `${have.length} other pieces`}.`, text: `This step needs ${what}.${need?.then ? ` ${need.then}` : ''}${away}`, fixes: point, pieces: lacking };
    }
    // selected, but locked since the step began (unless locking is the exercise)
    if (controlsOf(step, c).includes('act-lock')) return place(step, c, entry);
    const op = opOfTool(c.app.tool) ?? (controlsOf(step, c).some(isPieceField) ? 'props' : null);
    const wasLocked = ids.some((id) => entry.project.components[id]?.locked);
    const g = op && !wasLocked ? blocker(op, w) : null;
    if (g && g.id.endsWith(':locked')) return { ...g, id: 'tut:locked', text: `${g.text} This step changes ${many ? 'them' : 'it'}.`, fixes: g.fixes.filter((f) => f.do !== 'select') };
    if (!g && !wasLocked && step.kind !== 'layer') {
      const locked = ids.filter((id) => p.components[id]!.locked);
      const opT = controlsOf(step, c).map((id) => /^tool-(.+)$/.exec(id)?.[1]).map((t) => (t ? opOfTool(t as AppState['tool']) : null)).find((x) => x && (opSpec(x).edits || opSpec(x).skipsLocked)) ?? (op && opSpec(op).skipsLocked ? op : null);
      if (locked.length && opT && opSpec(opT).skipsLocked) return { id: 'tut:locked', severity: 'warn', title: `${listNames(p, locked)} ${locked.length === 1 ? 'is' : 'are'} locked.`, text: `${opSpec(opT).name} passes over locked pieces, so ${locked.length === 1 ? 'it' : 'they'} would be left as ${locked.length === 1 ? 'it is' : 'they are'}.`, fixes: [{ do: 'unlock', ids: locked, label: locked.length === 1 ? 'Unlock it' : 'Unlock them' }], pieces: locked };
      if (locked.length && opT) return { id: 'tut:locked', severity: 'block', title: `${listNames(p, locked)} ${locked.length === 1 ? 'is' : 'are'} locked.`, text: 'This step changes it, and a locked piece cannot be changed by accident. Unlock it first.', fixes: [{ do: 'unlock', ids: locked, label: 'Unlock it' }, { do: 'highlight', control: 'act-lock', label: 'Show the Lock button' }], pieces: locked };
    }
  }

  // the piece to be clicked has been deleted, or is not being drawn
  const lost = (entry.aim ?? []).filter((id) => !p.components[id]);
  if (lost.length && !sel && !step.needs) {
    const last = c.app.history.past[c.app.history.past.length - 1], undoable = !!last && lost.every((id) => id in last.components);
    return { id: 'tut:deleted', severity: 'block', title: `${listNames(entry.project, lost)} ${lost.length === 1 ? 'is' : 'are'} no longer in the project.`, text: `This step points at ${lost.length === 1 ? 'it' : 'them'}. ${undoable ? 'The last change took it away, so Undo brings it back.' : 'Reset Step puts things back as they were when this step began.'}`, fixes: undoable ? [{ do: 'undo', label: 'Undo the last change' }, reset] : [reset] };
  }
  const aim = piecesOf(step, c).filter((id) => p.components[id] && !(entry.project.components[id]?.hidden));
  if (aim.length && !(sel && !sel.ids.length)) { const g = notDrawn(w, aim); if (g) return { ...g, id: `tut:${g.id}`, text: `This step points at ${aim.length === 1 ? 'it' : 'them'}. ${g.text}`, fixes: [g.fixes[0]!, ...help] }; }

  return place(step, c, entry);
}

/** The control to use is somewhere that has been closed or left since the step opened. */
function place(step: Step, c: Ctx, entry: Entry): Guidance | null {
  const ids = controlsOf(step, c), s = c.app;
  if (!ids.length) {
    // points are to be picked with the tool that was open when the step began
    if (usesPoints(step) && entry.tool !== 'select' && s.tool !== entry.tool) return { id: 'tut:tool', severity: 'block', title: 'The tool this step uses has been closed.', text: 'Clicking in the drawing selects pieces until it is open again.', fixes: [{ do: 'tool', tool: entry.tool, label: 'Open the tool again' }] };
    return null;
  }
  const forms = ids.map(formOf).filter((f): f is NonNullable<typeof f> => !!f);
  if (!s.rightOpen) {
    const now = ids.find((id) => { const f = formOf(id); return f ? f(s.tool) : inDetails(id) && id !== 'tool-done'; });
    if (now) return { id: 'tut:details', severity: 'block', title: 'The Details panel is closed.', text: 'What this step uses is in that panel, on the right-hand side.', fixes: [{ do: 'openDetails', label: 'Open Details' }] };
  }
  if (!s.leftOpen && inProjectPanel(ids[0]!)) return { id: 'tut:project', severity: 'block', title: 'The project panel is closed.', text: 'Layers, Parts and Layout are in that panel, on the left-hand side.', fixes: [{ do: 'openProject', label: 'Open the project panel' }] };
  // a tool the step opened with has been closed
  if (forms.length && forms.some((f) => f(entry.tool)) && !forms.some((f) => f(s.tool))) {
    const tab = ids.map((id) => (id === `tool-${entry.tool}` ? ribbonOf(id) : null)).find(Boolean) ?? ribbonOf(`tool-${entry.tool}`);
    return { id: 'tut:tool', severity: 'block', title: 'The tool this step uses has been closed.', text: `Its settings are in the Details panel while it is open. Open it again${tab ? ` here, or from the ${tab} tab` : ''}.`, fixes: [{ do: 'tool', tool: entry.tool, label: 'Open the tool again' }] };
  }
  // the ribbon was showing the right tab and has been turned to another one
  const first = ids.find((id) => ribbonOf(id)), need = first ? ribbonOf(first) : null;
  const busyInForm = forms.some((f) => f(s.tool)) && s.rightOpen;
  if (need && entry.ribbon === need && s.ribbon !== need && !busyInForm && !ids.includes(`tab-${s.ribbon.toLowerCase()}`)) return { id: 'tut:ribbon', severity: 'block', title: `The button for this step is on the ${need} tab.`, text: `The ribbon is showing ${s.ribbon} just now.`, fixes: [{ do: 'ribbon', tab: need, label: `Open the ${need} tab` }] };
  return null;
}
