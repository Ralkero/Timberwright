import { useEffect, useMemo, useState } from 'react';
import { buildInventory, inventoryCsv, summarizeInventory } from '../core/report/inventory';
import { ISSUE_LABEL, runChecks, type Issue } from '../core/validate/checks';
import { materialById } from '../core/lumber/library';
import { KIND_LABEL, VERIFICATION_LABEL, type ComponentKind, type Measurement, type Verification } from '../core/model/types';
import { formatLength } from '../core/units/length';
import { useApp, type GraphicsPreset } from '../state/store';
import { downloadText } from '../state/files';
import { viewportRef, type ViewStats } from '../render/viewport';
import { AngleInput, CountInput, OptLengthInput, Select, TextInput, Toggle, useFmt } from './inputs';

const TABS = [['inventory', 'Materials'], ['register', 'Measurements'], ['checks', 'Checks'], ['diagnostics', 'Performance']] as const;
export const PRELIM = 'PRELIMINARY — for planning only. Not an engineering review, not a code-compliance check, and not a shopping list.';

export function Bottom() {
  const tab = useApp((s) => s.bottomTab);
  const set = useApp((s) => s.set);
  if (tab === 'none') return null;
  return (
    <section className="bottom" data-testid="bottom-panel">
      <div className="bottom-head" role="tablist">
        {TABS.map(([id, label]) => <button key={id} type="button" role="tab" className="btn small" aria-pressed={tab === id} data-testid={`bottom-tab-${id}`} onClick={() => set({ bottomTab: id })}>{label}</button>)}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn small" data-testid="bottom-close" onClick={() => set({ bottomTab: 'none' })}>Close ✕</button>
      </div>
      <div className="bottom-body">{tab === 'inventory' ? <Inventory /> : tab === 'register' ? <Register /> : tab === 'checks' ? <Checks /> : <Diagnostics />}</div>
    </section>
  );
}

function Inventory() {
  const p = useApp((s) => s.project);
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const fmt = useFmt();
  const [withRef, setWithRef] = useState(false);
  const [summary, setSummary] = useState(false);
  const ready = useApp((s) => s.kernelReady);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => buildInventory(p, { includeReference: withRef }), [p.components, p.assemblies, withRef, ready]);
  const sum = useMemo(() => summarizeInventory(rows), [rows]);
  const sel = useMemo(() => new Set(selection), [selection]);
  const ft = (x: number) => `${(x / 12).toFixed(1)} ft`;
  return (
    <>
      <div className="row">
        <span className="prelim">{PRELIM}</span>
        <Toggle id="inv-summary" on={summary} onChange={setSummary}>Totals by size</Toggle>
        <Toggle id="inv-ref" on={withRef} onChange={setWithRef}>Include existing / site items</Toggle>
        <button type="button" className="btn small" data-testid="inv-csv" onClick={() => downloadText(`${p.name} - materials.csv`, inventoryCsv(p, rows), 'text/csv')}>Export CSV</button>
        <span className="hint" data-testid="inv-count">{rows.length} pieces</span>
      </div>
      {summary ? (
        <table data-testid="inv-summary-table"><thead><tr><th>Size</th><th>Material</th><th>Pieces</th><th>Total finished length</th><th>Total modelled stock</th></tr></thead>
          <tbody>{sum.map((r) => <tr key={`${r.nominal}|${r.material}`}><td>{r.nominal}</td><td>{r.material}</td><td>{r.count}</td><td>{ft(r.totalFinished)}</td><td>{ft(r.totalStock)}</td></tr>)}</tbody></table>
      ) : (
        <table data-testid="inv-table"><thead><tr><th>Piece</th><th>Type</th><th>Size</th><th>Actual</th><th>Stock length (modelled)</th><th>Finished length</th><th>Buy length (estimate)</th><th>Material</th><th>Assembly</th><th>Cuts</th></tr></thead>
          <tbody>{rows.slice(0, 1500).map((r) => (
            <tr key={r.id} data-testid="inv-row" className={`click${sel.has(r.id) ? ' sel' : ''}`} onClick={(e) => { select([r.id], e.shiftKey || e.ctrlKey); }} onDoubleClick={() => viewportRef.current?.fit([r.id])}>
              <td>{r.name}{r.reference && <span className="tag blue">existing</span>}</td><td>{KIND_LABEL[r.kind as ComponentKind] ?? r.kind}</td><td>{r.nominal}</td><td>{fmt(r.actualThickness)} × {fmt(r.actualWidth)}</td>
              <td>{fmt(r.stockLength)}</td><td>{fmt(r.finishedLength)}</td><td>{r.suggestedStock ? `${r.suggestedStock / 12} ft` : '—'}</td><td>{r.material}</td><td>{r.assembly}</td><td>{r.cuts}</td>
            </tr>))}</tbody></table>
      )}
      {rows.length > 1500 && <p className="hint">Showing the first 1,500 rows. The CSV export has all {rows.length}.</p>}
      <p className="hint">"Stock length" is the board as modelled; "finished length" is after its cuts; "buy length" is only the next standard length up. Waste, defects, saw kerf and combining short pieces from one board are not worked out.</p>
    </>
  );
}

