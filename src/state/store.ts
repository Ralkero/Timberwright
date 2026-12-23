/**
 * Application state (Zustand). The project itself is immutable data changed only through commands.
 * High-frequency things (camera, hover, drag previews, frame statistics) deliberately do NOT live here:
 * the viewport handles them imperatively so React never re-renders during navigation.
 */
import { create } from 'zustand';
import { execute, type Command, type CommandResult } from '../core/commands/commands';
import { newHistory, pushHistory, redo, undo, type History } from '../core/commands/history';
import type { Vec3 } from '../core/math';
import { emptyProject, type PointRef, type Project } from '../core/model/types';

export type DisplayMode = 'shaded' | 'edges' | 'framing' | 'xray' | 'kinds' | 'verification';
export type GraphicsPreset = 'performance' | 'balanced' | 'high';
export type ToolId =
  | 'select' | 'drag-move'
  | 'add-lumber' | 'add-post' | 'add-beam' | 'add-joist' | 'add-rim' | 'add-blocking' | 'add-decking' | 'add-rail' | 'add-baluster' | 'add-stair' | 'add-footing' | 'add-generic'
  | 'ref-point' | 'ref-line' | 'ref-centerline' | 'ref-rect' | 'ref-circle' | 'ref-arc' | 'ref-polygon' | 'ref-ngon' | 'ref-offset' | 'ref-radial' | 'ref-plane' | 'ref-elevation'
  | 'move' | 'rotate' | 'duplicate' | 'align' | 'spacing' | 'between' | 'linear-array' | 'radial-array'
  | 'cut-cross' | 'cut-rip' | 'cut-notch' | 'cut-hole' | 'cut-ref' | 'cut-boundary' | 'cut-split'
  | 'measure' | 'measure-angle' | 'section';

export interface SnapInfo { point: Vec3; kind: string; label: string; componentId?: string; refPoint?: PointRef; refId?: string; refIndex?: number }
export interface PickRequest { prompt: string; onPick: (s: SnapInfo) => void; onCancel?: () => void }
export interface Toast { id: number; kind: 'info' | 'error' | 'warn'; text: string }
export interface SectionState { enabled: boolean; axis: 0 | 1 | 2; offset: number; flip: boolean }
export interface PendingChange { result: CommandResult; label: string }

export interface AppState {
  history: History;
  project: Project;
  fileName: string | null;
  savedProject: Project | null;
  selection: string[];
  selectedRef: string | null;
  tool: ToolId;
  pick: PickRequest | null;
  displayMode: DisplayMode;
  graphics: GraphicsPreset;
  adaptive: boolean;
  ortho: boolean;
  snapping: boolean;
  isolate: { layer?: string; ids?: string[] } | null;
  section: SectionState;
  leftOpen: boolean; rightOpen: boolean;
  ribbon: string;
  bottomTab: 'none' | 'inventory' | 'register' | 'checks' | 'diagnostics';
  status: string;
  snapLabel: string;
  toasts: Toast[];
  pending: PendingChange | null;
  recovery: { name: string; savedAt: string; text: string } | null;
  kernelReady: boolean;
  /** True while a tutorial practice project is open. The user's own project is held aside untouched. */
  practice: boolean;
  highlight: string[];
  /** Bumped to throw away whatever is typed into the open tool's form (a tutorial step being reset). */
  formEpoch: number;

  dispatch: (cmd: Command, label?: string) => CommandResult;
  confirmPending: (apply: boolean) => void;
  undo: () => void; redo: () => void;
  setProject: (p: Project, fileName?: string | null, opts?: { saved?: boolean }) => void;
  markSaved: (fileName?: string | null) => void;
  select: (ids: string[], additive?: boolean) => void;
  selectRef: (id: string | null) => void;
  setTool: (t: ToolId) => void;
  requestPick: (r: PickRequest | null) => void;
  set: (patch: Partial<AppState>) => void;
  toast: (kind: Toast['kind'], text: string) => void;
  dismissToast: (id: number) => void;
}

let toastId = 1;
const first = emptyProject();

