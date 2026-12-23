import { HelpMenu, TutorialRoot, tip, useTutor } from '../tutorial';
import { ASSIST_LEVELS, AssistBar, AssistRoot, attempt, blocker, useAssist, useBlocker, whyProps, worldOf, type Guidance, type OpId } from '../assist';
import { TOOL_TITLE } from './tools';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LUMBER_SIZES, lookupLumber } from '../core/lumber/library';
import { buildInventory, inventoryCsv } from '../core/report/inventory';
import { buildCarpentryExample, buildCircularExample } from '../core/samples/examples';
import { buildKristensDeck } from '../core/samples/kristensDeck';
import type { Script } from '../core/samples/script';
import type { Precision } from '../core/units/length';
import { isDirty, useApp, type DisplayMode, type ToolId } from '../state/store';
import { clearAutosave, downloadText, duplicateProject, newProject, openProjectText, saveProject } from '../state/files';
import { viewportRef, type ViewPreset } from '../render/viewport';
import { LABEL_MODES, useLabels } from '../annotate';
import { Bottom, PRELIM } from './Bottom';
import { LeftPanel } from './LeftPanel';
import { RightPanel } from './RightPanel';
import { ViewportHost } from './ViewportHost';
import { LengthInput, Select, Toggle, useFmt } from './inputs';

import { UpdateNotice, UpdateSettings } from '../update/UpdateNotice';
declare const __APP_VERSION__: string;

const okToDiscard = () => useApp.getState().practice || !isDirty(useApp.getState()) || window.confirm('This project has changes that are not saved. Continue and lose them?');

export function loadSample(build: () => Script, label: string) {
  const s = useApp.getState();
  s.set({ status: `Building ${label} from its construction steps…` });
  setTimeout(() => {
    const t = performance.now();
    const script = build();
    s.setProject(script.project, null);
    const cam = script.project.cameras[0];
    requestAnimationFrame(() => { const vp = viewportRef.current; if (!vp) return; if (cam) vp.setCamera(cam.position, cam.target); else vp.view('overall'); });
    useApp.getState().set({ status: `${label}: ${script.log.length} construction steps → ${Object.keys(script.project.components).length} pieces, built in ${(performance.now() - t).toFixed(0)} ms` });
  }, 20);
}

function Rb({ tool, children, title, id }: { tool: ToolId; children: ReactNode; title?: string; id?: string }) {
  const cur = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  return <button type="button" className="rb" title={title ?? tip(id ?? `tool-${tool}`)} data-testid={id ?? `tool-${tool}`} aria-pressed={cur === tool} onClick={() => { setTool(cur === tool ? 'select' : tool); useApp.getState().set({ rightOpen: true }); }}>{children}</button>;
}
const Grp = ({ label, children }: { label: string; children: ReactNode }) => <div className="grp"><span className="grp-label">{label}</span>{children}</div>;
/**
 * A ribbon action. With `op`, its availability and its reason both come from the shared requirements table; `why`
 * gives a reason of its own. An unavailable action stays reachable and explains itself when it is pressed.
 */
function Act({ children, onClick, op, why, title, id, danger, pressed }: { children: ReactNode; onClick: () => void; op?: OpId | null; why?: Guidance | null; title?: string; id?: string; danger?: boolean; pressed?: boolean }) {
  const g = useBlocker(op ?? null) ?? why ?? null;
  return <button type="button" className={`rb${danger ? ' danger' : ''}`} title={g ? undefined : title ?? tip(id)} data-testid={id} aria-pressed={pressed} {...whyProps(g)} onClick={() => { if (g) attempt(g, 'bar', op ?? undefined); else onClick(); }}>{children}</button>;
}
const nothing = (id: string, title: string, text: string): Guidance => ({ id, severity: 'block', title, text, fixes: [] });
const NO_UNDO = nothing('undo:none', 'There is nothing to undo.', 'Nothing has been changed since this project was opened.');
const NO_REDO = nothing('redo:none', 'There is nothing to redo.', 'Redo puts back a change you have just undone.');
const NO_PINS = nothing('pins:none', 'There are no pinned measurements.', 'Measure a distance and press “Pin this measurement” to keep one on the drawing.');
/** The keyboard's way into the same check the buttons use. */
function tryOp(op: OpId, go: () => void) { const g = blocker(op, worldOf(useApp.getState())); if (g) attempt(g, 'bar', op); else go(); }