const STATUS_OPTS = Object.entries(VERIFICATION_LABEL) as [Verification, string][];
function Register() {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const set = useApp((s) => s.set);
  const [filter, setFilter] = useState<'all' | 'open' | 'critical' | Verification>('all');
  const [hot, setHot] = useState<string | null>(null);
  const all = Object.values(p.measurements);
  const open = (m: Measurement) => m.value === null || m.status !== 'field-verified';
  const rows = all.filter((m) => (filter === 'all' ? true : filter === 'open' ? open(m) : filter === 'critical' ? !!m.critical : m.status === filter));
  const upd = (m: Measurement, patch: Partial<Omit<Measurement, 'id'>>) => dispatch({ type: 'updateMeasurement', id: m.id, patch }, `Change "${m.name}"`);
  const show = (m: Measurement) => {
    setHot(m.id);
    const ids = m.bindings.filter((b) => b.target === 'component').map((b) => b.id);
    const arr = m.bindings.filter((b) => b.target === 'array').flatMap((b) => p.arrays[b.id]?.sourceIds ?? []);
    const ref = m.bindings.find((b) => b.target === 'reference');
    set({ highlight: [...ids, ...arr] });
    useApp.getState().selectRef(ref ? ref.id : null);
  };
  useEffect(() => () => set({ highlight: [] }), [set]);
  const csv = () => {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [['Name', 'Value (inches / degrees / count)', 'Shown as', 'Unit', 'Status', 'Critical', 'Source', 'Notes', 'Drives'].map(q).join(',')];
    for (const m of all) lines.push([m.name, m.value === null ? '' : String(m.value), m.value === null ? 'NOT MEASURED' : m.unit === 'length' ? formatLength(m.value) : String(m.value), m.unit, VERIFICATION_LABEL[m.status], m.critical ? 'yes' : '', m.source, m.notes ?? '', String(m.bindings.length)].map(q).join(','));
    downloadText(`${p.name} - measurements.csv`, lines.join('\r\n'), 'text/csv');
  };
  const missing = all.filter((m) => m.value === null).length, unverified = all.filter((m) => m.status !== 'field-verified').length;
  return (
    <>
      <div className="row">
        <span className="prelim" data-testid="register-summary">{all.length} entries · {unverified} not yet field-verified · {missing} with no value · {all.filter((m) => m.critical && open(m)).length} critical still open</span>
        <Select id="register-filter" value={filter} onChange={setFilter} options={[['all', 'Show all'], ['open', 'Still to verify'], ['critical', 'Critical only'], ...STATUS_OPTS] as const} />
        <button type="button" className="btn small" data-testid="register-add" onClick={() => dispatch({ type: 'addMeasurement', measurement: { name: 'New measurement', value: null, unit: 'length', source: '', status: 'unknown' } }, 'Add measurement')}>Add entry</button>
        <button type="button" className="btn small" onClick={csv}>Export CSV</button>
      </div>
      <table data-testid="register-table"><thead><tr><th style={{ width: '22%' }}>Measurement</th><th style={{ width: 120 }}>Value</th><th style={{ width: 140 }}>Status</th><th style={{ width: '18%' }}>Source</th><th>Notes</th><th style={{ width: 110 }}>Drives</th></tr></thead>
        <tbody>{rows.map((m) => (
          <tr key={m.id} className={hot === m.id ? 'sel' : ''} data-testid={`reg-${m.name}`}>
            <td><TextInput value={m.name} onCommit={(name) => upd(m, { name })} />{m.critical && <span className="tag bad">critical</span>}</td>
            <td>{m.unit === 'length' ? <OptLengthInput id={`reg-value-${m.name}`} value={m.value} placeholder="not measured" onCommit={(value) => upd(m, { value })} />
              : m.unit === 'angle' ? <AngleInput value={m.value ?? 0} onCommit={(value) => upd(m, { value })} /> : <CountInput id={`reg-value-${m.name}`} value={m.value ?? 0} min={0} onCommit={(value) => upd(m, { value })} />}</td>
            <td><Select value={m.status} onChange={(status) => upd(m, { status })} options={STATUS_OPTS} /></td>
            <td><TextInput value={m.source} onCommit={(source) => upd(m, { source })} /></td>
            <td><TextInput value={m.notes ?? ''} onCommit={(notes) => upd(m, { notes })} /></td>
            <td>{m.bindings.length > 0 ? <button type="button" className="btn small" title="Highlight what this measurement controls" onClick={() => show(m)}>Show {m.bindings.length}</button> : <span className="hint">record only</span>} <button type="button" className="btn small" title="Delete entry" onClick={() => dispatch({ type: 'deleteMeasurement', id: m.id }, 'Delete measurement')}>✕</button></td>
          </tr>))}</tbody></table>
      {all.length === 0 && <p className="hint">No measurements recorded. Add the sizes taken on site here, with where each came from and whether it has been checked.</p>}
      <p className="hint">Changing a value that "drives" geometry updates the model. If that would disturb a locked or hand-edited piece, you are shown what is affected before anything changes.</p>
    </>
  );
}

