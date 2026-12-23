/** Local project files, autosave and crash recovery. Nothing leaves the computer. */
import { FILE_EXTENSION, parseProject, serializeProject } from '../core/io/format';
import { emptyProject, type Project } from '../core/model/types';
import { isDirty, useApp } from './store';

type SaveHandle = { createWritable: () => Promise<{ write: (d: string) => Promise<void>; close: () => Promise<void> }>; name: string };
let handle: SaveHandle | null = null;
/** The file the current project was last saved to (held aside and put back around tutorial practice). */
export const getFileHandle = (): unknown => handle;
export const setFileHandle = (h: unknown) => { handle = h as SaveHandle | null; };
/** Set by the tutorial: reports whether the project held aside during practice has unsaved changes. */
let heldDirty: (() => boolean) | null = null;
export const setHeldDirtyProbe = (fn: (() => boolean) | null) => { heldDirty = fn; };

const safeName = (name: string) => (name.replace(/[^\w\- ()']+/g, '').trim() || 'project') + FILE_EXTENSION;

function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export const downloadText = download;

/** Save. The project is serialised and validated FIRST; an invalid result never reaches the existing file. */
export async function saveProject(saveAs = false): Promise<boolean> {
  const s = useApp.getState();
  let text: string;
  try { text = serializeProject(s.project); } catch (e) { s.toast('error', e instanceof Error ? e.message : 'Could not save.'); return false; }
  const picker = (window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<SaveHandle> }).showSaveFilePicker;
  try {
    if (picker && (saveAs || !handle)) {
      handle = await picker({ suggestedName: safeName(s.project.name), types: [{ description: 'Timberwright project', accept: { 'application/json': [FILE_EXTENSION] } }] });
    }
    if (handle && picker) {
      const w = await handle.createWritable(); // writes to a temporary file and swaps it in on close
      await w.write(text); await w.close();
      s.markSaved(handle.name);
    } else {
      download(s.fileName ?? safeName(s.project.name), text);
      s.markSaved(s.fileName ?? safeName(s.project.name));
    }
    // A practice project never touches the safety copy of the user's own work.
    if (!s.practice) await clearAutosave();
    s.set({ status: 'Project saved' });
    s.toast('info', 'Project saved.');
    return true;
  } catch (e) {
    if ((e as { name?: string }).name === 'AbortError') return false;
    s.toast('error', `Could not save: ${e instanceof Error ? e.message : String(e)}. Your previous file was not changed.`);
    return false;
  }
}

export function openProjectText(text: string, fileName: string | null): boolean {
  const s = useApp.getState();
  try {
    const p = parseProject(text);
    handle = null;
    s.setProject(p, fileName);
    s.set({ status: `Opened ${fileName ?? p.name}` });
    return true;
  } catch (e) {
    s.toast('error', e instanceof Error ? e.message : 'That file could not be opened.');
    return false;
  }
}
export function newProject() { handle = null; useApp.getState().setProject(emptyProject(), null); }
export function duplicateProject() {
  const s = useApp.getState();
  const copy: Project = { ...s.project, id: emptyProject().id, name: `${s.project.name} (copy)`, createdAt: new Date().toISOString() };
  handle = null;
  s.setProject(copy, null, { saved: false });
  s.toast('info', 'This is now a separate copy. Use Save to give it its own file.');
}

// ───────── autosave / recovery (IndexedDB) ─────────
const DB = 'timberwright', STORE = 'autosave', KEY = 'current';
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(STORE, mode); const rq = fn(t.objectStore(STORE)); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
}
export interface AutosaveRecord { name: string; savedAt: string; text: string }
let lastAutosaved: Project | null = null;
export async function autosaveNow(): Promise<boolean> {
  const s = useApp.getState();
  if (s.practice) return false; // tutorial practice is never written over the user's recovery copy
  if (!isDirty(s) || s.project === lastAutosaved) return false;
  try {
    const text = serializeProject(s.project);
    await idb('readwrite', (st) => st.put({ name: s.project.name, savedAt: new Date().toISOString(), text } satisfies AutosaveRecord, KEY));
    lastAutosaved = s.project;
    return true;
  } catch { return false; }
}
export async function readAutosave(): Promise<AutosaveRecord | null> { try { return (await idb<AutosaveRecord | undefined>('readonly', (st) => st.get(KEY))) ?? null; } catch { return null; } }
export async function clearAutosave(): Promise<void> { try { await idb('readwrite', (st) => st.delete(KEY)); } catch { /* ignore */ } }

export function startAutosave(intervalMs = 15000) {
  const timer = setInterval(() => { void autosaveNow(); }, intervalMs);
  const onHide = () => { if (document.visibilityState === 'hidden') void autosaveNow(); };
  const onUnload = (e: BeforeUnloadEvent) => { void autosaveNow(); const st = useApp.getState(); if (st.practice ? !!heldDirty?.() : isDirty(st)) { e.preventDefault(); e.returnValue = ''; } };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('beforeunload', onUnload);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('beforeunload', onUnload); };
}