export const useApp = create<AppState>((set, get) => ({
  history: newHistory(first), project: first, fileName: null, savedProject: first,
  selection: [], selectedRef: null, tool: 'select', pick: null,
  displayMode: 'shaded', graphics: 'balanced', adaptive: true, ortho: false, snapping: true, isolate: null,
  section: { enabled: false, axis: 0, offset: 0, flip: false },
  leftOpen: true, rightOpen: true, ribbon: 'Build', bottomTab: 'none',
  status: 'Ready', snapLabel: '', toasts: [], pending: null, recovery: null, kernelReady: false, practice: false, highlight: [], formEpoch: 0,

  dispatch: (cmd, label = cmd.type) => {
    const s = get();
    const result = execute(s.project, cmd);
    const r = result.report;
    if (!r.ok) { for (const e of r.errors.slice(0, 3)) s.toast('error', e); return result; }
    // Changes that would leave locked / hand-edited pieces out of step are shown for approval first.
    if (r.conflicts.length > 0 && (cmd.type === 'updateMeasurement' || cmd.type === 'updateReference' || cmd.type === 'updateArray' || cmd.type === 'updateComponent')) {
      set({ pending: { result, label } });
      return result;
    }
    apply(result, label);
    return result;
  },
  confirmPending: (ok) => {
    const p = get().pending;
    set({ pending: null });
    if (p && ok) apply(p.result, p.label);
    else if (p) get().toast('info', 'Change cancelled. Nothing was altered.');
  },
  undo: () => { const h = undo(get().history); if (h !== get().history) { set({ history: h, project: h.present, ...cleanSel(h.present, get()) }); get().set({ status: 'Undone' }); } },
  redo: () => { const h = redo(get().history); if (h !== get().history) { set({ history: h, project: h.present, ...cleanSel(h.present, get()) }); get().set({ status: 'Redone' }); } },
  setProject: (p, fileName = null, opts) => set({
    history: newHistory(p), project: p, fileName, savedProject: opts?.saved === false ? null : p, selection: [], selectedRef: null, tool: 'select', pick: null,
    isolate: null, pending: null, highlight: [], section: { enabled: false, axis: 0, offset: 0, flip: false },
  }),
  markSaved: (fileName) => set((s) => ({ savedProject: s.project, fileName: fileName === undefined ? s.fileName : fileName })),
  select: (ids, additive) => set((s) => {
    if (!additive) return { selection: ids };
    const cur = new Set(s.selection);
    for (const id of ids) { if (cur.has(id)) cur.delete(id); else cur.add(id); }
    return { selection: [...cur] };
  }),
  selectRef: (id) => set({ selectedRef: id }),
  setTool: (t) => { get().pick?.onCancel?.(); set({ tool: t, pick: null, snapLabel: '' }); },
  requestPick: (r) => set({ pick: r, snapLabel: '' }),
  set: (patch) => set(patch),
  toast: (kind, text) => { const id = toastId++; set((s) => ({ toasts: [...s.toasts.slice(-3), { id, kind, text }] })); setTimeout(() => get().dismissToast(id), kind === 'error' ? 9000 : 5000); },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

function cleanSel(p: Project, s: AppState) {
  return { selection: s.selection.filter((id) => p.components[id]), selectedRef: s.selectedRef && (p.references[s.selectedRef] || p.arrays[s.selectedRef]) ? s.selectedRef : null };
}
function apply(result: CommandResult, label: string) {
  const s = useApp.getState();
  const r = result.report;
  useApp.setState({ history: pushHistory(s.history, result.project, label), project: result.project, ...cleanSel(result.project, s) });
  for (const w of r.warnings.slice(0, 2)) s.toast('warn', w);
  if (r.conflicts.length) s.toast('warn', `${r.conflicts.length} locked or hand-edited piece${r.conflicts.length === 1 ? ' was' : 's were'} kept unchanged and flagged. See Checks.`);
}

export const isDirty = (s: AppState) => s.project !== s.savedProject;
/** Run a command outside React. */
export const run = (cmd: Command, label?: string) => useApp.getState().dispatch(cmd, label);