function Checks() {
  const p = useApp((s) => s.project);
  const select = useApp((s) => s.select);
  const dispatch = useApp((s) => s.dispatch);
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [forProject, setFor] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [ms, setMs] = useState(0);
  const run = () => { setBusy(true); setTimeout(() => { const t = performance.now(); const r = runChecks(useApp.getState().project); setMs(performance.now() - t); setIssues(r); setFor(useApp.getState().project); setBusy(false); }, 30); };
  const stale = issues !== null && forProject !== p;
  return (
    <>
      <div className="row">
        <button type="button" className="btn primary" data-testid="checks-run" disabled={busy} onClick={run}>{busy ? 'Checking…' : issues ? 'Check again' : 'Check the model'}</button>
        {issues && <span data-testid="checks-count" className={issues.length ? 'tag warn' : 'tag ok'}>{issues.length === 0 ? 'No problems found' : `${issues.length} item${issues.length === 1 ? '' : 's'} to look at`}</span>}
        {issues && <span className="hint">{ms.toFixed(0)} ms{stale ? ' — the model has changed since this check' : ''}</span>}
      </div>
      <p className="prelim">These checks look for drawing mistakes only: bad sizes, failed cuts, lost layout lines, pieces passing through each other, pieces resting on nothing, pool clearance and duplicates. They do <b>not</b> check strength, spans, footings, fasteners or building code.</p>
      {issues && issues.length > 0 && (
        <table data-testid="checks-table"><thead><tr><th style={{ width: 170 }}>Kind</th><th>What was found</th><th style={{ width: 170 }} /></tr></thead>
          <tbody>{issues.slice(0, 300).map((it, i) => (
            <tr key={i} className="click" onClick={() => { select(it.ids.filter((id) => p.components[id])); viewportRef.current?.fit(it.ids.filter((id) => p.components[id])); }}>
              <td><span className={`tag ${it.severity === 'error' ? 'bad' : it.severity === 'warning' ? 'warn' : ''}`}>{ISSUE_LABEL[it.kind]}</span></td><td>{it.message}</td>
              <td>{it.kind === 'intersection' && it.ids.length === 2 && <button type="button" className="btn small" onClick={(e) => { e.stopPropagation(); dispatch({ type: 'markIntentional', a: it.ids[0]!, b: it.ids[1]!, intentional: true }, 'Mark as intended'); setIssues(issues.filter((x) => x !== it)); }}>This is intended</button>}</td>
            </tr>))}</tbody></table>
      )}
    </>
  );
}