const VIEWS: [ViewPreset, string][] = [['overall', 'Overall'], ['overhead', 'Overhead'], ['front', 'Front'], ['rear', 'Rear'], ['left', 'Left'], ['right', 'Right'], ['underneath', 'Underneath'], ['isometric', 'Isometric'], ['framing', 'Framing']];
const MODES: [DisplayMode, string, string][] = [['shaded', 'Shaded', 'Solid colours by material'], ['edges', 'Edges', 'Line drawing'], ['framing', 'Framing', 'Hides decking and railings to show the frame'], ['xray', 'X-ray', 'See through everything'], ['kinds', 'By type', 'Colour posts, beams, joists… differently'], ['verification', 'By status', 'Colour by how sure each size is']];

function Ribbon({ onDialog }: { onDialog: (d: string) => void }) {
  const tab = useApp((s) => s.ribbon);
  const sel = useApp((s) => s.selection);
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const set = useApp((s) => s.set);
  const st = useApp();
  const vp = () => viewportRef.current;
  const first = sel[0] ? p.components[sel[0]] : undefined;
  // the group to take apart: the first selected piece that is in one
  const grouped = sel.map((id) => p.components[id]?.assemblyId).find((x) => x && p.assemblies[x]);
  switch (tab) {
    case 'Build': return (<div className="ribbon" data-testid="ribbon-build">
      <Grp label="Frame"><Rb tool="add-post">Post</Rb><Rb tool="add-beam">Beam</Rb><Rb tool="add-joist">Joist</Rb><Rb tool="add-rim">Rim joist</Rb><Rb tool="add-blocking">Blocking</Rb><Rb tool="add-footing">Footing</Rb></Grp>
      <Grp label="Finish"><Rb tool="add-decking">Decking</Rb><Rb tool="add-rail">Railing</Rb><Rb tool="add-baluster">Baluster</Rb><Rb tool="add-stair">Stair part</Rb></Grp>
      <Grp label="Other"><Rb tool="add-lumber">Lumber (any)</Rb><Rb tool="add-generic">Other object</Rb></Grp>
    </div>);
    case 'Layout': return (<div className="ribbon" data-testid="ribbon-layout">
      <Grp label="Draw"><Rb tool="ref-point">Point</Rb><Rb tool="ref-line">Line</Rb><Rb tool="ref-centerline">Centerline</Rb><Rb tool="ref-rect">Rectangle</Rb><Rb tool="ref-circle">Circle</Rb><Rb tool="ref-arc">Arc</Rb><Rb tool="ref-polygon">Polygon</Rb></Grp>
      <Grp label="From"><Rb tool="ref-offset" title="A line or circle a set distance from another">Offset</Rb><Rb tool="ref-ngon" title="Straight segments around a circle">Regular polygon</Rb><Rb tool="ref-radial" title="Evenly spaced lines out from a centre">Radial lines</Rb></Grp>
      <Grp label="Level"><Rb tool="ref-plane">Cutting plane</Rb><Rb tool="ref-elevation">Elevation</Rb></Grp>
    </div>);
    case 'Modify': return (<div className="ribbon" data-testid="ribbon-modify">
      <Grp label="Place"><Rb tool="select">Select</Rb><Rb tool="move">Move</Rb><Rb tool="rotate">Rotate</Rb><Rb tool="duplicate">Duplicate</Rb><Rb tool="align">Align / space</Rb><Rb tool="between">Fit between</Rb></Grp>
      <Grp label="Repeat"><Rb tool="linear-array">Row pattern</Rb><Rb tool="radial-array">Radial pattern</Rb></Grp>
      <Grp label="Organise">
        <Act id="act-group" op="act-group" onClick={() => { const name = window.prompt('Name for this assembly', 'Assembly'); if (name) dispatch({ type: 'group', ids: sel, name }, 'Group'); }}>Group</Act>
        <Act id="act-ungroup" op="act-ungroup" title={grouped ? `Takes “${p.assemblies[grouped]!.name}” apart. The pieces stay where they are.` : undefined} onClick={() => grouped && dispatch({ type: 'ungroup', assemblyId: grouped }, 'Ungroup')}>Ungroup</Act>
        <Act id="act-lock" op="act-lock" onClick={() => dispatch({ type: 'setLocked', ids: sel, locked: !first?.locked }, first?.locked ? 'Unlock' : 'Lock')}>{first?.locked ? 'Unlock' : 'Lock'}</Act>
        <Act id="act-hide" op="act-hide" onClick={() => dispatch({ type: 'setHidden', ids: sel, hidden: true }, 'Hide')}>Hide</Act>
        <Act id="act-isolate" op={st.isolate ? null : 'act-isolate'} pressed={!!st.isolate?.ids} onClick={() => set({ isolate: st.isolate ? null : { ids: sel } })}>{st.isolate ? 'Show all again' : 'Isolate'}</Act>
        <Act id="act-unhide" onClick={() => { const ids = Object.values(p.components).filter((c) => c.hidden).map((c) => c.id); if (ids.length) dispatch({ type: 'setHidden', ids, hidden: false }, 'Unhide all'); set({ isolate: null }); }}>Unhide all</Act>
        <Act id="act-delete" danger op="act-delete" onClick={() => dispatch({ type: 'delete', ids: sel }, 'Delete')}>Delete</Act>
      </Grp>
    </div>);
    case 'Cut': return (<div className="ribbon" data-testid="ribbon-cut">
      <Grp label="Saw"><Rb tool="cut-cross" title="Trim to length, square cut, miter, bevel or compound">Crosscut / miter / bevel</Rb><Rb tool="cut-rip">Rip</Rb><Rb tool="cut-split">Cut in two</Rb></Grp>
      <Grp label="Shape"><Rb tool="cut-notch">Notch</Rb><Rb tool="cut-hole">Drill</Rb></Grp>
      <Grp label="Fit"><Rb tool="cut-ref" title="Cut boards where a layout line or plane crosses them">Cut to line</Rb><Rb tool="cut-boundary" title="Trim many boards to a circle or outline at once">Trim to boundary</Rb></Grp>
    </div>);
    case 'Measure': return (<div className="ribbon" data-testid="ribbon-measure">
      <Grp label="Tape"><Rb tool="measure">Distance</Rb><Rb tool="measure-angle">Angle</Rb><Act id="clear-pinned" why={p.pinned.length ? null : NO_PINS} onClick={() => { for (const m of p.pinned) dispatch({ type: 'unpinMeasure', id: m.id }, 'Clear pinned'); }}>Clear pinned</Act></Grp>
      <Grp label="Look"><Rb tool="section">Section cut</Rb></Grp>
      <Grp label="Records"><Act id="open-register" onClick={() => set({ bottomTab: 'register' })}>Measurement register</Act><Act id="open-checks" onClick={() => set({ bottomTab: 'checks' })}>Check the model</Act><Act id="open-inventory" onClick={() => set({ bottomTab: 'inventory' })}>Materials list</Act></Grp>
    </div>);
    case 'View': return (<div className="ribbon" data-testid="ribbon-view">
      <Grp label="Look from">{VIEWS.map(([v, l]) => <Act key={v} id={`view-${v}`} onClick={() => vp()?.view(v)}>{l}</Act>)}</Grp>
      <Grp label="Camera">
        <Act id="view-ortho" pressed={st.ortho} title="Parallel view: no perspective, true to scale" onClick={() => set({ ortho: !st.ortho })}>{st.ortho ? 'Parallel' : 'Perspective'}</Act>
        <Act id="view-fit" onClick={() => vp()?.fit()}>Fit all</Act>
        <Act id="view-focus" op="view-focus" onClick={() => vp()?.fit(sel)}>Zoom to selection</Act>
        <Act id="view-orbit" op="view-orbit" title="Turn the view around the selected piece" onClick={() => vp()?.orbitAround(sel)}>Orbit selection</Act>
        <Act id="view-reset" onClick={() => { set({ ortho: false, displayMode: 'shaded', isolate: null }); vp()?.view('overall'); }}>Reset</Act>
      </Grp>
      <Grp label="Show as">{MODES.map(([m, l, t]) => <Act key={m} id={`mode-${m}`} title={t} pressed={st.displayMode === m} onClick={() => set({ displayMode: m })}>{l}</Act>)}</Grp>
      <Grp label="Saved">
        <Act id="view-save" onClick={() => { const c = vp()?.cameraState(); const name = c && window.prompt('Name for this view', `View ${p.cameras.length + 1}`); if (c && name) dispatch({ type: 'saveCamera', camera: { name, position: c.position, target: c.target, ortho: c.ortho, zoom: c.zoom } }, 'Save view'); }}>Save this view</Act>
        {p.cameras.map((c) => <Act key={c.id} onClick={() => { set({ ortho: c.ortho }); vp()?.setCamera(c.position, c.target); }}>{c.name}</Act>)}
      </Grp>
    </div>);
    case 'Export': return (<div className="ribbon" data-testid="ribbon-export">
      <Grp label="Project"><Act id="file-saveas" onClick={() => void saveProject(true)}>Save as…</Act><Act id="file-duplicate" onClick={duplicateProject}>Duplicate project</Act></Grp>
      <Grp label="Lists">
        <Act id="export-csv" onClick={() => downloadText(`${p.name} - materials.csv`, inventoryCsv(p, buildInventory(p)), 'text/csv')}>Materials list (CSV)</Act>
        <Act onClick={() => set({ bottomTab: 'inventory' })}>Show materials</Act><Act onClick={() => set({ bottomTab: 'register' })}>Show measurements</Act>
      </Grp>
      <Grp label="Picture"><Act id="export-png" onClick={() => { const url = vp()?.snapshot(); if (!url) return; const a = document.createElement('a'); a.href = url; a.download = `${p.name}.png`; a.click(); }}>Save picture of the view (PNG)</Act></Grp>
      <span className="prelim" style={{ alignSelf: 'center' }}>{PRELIM}</span>
    </div>);
    default: return <SettingsRibbon onDialog={onDialog} />;
  }
}

