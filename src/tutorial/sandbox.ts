/**
 * Practice isolation. Before the first practical lesson the whole working session is set aside by reference
 * (the project data is immutable, so this is exact and costs nothing) and put back when the tutorial ends.
 */
import type { CameraPose } from './types';
import { viewportRef } from '../render/viewport';
import { autosaveNow, getFileHandle, setFileHandle, setHeldDirtyProbe } from '../state/files';
import { useApp, type AppState } from '../state/store';

type Held = Pick<AppState, 'history' | 'project' | 'fileName' | 'savedProject' | 'selection' | 'selectedRef' | 'tool' | 'displayMode' | 'ortho' | 'snapping' | 'isolate' | 'section' | 'leftOpen' | 'rightOpen' | 'ribbon' | 'bottomTab' | 'highlight' | 'graphics'>
  & { camera: (CameraPose & { ortho: boolean }) | null; handle: unknown };

let held: Held | null = null;
export const isPracticing = () => held !== null;
export const heldProjectName = () => held?.project.name ?? null;

/** Set the user's session aside. Safe to call when already practising (does nothing). */
export async function enterPractice(): Promise<void> {
  if (held) return;
  // make sure the safety copy holds the user's latest work BEFORE practice starts; nothing is written during practice
  await autosaveNow();
  const s = useApp.getState();
  s.pick?.onCancel?.();
  held = {
    history: s.history, project: s.project, fileName: s.fileName, savedProject: s.savedProject, selection: s.selection, selectedRef: s.selectedRef,
    tool: s.tool, displayMode: s.displayMode, ortho: s.ortho, snapping: s.snapping, isolate: s.isolate, section: s.section,
    leftOpen: s.leftOpen, rightOpen: s.rightOpen, ribbon: s.ribbon, bottomTab: s.bottomTab, highlight: s.highlight, graphics: s.graphics,
    camera: viewportRef.current?.cameraState() ?? null, handle: getFileHandle(),
  };
  setFileHandle(null);
  setHeldDirtyProbe(() => !!held && held.project !== held.savedProject);
  useApp.setState({ practice: true });
}

/** Put the user's session back exactly as it was. */
export function leavePractice(): void {
  if (!held) return;
  const h = held; held = null;
  const s = useApp.getState();
  s.pick?.onCancel?.();
  const { camera, handle, graphics: _g, ...state } = h; void _g; // the graphics preset is the user's to change at any time; keep the current one
  useApp.setState({ ...state, pick: null, pending: null, practice: false, snapLabel: '', status: 'Back in your own project' });
  setFileHandle(handle);
  setHeldDirtyProbe(null);
  const vp = viewportRef.current;
  vp?.setGuide([]);
  if (vp && camera) requestAnimationFrame(() => vp.setCamera(camera.position, camera.target));
}
