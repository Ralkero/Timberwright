import { useMemo, useState } from 'react';
import type { Assembly, Component, LayerState } from '../core/model/types';
import { arrayCount } from '../core/commands/regen';
import { useApp } from '../state/store';
import { viewportRef } from '../render/viewport';
import { REF_TYPE_LABEL } from './tools';

type Tab = 'layers' | 'parts' | 'layout';

export function LeftPanel() {
  const open = useApp((s) => s.leftOpen);
  const set = useApp((s) => s.set);
  const [tab, setTab] = useState<Tab>('layers');
  if (!open) return <aside className="side left closed"><button type="button" className="collapse" data-testid="left-expand" title="Show the project panel" aria-label="Show the project panel" onClick={() => set({ leftOpen: true })}>»</button></aside>;
  return (
    <aside className="side left" data-testid="left-panel">
      <div className="side-head" role="tablist">
        {([['layers', 'Layers'], ['parts', 'Parts'], ['layout', 'Layout']] as const).map(([id, label]) => <button key={id} type="button" role="tab" className="stab" data-testid={`left-tab-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}
        <button type="button" className="collapse" data-testid="left-collapse" title="Hide this panel" aria-label="Hide the project panel" onClick={() => set({ leftOpen: false })}>«</button>
      </div>
      <div className="side-body">{tab === 'layers' ? <Layers /> : tab === 'parts' ? <Parts /> : <Layout />}</div>
    </aside>
  );
}

function Layers() {
  const layers = useApp((s) => s.project.layers);
  const comps = useApp((s) => s.project.components);
  const isolate = useApp((s) => s.isolate);
  const dispatch = useApp((s) => s.dispatch);
  const set = useApp((s) => s.set);
  const counts = useMemo(() => { const m: Record<string, number> = {}; for (const c of Object.values(comps)) m[c.layer] = (m[c.layer] ?? 0) + 1; return m; }, [comps]);
  const setState = (layerId: string, state: LayerState) => dispatch({ type: 'setLayerState', layerId, state }, 'Layer');
  return (
    <>
      <p className="hint">Click a layer button to show it, see through it or hide it. "Only" shows one layer by itself.</p>
      <ul className="list">
        {layers.map((l) => (
          <li key={l.id} data-testid={`layer-${l.id}`}>
            <span className="swatch" style={{ background: l.color }} />
            <span className="name" title={l.name}>{l.name} <span className="tag">{l.id === 'reference' ? 'lines' : counts[l.id] ?? 0}</span></span>
            <button type="button" className="state" data-state={l.state} data-testid={`layer-${l.id}-state`} title="Click to change: shown, see-through, hidden"
              onClick={() => setState(l.id, l.state === 'visible' ? 'transparent' : l.state === 'transparent' ? 'hidden' : 'visible')}>{l.state === 'visible' ? '● Shown' : l.state === 'transparent' ? '◌ See-thru' : '○ Hidden'}</button>
            <button type="button" className="ico" title="Show only this layer" data-testid={`layer-${l.id}-only`} aria-pressed={isolate?.layer === l.id} onClick={() => set({ isolate: isolate?.layer === l.id ? null : { layer: l.id } })}>Only</button>
          </li>
        ))}
      </ul>
      <div className="row" style={{ marginTop: 8 }}>
        <button type="button" className="btn small" data-testid="layers-show-all" onClick={() => { for (const l of layers) if (l.state !== 'visible') setState(l.id, 'visible'); set({ isolate: null }); }}>Show everything</button>
        <button type="button" className="btn small" onClick={() => { const name = window.prompt('Name for the new layer'); if (name?.trim()) dispatch({ type: 'addLayer', name: name.trim() }, 'Add layer'); }}>New layer…</button>
      </div>
    </>
  );
}

function Parts() {
  const comps = useApp((s) => s.project.components);
  const assemblies = useApp((s) => s.project.assemblies);
  const selection = useApp((s) => s.selection);
  const select = useApp((s) => s.select);
  const dispatch = useApp((s) => s.dispatch);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState('');
  const sel = useMemo(() => new Set(selection), [selection]);
  const { byAsm, children, loose } = useMemo(() => {
    const byAsm: Record<string, Component[]> = {}; const loose: Component[] = [];
    for (const c of Object.values(comps)) { if (c.assemblyId && assemblies[c.assemblyId]) (byAsm[c.assemblyId] ??= []).push(c); else loose.push(c); }
    const children: Record<string, Assembly[]> = {};
    for (const a of Object.values(assemblies)) (children[a.parentId && assemblies[a.parentId] ? a.parentId : ''] ??= []).push(a);
    return { byAsm, children, loose };
  }, [comps, assemblies]);
  const all = (id: string): string[] => [...(byAsm[id] ?? []).map((c) => c.id), ...(children[id] ?? []).flatMap((a) => all(a.id))];
  const q = filter.trim().toLowerCase();
  const row = (c: Component) => (
    <li key={c.id} className={sel.has(c.id) ? 'sel' : ''}>
      <button type="button" className="name" title={c.name} data-testid={`part-row-${c.name}`} onClick={(e) => select([c.id], e.shiftKey || e.ctrlKey || e.metaKey)} onDoubleClick={() => viewportRef.current?.fit([c.id])}>{c.name}</button>
      {c.conflict && <span className="tag bad" title={c.conflict}>!</span>}
      {c.locked && <span className="tag" title="Locked">🔒</span>}
      <button type="button" className="ico" title={c.hidden ? 'Show' : 'Hide'} data-testid={`part-hide-${c.name}`} aria-pressed={!!c.hidden} onClick={() => dispatch({ type: 'setHidden', ids: [c.id], hidden: !c.hidden }, c.hidden ? 'Show' : 'Hide')}>{c.hidden ? '○' : '●'}</button>
    </li>
  );
  const asm = (a: Assembly, depth: number) => {
    const ids = all(a.id);
    return (
      <div key={a.id} style={{ marginLeft: depth * 10 }}>
        <ul className="list"><li className="asm-head">
          <button type="button" className="ico" aria-label={open[a.id] ? 'Collapse' : 'Expand'} onClick={() => setOpen({ ...open, [a.id]: !open[a.id] })}>{open[a.id] ? '▾' : '▸'}</button>
          <button type="button" className="name" title={`Select everything in ${a.name}`} data-testid={`asm-${a.name}`} onClick={(e) => select(ids, e.shiftKey)}>{a.name}</button>
          <span className="tag">{ids.length}</span>{a.reference && <span className="tag blue" title="Existing or site item — not counted as new material">ref</span>}
        </li></ul>
        {open[a.id] && <>{(children[a.id] ?? []).map((ch) => asm(ch, depth + 1))}<ul className="list" style={{ marginLeft: 14 }}>{(byAsm[a.id] ?? []).map(row)}</ul></>}
      </div>
    );
  };
  const total = Object.keys(comps).length;
  return (
    <>
      <input type="text" placeholder="Find a piece by name…" data-testid="parts-filter" value={filter} onChange={(e) => setFilter(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      {total === 0 && <p className="hint">Nothing built yet. Use the Build tab to add lumber, or open an example.</p>}
      {q && <div className="row" style={{ margin: '4px 0' }}><button type="button" className="btn small" data-testid="parts-select-found" title="Select every piece whose name matches" onClick={() => select(Object.values(comps).filter((c) => c.name.toLowerCase().includes(q)).map((c) => c.id))}>Select all found</button></div>}
      {q ? <ul className="list">{Object.values(comps).filter((c) => c.name.toLowerCase().includes(q)).slice(0, 200).map(row)}</ul> : (
        <>
          {(children[''] ?? []).map((a) => asm(a, 0))}
          {loose.length > 0 && <><h3>Loose pieces ({loose.length})</h3><ul className="list">{loose.slice(0, 400).map(row)}</ul>{loose.length > 400 && <p className="hint">Showing the first 400. Use the search box to find others.</p>}</>}
        </>
      )}
    </>
  );
}

function Layout() {
  const p = useApp((s) => s.project);
  const selectedRef = useApp((s) => s.selectedRef);
  const selectRef = useApp((s) => s.selectRef);
  const select = useApp((s) => s.select);
  const dispatch = useApp((s) => s.dispatch);
  const refs = Object.values(p.references), arrays = Object.values(p.arrays);
  return (
    <>
      <h3>Layout lines ({refs.length})</h3>
      {refs.length === 0 && <p className="hint">No layout lines yet. Draw points, lines and circles from the Layout tab; lumber can snap to them and be cut to them.</p>}
      <ul className="list">
        {refs.map((r) => (
          <li key={r.id} className={selectedRef === r.id ? 'sel' : ''}>
            <button type="button" className="name" title={`${r.name} — ${REF_TYPE_LABEL[r.type]}`} data-testid={`ref-row-${r.name}`} onClick={() => selectRef(r.id)}>{r.name} <span className="tag">{REF_TYPE_LABEL[r.type]}</span></button>
            <button type="button" className="ico" title={r.hidden ? 'Show' : 'Hide'} aria-pressed={!!r.hidden} onClick={() => dispatch({ type: 'updateReference', id: r.id, patch: { hidden: !r.hidden } }, 'Layout visibility')}>{r.hidden ? '○' : '●'}</button>
          </li>
        ))}
      </ul>
      <h3>Patterns ({arrays.length})</h3>
      {arrays.length === 0 && <p className="hint">Row and radial patterns appear here.</p>}
      <ul className="list">
        {arrays.map((a) => (
          <li key={a.id} className={selectedRef === a.id ? 'sel' : ''}>
            <button type="button" className="name" title={a.name} data-testid={`pattern-row-${a.name}`} onClick={() => { selectRef(a.id); select(a.sourceIds.filter((id) => p.components[id])); }}>{a.name} <span className="tag">×{arrayCount(p, a)}</span></button>
          </li>
        ))}
      </ul>
    </>
  );
}