function SettingsRibbon({ onDialog }: { onDialog: (d: string) => void }) {
  const p = useApp((s) => s.project);
  const st = useApp();
  const dispatch = useApp((s) => s.dispatch);
  const upd = (patch: Partial<typeof p.settings>) => dispatch({ type: 'updateSettings', patch }, 'Settings');
  const labelMode = useLabels((l) => l.mode);
  const assist = useAssist((a) => a.level);
  return (<div className="ribbon" data-testid="ribbon-settings">
    <Grp label="Sizes">
      <label>Show to nearest</label>
      <Select id="set-precision" value={String(p.settings.displayPrecision)} onChange={(x) => upd({ displayPrecision: (x === 'decimal' ? 'decimal' : Number(x)) as Precision })} options={[['2', '1/2"'], ['4', '1/4"'], ['8', '1/8"'], ['16', '1/16"'], ['32', '1/32"'], ['64', '1/64"'], ['decimal', 'Decimal inches']] as const} />
      <Select id="set-style" value={p.settings.lengthStyle} onChange={(lengthStyle) => upd({ lengthStyle })} options={[['ft-in', "Feet & inches (12' 6\")"], ['in', 'Inches only (150")'], ['mm', 'Millimetres']] as const} />
    </Grp>
    <Grp label="Grid">
      <Toggle id="set-grid" on={p.settings.gridVisible} onChange={(gridVisible) => upd({ gridVisible })}>Grid</Toggle>
      <div style={{ width: 90 }}><LengthInput id="set-grid-spacing" value={p.settings.gridSpacing} min={1e-6} onCommit={(gridSpacing) => upd({ gridSpacing })} /></div>
      <Toggle id="set-snap" on={st.snapping} onChange={(snapping) => st.set({ snapping })} title="Snap to corners, edges, centres and layout lines. Hold Shift to switch it off for one click.">Snapping</Toggle>
    </Grp>
    <Grp label="Guide">
      <label htmlFor="set-labels">Labels</label>
      <span title="Automatic: name labels appear for whatever the open tool, form or lesson is asking about. Tutorial only: only during a lesson. Selected objects: only what is selected. Off: none."><Select id="set-labels" value={labelMode} onChange={(m) => useLabels.getState().setMode(m)} options={LABEL_MODES} /></span>
      <label htmlFor="set-assist">Help</label>
      <span title="Guided: explains what is missing and offers buttons to put it right, with extra notes. Standard: explains and offers buttons only when something cannot go ahead. Minimal: a short reason only. Lessons always explain."><Select id="set-assist" value={assist} onChange={(l) => useAssist.getState().setLevel(l)} options={ASSIST_LEVELS} /></span>
    </Grp>
    <Grp label="Graphics">
      <Select id="set-graphics" value={st.graphics} onChange={(graphics) => st.set({ graphics })} options={[['performance', 'Performance'], ['balanced', 'Balanced'], ['high', 'High quality']] as const} />
      <Act id="open-diagnostics" onClick={() => st.set({ bottomTab: 'diagnostics' })}>Performance panel</Act>
    </Grp>
    <Grp label="Updates"><UpdateSettings /></Grp>
    <Grp label="Shop">
      <Act id="open-lumber" onClick={() => onDialog('lumber')}>Lumber sizes…</Act>
      <Act id="reset-workspace" onClick={() => { st.set({ leftOpen: true, rightOpen: true, bottomTab: 'none', displayMode: 'shaded', ortho: false, isolate: null, ribbon: 'Build', section: { enabled: false, axis: 0, offset: 0, flip: false } }); st.setTool('select'); viewportRef.current?.view('overall'); }}>Reset workspace</Act>
      <Act id="open-about" onClick={() => onDialog('about')}>About</Act>
    </Grp>
  </div>);
}