function Diagnostics() {
  const graphics = useApp((s) => s.graphics);
  const adaptive = useApp((s) => s.adaptive);
  const set = useApp((s) => s.set);
  const [st, setSt] = useState<ViewStats | null>(null);
  const [bench, setBench] = useState<string>('');
  useEffect(() => {
    const vp = viewportRef.current; if (!vp) return;
    setSt(vp.stats()); vp.onStats = setSt;
    const t = setInterval(() => setSt(vp.stats()), 2000);
    return () => { vp.onStats = null; clearInterval(t); };
  }, [graphics]);
  const runBench = async () => {
    const vp = viewportRef.current; if (!vp) return;
    setBench('Spinning the view for 3 seconds…');
    const r = await vp.benchmarkOrbit(3000);
    setBench(`${r.frames} frames · average ${r.avgMs.toFixed(1)} ms (${(1000 / r.avgMs).toFixed(0)} FPS) · slowest 5% ${r.p95Ms.toFixed(1)} ms · worst ${r.maxMs.toFixed(1)} ms`);
  };
  return (
    <>
      <div className="row">
        <label>Graphics</label>
        <Select id="graphics-preset" value={graphics} onChange={(g: GraphicsPreset) => set({ graphics: g })} options={[['performance', 'Performance (fastest)'], ['balanced', 'Balanced'], ['high', 'High quality (shadows)']] as const} />
        <Toggle on={adaptive} onChange={(x) => set({ adaptive: x })} title="Lower the picture resolution while turning the view if it gets slow">Adaptive resolution</Toggle>
        <button type="button" className="btn small" data-testid="bench-run" onClick={() => void runBench()}>Run turn-table test</button>
        <span className="hint" data-testid="bench-result">{bench}</span>
      </div>
      {st && (
        <div className="stats" data-testid="stats">
          <div><span>Frames per second</span><span>{st.rendering && st.fps ? st.fps.toFixed(0) : 'idle (not redrawing)'}</span></div>
          <div><span>Frame time</span><span>{st.frameMs.toFixed(1)} ms</span></div>
          <div><span>Draw calls</span><span data-testid="stat-calls">{st.drawCalls}</span></div>
          <div><span>Triangles</span><span>{st.triangles.toLocaleString()}</span></div>
          <div><span>Pieces shown / total</span><span>{st.visible} / {st.total}</span></div>
          <div><span>Pieces in view</span><span>{st.inView}</span></div>
          <div><span>Last model rebuild</span><span>{st.syncMs.toFixed(1)} ms</span></div>
          <div><span>Last cut calculation</span><span>{st.regenMs.toFixed(1)} ms</span></div>
          <div><span>Cut shapes cached / calculated</span><span>{st.solidsCached} / {st.solidEvals}</span></div>
          <div><span>Geometry buffers</span><span>{st.geometries}</span></div>
          <div><span>Memory (script heap)</span><span>{st.jsHeapMb === null ? 'not reported by this browser' : `${st.jsHeapMb.toFixed(0)} MB`}</span></div>
          <div><span>Picture resolution</span><span>{st.pixelRatio.toFixed(2)}×</span></div>
          <div><span>Preset</span><span>{st.preset}</span></div>
          <div style={{ gridColumn: '1 / -1' }}><span>Graphics device</span><span>{st.renderer}</span></div>
        </div>
      )}
      <p className="hint">The view is only redrawn when something changes, so the computer rests while you are reading the screen. Presets change how it looks, never the sizes or cuts.</p>
    </>
  );
}
export const materialName = (id: string) => materialById(id).name;