function LumberDialog({ onClose }: { onClose: () => void }) {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const ov = p.settings.lumberOverrides;
  const setSize = (nominal: string, k: 'thickness' | 'width', x: number) => {
    const cur = lookupLumber(nominal, ov)!;
    dispatch({ type: 'updateSettings', patch: { lumberOverrides: { ...ov, [nominal]: { thickness: cur.thickness, width: cur.width, [k]: x } } } }, 'Lumber sizes');
  };
  const reset = (nominal: string) => { const { [nominal]: _gone, ...rest } = ov; void _gone; dispatch({ type: 'updateSettings', patch: { lumberOverrides: rest } }, 'Lumber sizes'); };
  return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="Lumber sizes"><div className="dialog">
      <h2>Lumber sizes for this project</h2>
      <div className="body">
        <p className="hint">Standard dressed sizes are filled in. If the lumber on site measures differently (rough-sawn, old stock, a different mill), type what you actually measure. New pieces use these sizes; pieces already in the model keep theirs until you change their size.</p>
        <table><thead><tr><th>Nominal</th><th>Actual thickness</th><th>Actual width</th><th /></tr></thead><tbody>
          {LUMBER_SIZES.map((s) => { const cur = lookupLumber(s.nominal, ov)!; return (
            <tr key={s.nominal}><td>{s.nominal.replace('x', ' × ')}{ov[s.nominal] && <span className="tag warn">measured</span>}</td>
              <td><LengthInput value={cur.thickness} min={1e-6} onCommit={(x) => setSize(s.nominal, 'thickness', x)} /></td>
              <td><LengthInput value={cur.width} min={1e-6} onCommit={(x) => setSize(s.nominal, 'width', x)} /></td>
              <td>{ov[s.nominal] && <button type="button" className="btn small" onClick={() => reset(s.nominal)}>Standard</button>}</td></tr>); })}
        </tbody></table>
      </div>
      <div className="foot"><button type="button" className="btn primary" onClick={onClose}>Done</button></div>
    </div></div>
  );
}

function Dialogs({ dialog, onClose }: { dialog: string | null; onClose: () => void }) {
  const pending = useApp((s) => s.pending);
  const recovery = useApp((s) => s.recovery);
  const confirm = useApp((s) => s.confirmPending);
  const set = useApp((s) => s.set);
  if (pending) {
    const r = pending.result.report;
    return (
      <div className="scrim" role="dialog" aria-modal="true" aria-label="Review change" data-testid="pending-dialog"><div className="dialog" data-testid="pending-box">
        <h2>Review before changing: {pending.label}</h2>
        <div className="body">
          <p>This change would update <b>{r.updated.length}</b> piece{r.updated.length === 1 ? '' : 's'}{r.created.length ? `, add ${r.created.length}` : ''}{r.removed.length ? `, remove ${r.removed.length}` : ''}.</p>
          <p><b>{r.conflicts.length}</b> piece{r.conflicts.length === 1 ? ' is' : 's are'} locked or hand-edited and will <b>not</b> be changed. {r.conflicts.length === 1 ? 'It' : 'They'} will be flagged so you can decide what to do:</p>
          <table><thead><tr><th>Piece</th><th>Why it is kept as it is</th></tr></thead><tbody>{r.conflicts.slice(0, 60).map((c) => <tr key={c.id}><td>{c.name}</td><td>{c.reason}</td></tr>)}</tbody></table>
          {r.conflicts.length > 60 && <p className="hint">…and {r.conflicts.length - 60} more.</p>}
          <p className="hint">Nothing has been changed yet. If you apply it, Undo puts everything back in one step.</p>
        </div>
        <div className="foot"><button type="button" className="btn" data-testid="pending-cancel" onClick={() => confirm(false)}>Cancel — change nothing</button><button type="button" className="btn primary" data-testid="pending-apply" onClick={() => confirm(true)}>Apply, keeping those pieces as they are</button></div>
      </div></div>
    );
  }
  if (recovery) return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="Recover work" data-testid="recovery-dialog"><div className="dialog">
      <h2>Recover unsaved work?</h2>
      <div className="body"><p>Timberwright kept a safety copy of <b>{recovery.name}</b> from {new Date(recovery.savedAt).toLocaleString()}. It was not saved to a file before the program closed.</p></div>
      <div className="foot">
        <button type="button" className="btn" data-testid="recovery-discard" onClick={() => { void clearAutosave(); set({ recovery: null }); }}>Discard it</button>
        <button type="button" className="btn primary" data-testid="recovery-restore" onClick={() => { const ok = openProjectText(recovery.text, null); if (ok) useApp.setState({ savedProject: null }); set({ recovery: null }); }}>Recover it</button>
      </div>
    </div></div>
  );
  if (dialog === 'lumber') return <LumberDialog onClose={onClose} />;
  if (dialog === 'about') return (
    <div className="scrim" role="dialog" aria-modal="true" aria-label="About"><div className="dialog">
      <h2>Timberwright {__APP_VERSION__}</h2>
      <div className="body">
        <p>A drawing board for carpentry: place real lumber sizes, cut them the way a saw does, and check the measurements.</p>
        <p><b>What it is not.</b> Timberwright does not work out loads, spans, footing sizes, fastening or building-code compliance, and it never approves a design. Every drawing is a planning aid. Have structural work reviewed by a qualified person and your local building department.</p>
        <p>Everything stays on this computer. The program does not use the internet.</p>
      </div>
      <div className="foot"><button type="button" className="btn primary" onClick={onClose}>Close</button></div>
    </div></div>
  );
  return null;
}

function StatusBar() {
  const st = useApp();
  const fmt = useFmt();
  const n = st.selection.length;
  const one = n === 1 ? st.project.components[st.selection[0]!] : undefined;
  const prec = st.project.settings.displayPrecision;
  return (
    <footer className="statusbar" data-testid="statusbar">
      <span className="grow" data-testid="status-text">{st.pick ? st.pick.prompt : st.status}</span>
      {st.snapLabel && <span>Snap: <b data-testid="snap-label">{st.snapLabel}</b></span>}
      <span data-testid="status-selection">{n === 0 ? 'Nothing selected' : one ? <><b>{one.name}</b> · {fmt(one.stock.length)}</> : <b>{n} pieces selected</b>}</span>
      <span>Nearest {prec === 'decimal' ? '0.001"' : `1/${prec}"`}</span>
      <button type="button" className="sbtn" aria-pressed={st.snapping} onClick={() => st.set({ snapping: !st.snapping })}>Snap {st.snapping ? 'on' : 'off'}</button>
      <button type="button" className="sbtn" data-testid="status-reports" aria-pressed={st.bottomTab !== 'none'} onClick={() => st.set({ bottomTab: st.bottomTab === 'none' ? 'inventory' : 'none' })}>Lists</button>
      <span>{st.kernelReady ? '' : 'Starting the cutting engine…'}</span>
      <span data-testid="status-saved">{isDirty(st) ? 'Not saved' : 'Saved'}</span>
    </footer>
  );
}

const undoIt = () => { const s = useApp.getState(); if (s.history.past.length) s.undo(); else attempt(NO_UNDO, 'bar'); };
const redoIt = () => { const s = useApp.getState(); if (s.history.future.length) s.redo(); else attempt(NO_REDO, 'bar'); };
const TABS = ['Build', 'Layout', 'Modify', 'Cut', 'Measure', 'View', 'Export', 'Settings'];

export function App({ webgl }: { webgl: boolean }) {
  const st = useApp();
  const inLesson = useTutor((t) => t.screen === 'lesson');
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const open = () => { if (okToDiscard()) fileInput.current?.click(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); void saveProject(e.shiftKey); return; }
      if (mod && k === 'o') { e.preventDefault(); open(); return; }
      if (typing) return;
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redoIt(); else undoIt(); return; }
      if (mod && k === 'y') { e.preventDefault(); redoIt(); return; }
      if (mod && k === 'a') { e.preventDefault(); s.select(Object.keys(s.project.components)); return; }
      if (mod && k === 'd') { e.preventDefault(); tryOp('duplicate', () => { s.setTool('duplicate'); s.set({ rightOpen: true }); }); return; }
      if (mod) return;
      if (e.key === 'Escape') { if (s.pick) { s.pick.onCancel?.(); s.requestPick(null); } else if (s.tool !== 'select') s.setTool('select'); else { s.select([]); s.selectRef(null); } return; }
      if (e.key === 'Delete' || (e.key === 'Backspace' && s.selection.length)) { e.preventDefault(); tryOp('act-delete', () => s.dispatch({ type: 'delete', ids: s.selection }, 'Delete')); return; }
      if (k === 'f') { viewportRef.current?.fit(s.selection.length ? s.selection : undefined); return; }
      if (k === 'l') { const l = useLabels.getState(); if (l.mode === 'off') l.setMode('auto'); else l.setHidden(!l.hidden); return; }
      if (k === 'm') { s.setTool('move'); s.set({ rightOpen: true }); return; }
      if (k === 'r') { s.setTool('rotate'); s.set({ rightOpen: true }); return; }
      if (k === 't') { s.setTool('measure'); s.set({ rightOpen: true }); return; }
      if (k === 'h') { tryOp('act-hide', () => s.dispatch({ type: 'setHidden', ids: s.selection, hidden: true }, 'Hide')); return; }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { document.title = `${isDirty(st) ? '• ' : ''}${st.fileName ?? st.project.name} — Timberwright`; }, [st]);

  const canUndo = st.history.past.length > 0, canRedo = st.history.future.length > 0;
  return (
    <div className="app" onClick={() => menu && setMenu(false)}>
      <div className="top-rows">
      <header className="topbar" data-testid="topbar">
        <span className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 22 L16 8 L27 22" fill="none" stroke="#e08a2e" strokeWidth="4" /><path d="M9 25h14" stroke="#e9e2d0" strokeWidth="3" /></svg>Timberwright</span>
        <button type="button" className="tb" data-testid="file-new" onClick={() => { if (okToDiscard()) { newProject(); viewportRef.current?.view('overall'); } }}>New</button>
        <button type="button" className="tb" data-testid="file-open" onClick={open}>Open</button>
        <button type="button" className="tb" data-testid="file-save" title="Save (Ctrl+S)" onClick={() => void saveProject(false)}>Save</button>
        <span className="sep" />
        <button type="button" className="tb" data-testid="undo" title={canUndo ? 'Undo (Ctrl+Z)' : undefined} {...whyProps(canUndo ? null : NO_UNDO)} onClick={undoIt}>↶ Undo</button>
        <button type="button" className="tb" data-testid="redo" title={canRedo ? 'Redo (Ctrl+Y)' : undefined} {...whyProps(canRedo ? null : NO_REDO)} onClick={redoIt}>↷ Redo</button>
        <span className="sep" />
        <div role="tablist" style={{ display: 'flex', alignSelf: 'flex-end' }}>
          {TABS.map((t) => <button key={t} type="button" role="tab" className="tab" data-testid={`tab-${t.toLowerCase()}`} aria-selected={st.ribbon === t} onClick={() => st.set({ ribbon: t })}>{t}</button>)}
        </div>
        <span className="sep" />
        <div className="menu">
          <button type="button" className="tb" data-testid="examples" aria-haspopup="menu" aria-expanded={menu} onClick={(e) => { e.stopPropagation(); setMenu(!menu); }}>Examples ▾</button>
          {menu && (
            <div className="menu-list" role="menu">
              <button type="button" role="menuitem" data-testid="sample-deck" onClick={() => okToDiscard() && loadSample(buildKristensDeck, "Kristen's Deck")}>Kristen's pool deck<small>Preliminary layout: existing deck, stairs, pool, full walkway</small></button>
              <button type="button" role="menuitem" data-testid="sample-cuts" onClick={() => okToDiscard() && loadSample(buildCarpentryExample, 'Basic cuts')}>Basic carpentry cuts<small>Trim, miter, bevel, compound cut, notch</small></button>
              <button type="button" role="menuitem" data-testid="sample-circle" onClick={() => okToDiscard() && loadSample(buildCircularExample, 'Circular walkway')}>Circular walkway<small>Radial framing and decking trimmed to a circle</small></button>
            </div>
          )}
        </div>
        <HelpMenu onAbout={() => setDialog('about')} />
        {st.practice && <span className="practice-chip" data-testid="practice-chip" title="This is a disposable practice project. Your own project is set aside and comes back when you leave the tutorial.">Tutorial Practice</span>}
        <span className="title" data-testid="title">{st.fileName ?? st.project.name}{isDirty(st) ? ' •' : ''}</span>
      </header>
      <UpdateNotice />
      </div>
      <Ribbon onDialog={setDialog} />
      <div className="work">
        <LeftPanel />
        <div className="center"><ViewportHost webgl={webgl} /><AssistBar inLesson={inLesson} toolName={st.tool === 'select' ? null : TOOL_TITLE[st.tool] ?? null} /></div>
        <RightPanel />
      </div>
      <Bottom />
      <StatusBar />
      <input ref={fileInput} type="file" accept=".timberwright,application/json" data-testid="file-input" style={{ display: 'none' }} onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (f) void f.text().then((text) => { if (openProjectText(text, f.name)) requestAnimationFrame(() => viewportRef.current?.view('overall')); });
      }} />
      <Dialogs dialog={dialog} onClose={() => setDialog(null)} />
      <TutorialRoot />
      <AssistRoot />
      <div className="toasts" aria-live="polite">{st.toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`} data-testid="toast"><span style={{ flex: 1 }}>{t.text}</span><button type="button" aria-label="Dismiss" onClick={() => st.dismissToast(t.id)}>×</button></div>)}</div>
    </div>
  );
}
