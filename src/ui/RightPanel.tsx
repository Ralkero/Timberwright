import { useAnnots } from '../annotate';
import { useMemo } from 'react';
import { qToHPR, toWorld, v, type Vec3 } from '../core/math';
import { describeOp } from '../core/geometry/machining';
import { evaluate, kernelReady } from '../core/geometry/solid';
import { resolveRef, polygonMetrics } from '../core/geometry/reference';
import { localBounds } from '../core/geometry/bounds';
import { arrayCount } from '../core/commands/regen';
import { LUMBER_SIZES, MATERIALS } from '../core/lumber/library';
import { KIND_LABEL, VERIFICATION_LABEL, type ArrayDef, type Component, type ComponentKind, type MachiningOp, type Reference, type Verification } from '../core/model/types';
import { useApp } from '../state/store';
import { viewportRef } from '../render/viewport';
import { AngleInput, CountInput, Field, LengthInput, Select, TextInput, Toggle, VecInput, useFmt } from './inputs';
import { REF_TYPE_LABEL, RefFields, ToolPanel } from './tools';

const VER = Object.entries(VERIFICATION_LABEL) as [Verification, string][];

export function RightPanel() {
  const open = useApp((s) => s.rightOpen);
  const set = useApp((s) => s.set);
  if (!open) return <aside className="side right closed"><button type="button" className="collapse" data-testid="right-expand" title="Show the details panel" aria-label="Show the details panel" onClick={() => set({ rightOpen: true })}>«</button></aside>;
  return (
    <aside className="side right" data-testid="right-panel">
      <div className="side-head"><span style={{ flex: 1, padding: '7px 8px', fontWeight: 600 }}>Details</span><button type="button" className="collapse" data-testid="right-collapse" title="Hide this panel" aria-label="Hide the details panel" onClick={() => set({ rightOpen: false })}>»</button></div>
      <div className="side-body"><ToolPanel /><Details /></div>
    </aside>
  );
}

function Details() {
  const selection = useApp((s) => s.selection);
  const selectedRef = useApp((s) => s.selectedRef);
  const p = useApp((s) => s.project);
  const comps = selection.map((id) => p.components[id]).filter((c): c is Component => !!c);
  const ref = selectedRef ? p.references[selectedRef] : undefined;
  const arr = selectedRef ? p.arrays[selectedRef] : undefined;
  return (
    <>
      {ref && <RefDetails key={ref.id} r={ref} />}
      {arr && <ArrayDetails key={arr.id} a={arr} />}
      {comps.length === 1 ? <One key={comps[0]!.id} c={comps[0]!} /> : comps.length > 1 ? <Many comps={comps} /> : !ref && !arr ? <ProjectInfo /> : null}
    </>
  );
}

function ProjectInfo() {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const fmt = useFmt();
  return (
    <>
      <h3>Project</h3>
      <Field label="Name"><TextInput id="project-name" value={p.name} onCommit={(name) => dispatch({ type: 'renameProject', name, ...(p.description ? { description: p.description } : {}) }, 'Rename project')} /></Field>
      {p.description && <p className="hint">{p.description}</p>}
      <div className="readout">
        <div><span>Pieces</span><b data-testid="piece-count">{Object.keys(p.components).length}</b></div>
        <div><span>Layout lines</span><span>{Object.keys(p.references).length}</span></div>
        <div><span>Patterns</span><span>{Object.keys(p.arrays).length}</span></div>
        <div><span>Register entries</span><span>{Object.keys(p.measurements).length}</span></div>
      </div>
      <p className="hint">Nothing is selected. Click a piece in the view to see and change its sizes, position and cuts. Hold Shift to select more than one.</p>
      {p.pinned.length > 0 && <>
        <h3>Pinned measurements</h3>
        <ul className="list">{p.pinned.map((m, i) => <li key={m.id}><span className="name">{m.label ?? `${m.kind === 'angle' ? 'Angle' : 'Distance'} ${i + 1}`}{m.kind === 'distance' && m.anchors.length === 2 ? ` — ${fmt(v.dist(m.anchors[0]!.point, m.anchors[1]!.point))}` : ''}</span><button type="button" className="ico" title="Remove" onClick={() => dispatch({ type: 'unpinMeasure', id: m.id }, 'Remove pinned measurement')}>✕</button></li>)}</ul>
      </>}
    </>
  );
}

function One({ c }: { c: Component }) {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const ready = useApp((s) => s.kernelReady);
  const fmt = useFmt();
  const upd = (patch: Parameters<typeof dispatch>[0] extends infer C ? C extends { type: 'updateComponent'; patch: infer P } ? P : never : never, label = 'Edit piece') => dispatch({ type: 'updateComponent', ids: [c.id], patch }, label);
  const stock = (s: Partial<Component['stock']>) => dispatch({ type: 'updateComponent', ids: [c.id], patch: {}, stock: s }, 'Resize');
  const hpr = qToHPR(c.placement.rotation);
  const setHpr = (k: 'heading' | 'pitch' | 'roll', x: number) => dispatch({ type: 'setPlacement', id: c.id, hpr: { ...hpr, [k]: x } }, 'Turn piece');
  const solid = useMemo(() => (ready && kernelReady() ? evaluate(c.stock, c.ops) : null), [c.stock, c.ops, ready]);
  const b = localBounds(c);
  const arr = c.generatedBy ? p.arrays[c.generatedBy.arrayId] : undefined;
  const drives = Object.values(p.arrays).filter((a) => a.sourceIds.includes(c.id));
  const bound = Object.values(p.measurements).filter((m) => m.bindings.some((x) => x.target === 'component' && x.id === c.id));
  const round = c.stock.shape !== 'box';
  const dis = !!c.locked;
  // point at the dimension a field controls while that field is hovered or has the keyboard focus
  useAnnots(() => {
    const L = c.stock.length, w = c.stock.width, t = c.stock.thickness;
    const W = (x: number, y: number, z: number): Vec3 => toWorld(c.placement, [x, y, z]);
    return [
      { key: 'len', geo: { segment: [W(0, 0, t), W(L, 0, t)], arrow: true }, label: `Stock length ${fmt(L)}`, note: 'From the start end to the far end', role: 'measure', when: 'active', field: 'prop-length', priority: 9 },
      { key: 'wid', geo: { segment: [W(0, 0, t), W(0, w, t)] }, label: `${round ? 'Diameter' : 'Width'} ${fmt(w)}`, note: round ? 'Across the round' : 'Across the wide face', role: 'measure', when: 'active', field: 'prop-width', priority: 9 },
      { key: 'thk', geo: { segment: [W(0, 0, 0), W(0, 0, t)] }, label: `Thickness ${fmt(t)}`, note: 'Through the board', role: 'measure', when: 'active', field: 'prop-thickness', priority: 9 },
      { key: 'pos', geo: { point: W(0, 0, 0) }, label: 'Start corner', note: 'The position numbers locate this corner', role: 'guide', when: 'active', field: ['prop-pos-x', 'prop-pos-y', 'prop-pos-z'], priority: 9 },
      { key: 'start', geo: { piece: c.id, part: 'start' }, label: 'Start end', note: 'Lengths and cuts are measured from this end', role: 'guide', when: 'active', field: ['prop-length', 'prop-pos-x', 'prop-pos-y', 'prop-pos-z', 'prop-heading'], priority: 7 },
    ];
  }, [c.id, c.stock, c.placement, fmt, round]);
  return (
    <>
      <h3>{KIND_LABEL[c.kind]}{c.locked && <span className="tag">Locked</span>}{c.generatedBy && <span className="tag blue">Pattern copy</span>}{c.manualOverride && <span className="tag warn">Hand-edited</span>}</h3>
      {c.conflict && <p className="prelim" data-testid="conflict-note"><b>Needs attention:</b> {c.conflict}</p>}
      <Field label="Name"><TextInput id="prop-name" value={c.name} onCommit={(name) => upd({ name })} /></Field>
      <Field label="Type"><Select value={c.kind} disabled={dis} onChange={(kind: ComponentKind) => upd({ kind })} options={Object.entries(KIND_LABEL) as [ComponentKind, string][]} /></Field>
      <Field label="Lumber size"><Select id="prop-nominal" value={c.nominal ?? ''} disabled={dis || round} onChange={(nominal) => upd({ nominal }, 'Change size')} options={[['', 'Custom'] as const, ...LUMBER_SIZES.map((s) => [s.nominal, s.nominal.replace('x', ' × ')] as const), ...(c.nominal && !LUMBER_SIZES.some((s) => s.nominal === c.nominal) ? [[c.nominal, c.nominal] as const] : [])]} /></Field>
      <Field label="Stock length"><LengthInput id="prop-length" value={c.stock.length} min={1e-6} disabled={dis} onCommit={(length) => stock({ length })} /></Field>
      <Field label={round ? 'Diameter' : 'Width (actual)'}><LengthInput id="prop-width" value={c.stock.width} min={1e-6} disabled={dis} onCommit={(width) => stock(round ? { width, thickness: width } : { width })} /></Field>
      {!round && <Field label="Thickness (actual)"><LengthInput id="prop-thickness" value={c.stock.thickness} min={1e-6} disabled={dis} onCommit={(thickness) => stock({ thickness })} /></Field>}
      {c.stock.shape === 'tube' && <Field label="Wall"><LengthInput value={c.stock.wall ?? 0.125} min={1e-6} disabled={dis} onCommit={(wall) => stock({ wall })} /></Field>}
      <div className="readout">
        <div><span>Finished length (after cuts)</span><b data-testid="prop-finished">{fmt(solid && solid.mesh ? solid.max[0] - solid.min[0] : b.max[0] - b.min[0])}</b></div>
        {c.nominal && <div><span>Nominal / actual</span><span>{c.nominal.replace('x', '×')} = {fmt(c.stock.thickness)} × {fmt(c.stock.width)}</span></div>}
        {solid && <div><span>Volume</span><span>{(solid.volume / 1728).toFixed(3)} cu ft</span></div>}
      </div>
      {solid && solid.errors.length > 0 && <p className="prelim"><b>Cut problem:</b> {solid.errors.join(' ')}</p>}

      <h3>Position</h3>
      <Field label="Start corner" wide><label>Start corner — left/right, front/back, height</label><VecInput idPrefix="prop-pos" value={c.placement.position} onCommit={(position) => dispatch({ type: 'setPlacement', id: c.id, position }, 'Move')} /></Field>
      <Field label="Turned (plan)"><AngleInput id="prop-heading" value={hpr.heading} disabled={dis} onCommit={(x) => setHpr('heading', x)} /></Field>
      <Field label="Sloped"><AngleInput value={hpr.pitch} disabled={dis} onCommit={(x) => setHpr('pitch', x)} title="-90° stands the piece upright" /></Field>
      <Field label="Rolled"><AngleInput value={hpr.roll} disabled={dis} onCommit={(x) => setHpr('roll', x)} title="90° stands a board on edge" /></Field>
      <div className="row">
        <Toggle id="prop-lock" on={!!c.locked} onChange={(locked) => dispatch({ type: 'setLocked', ids: [c.id], locked }, locked ? 'Lock' : 'Unlock')}>{c.locked ? 'Locked' : 'Lock'}</Toggle>
        <Toggle on={!!c.hidden} onChange={(hidden) => dispatch({ type: 'setHidden', ids: [c.id], hidden }, 'Hide')}>{c.hidden ? 'Hidden' : 'Hide'}</Toggle>
        <button type="button" className="btn small" onClick={() => viewportRef.current?.fit([c.id])}>Zoom to it</button>
      </div>

      <h3>Cut history ({c.ops.length})</h3>
      {c.ops.length === 0 && <p className="hint">Full stock, no cuts. Use the Cut tab.</p>}
      {c.ops.map((op, i) => <OpRow key={op.id} c={c} op={op} i={i} />)}

      <h3>Relationships</h3>
      {!c.between && !c.anchor && !arr && !drives.length && !bound.length && !c.splitFrom && <p className="hint">Stands alone. It does not follow any layout line, pattern or measurement.</p>}
      {c.between && <p className="hint">Spans between two layout points ({p.references[c.between.a.refId]?.name ?? 'missing'} → {p.references[c.between.b.refId]?.name ?? 'missing'}). It re-fits if they move.</p>}
      {c.anchor && <p className="hint">Pinned to layout point on "{p.references[c.anchor.ref.refId]?.name ?? 'missing'}". It moves with it.</p>}
      {arr && <p className="hint">Copy {c.generatedBy!.index} of pattern "{arr.name}", made from "{p.components[c.generatedBy!.sourceId]?.name ?? 'a removed piece'}".</p>}
      {c.manualOverride && <div className="row"><button type="button" className="btn small" data-testid="return-pattern" onClick={() => dispatch({ type: 'returnToPattern', ids: [c.id] }, 'Return to pattern')}>Discard my changes and follow the pattern again</button></div>}
      {drives.map((a) => <p key={a.id} className="hint">Original for pattern "{a.name}" (×{arrayCount(p, a)}). <button type="button" className="btn small" onClick={() => useApp.getState().selectRef(a.id)}>Edit pattern</button></p>)}
      {bound.map((m) => <p key={m.id} className="hint">Sized by measurement "{m.name}".</p>)}
      {c.splitFrom && <p className="hint">Cut from "{p.components[c.splitFrom]?.name ?? 'a piece since removed'}".</p>}
      {c.ops.some((o) => 'ref' in o && o.ref) && <p className="hint">One or more cuts follow layout lines and update when those lines change.</p>}

      <h3>Record</h3>
      <Field label="Material"><Select value={c.material} onChange={(material) => upd({ material })} options={[...MATERIALS.map((m) => [m.id, m.name] as const), ...(MATERIALS.some((m) => m.id === c.material) ? [] : [[c.material, c.material] as const])]} /></Field>
      <Field label="Layer"><Select value={c.layer} onChange={(layer) => upd({ layer })} options={p.layers.map((l) => [l.id, l.name] as const)} /></Field>
      <Field label="Status"><Select id="prop-verification" value={c.verification} onChange={(verification) => upd({ verification })} options={VER} /></Field>
      <Field label="Source"><TextInput value={c.source ?? ''} placeholder="where this size came from" onCommit={(source) => upd({ source })} /></Field>
      <Field label="Notes" wide><label>Notes</label><textarea rows={3} defaultValue={c.notes ?? ''} key={c.rev} onBlur={(e) => e.target.value !== (c.notes ?? '') && upd({ notes: e.target.value })} onKeyDown={(e) => e.stopPropagation()} /></Field>
      <div className="row"><Toggle on={!!c.allowIntersect} onChange={(allowIntersect) => upd({ allowIntersect })} title="Stops Checks from reporting this piece passing through others">Meant to pass through other pieces</Toggle></div>
    </>
  );
}

function OpRow({ c, op, i }: { c: Component; op: MachiningOp; i: number }) {
  const dispatch = useApp((s) => s.dispatch);
  const fmt = useFmt();
  const upd = (patch: Record<string, unknown>) => dispatch({ type: 'updateOp', id: c.id, opId: op.id, patch }, 'Edit cut');
  return (
    <div className="readout" data-testid={`op-${i}`} style={{ opacity: op.enabled ? 1 : 0.55 }}>
      <div><span>{i + 1}. {describeOp(op, fmt)}</span></div>
      {op.type === 'crosscut' && <>
        <Field label="Cut at"><LengthInput id={`op-${i}-at`} value={op.at} onCommit={(at) => upd({ at })} /></Field>
        <Field label="Miter"><AngleInput value={op.miter} limit={89.9} onCommit={(miter) => upd({ miter })} /></Field>
        <Field label="Bevel"><AngleInput value={op.bevel} limit={89.9} onCommit={(bevel) => upd({ bevel })} /></Field>
      </>}
      {op.type === 'rip' && <Field label="Keep"><LengthInput value={op.keep} min={1e-6} onCommit={(keep) => upd({ keep })} /></Field>}
      {op.type === 'notch' && <>
        <Field label="Starts at"><LengthInput value={op.at} onCommit={(at) => upd({ at })} /></Field>
        <Field label="Length"><LengthInput value={op.length} min={1e-6} onCommit={(length) => upd({ length })} /></Field>
        <Field label="Depth"><LengthInput value={op.depth} min={1e-6} onCommit={(depth) => upd({ depth })} /></Field>
      </>}
      {op.type === 'hole' && <>
        <Field label="From start"><LengthInput value={op.at} onCommit={(at) => upd({ at })} /></Field>
        <Field label="Diameter"><LengthInput value={op.diameter} min={1e-6} onCommit={(diameter) => upd({ diameter })} /></Field>
      </>}
      <div className="row">
        <Toggle id={`op-${i}-enabled`} on={op.enabled} onChange={(enabled) => upd({ enabled })}>{op.enabled ? 'In use' : 'Switched off'}</Toggle>
        <button type="button" className="btn small" title="Earlier" disabled={i === 0} onClick={() => dispatch({ type: 'moveOp', id: c.id, opId: op.id, direction: -1 }, 'Reorder cut')}>↑</button>
        <button type="button" className="btn small" title="Later" disabled={i === c.ops.length - 1} onClick={() => dispatch({ type: 'moveOp', id: c.id, opId: op.id, direction: 1 }, 'Reorder cut')}>↓</button>
        <button type="button" className="btn small" data-testid={`op-${i}-remove`} onClick={() => dispatch({ type: 'removeOp', id: c.id, opId: op.id }, 'Remove cut')}>Remove</button>
      </div>
    </div>
  );
}

function Many({ comps }: { comps: Component[] }) {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const fmt = useFmt();
  const ids = comps.map((c) => c.id);
  const same = <K extends keyof Component>(k: K) => (comps.every((c) => c[k] === comps[0]![k]) ? comps[0]![k] : undefined);
  const total = comps.reduce((s, c) => s + c.stock.length, 0);
  return (
    <>
      <h3>{comps.length} pieces selected</h3>
      <div className="readout"><div><span>Total stock length</span><b>{fmt(total)}</b></div></div>
      <Field label="Layer"><Select value={(same('layer') as string | undefined) ?? ''} onChange={(layer) => layer && dispatch({ type: 'updateComponent', ids, patch: { layer } }, 'Change layer')} options={[['', '(mixed)'] as const, ...p.layers.map((l) => [l.id, l.name] as const)]} /></Field>
      <Field label="Material"><Select value={(same('material') as string | undefined) ?? ''} onChange={(material) => material && dispatch({ type: 'updateComponent', ids, patch: { material } }, 'Change material')} options={[['', '(mixed)'] as const, ...MATERIALS.map((m) => [m.id, m.name] as const)]} /></Field>
      <Field label="Lumber size"><Select id="multi-nominal" value={(same('nominal') as string | undefined) ?? ''} onChange={(nominal) => nominal && dispatch({ type: 'updateComponent', ids, patch: { nominal } }, 'Change size')} options={[['', '(mixed / custom)'] as const, ...LUMBER_SIZES.map((s) => [s.nominal, s.nominal.replace('x', ' × ')] as const)]} /></Field>
      <Field label="Status"><Select value={(same('verification') as Verification | undefined) ?? ('' as Verification)} onChange={(verification) => verification && dispatch({ type: 'updateComponent', ids, patch: { verification } }, 'Change status')} options={[['' as Verification, '(mixed)'] as const, ...VER]} /></Field>
      <p className="hint">Use the Modify and Cut tabs to move, align, pattern or cut all of them together.</p>
    </>
  );
}

function RefDetails({ r }: { r: Reference }) {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const fmt = useFmt();
  const upd = (patch: Record<string, unknown>) => dispatch({ type: 'updateReference', id: r.id, patch }, 'Edit layout');
  const res = resolveRef(p, r.id);
  const users = Object.values(p.components).filter((c) => c.between?.a.refId === r.id || c.between?.b.refId === r.id || c.anchor?.ref.refId === r.id || c.ops.some((o) => 'ref' in o && o.ref?.refId === r.id)).length;
  const deps = Object.values(p.references).filter((x) => 'sourceId' in x && x.sourceId === r.id || (x.type === 'radial' && x.outerId === r.id)).length;
  const pm = res.kind === 'polygon' ? polygonMetrics(res.points) : null;
  return (
    <>
      <h3>Layout: {REF_TYPE_LABEL[r.type]}</h3>
      <Field label="Name"><TextInput id="refedit-name" value={r.name} onCommit={(name) => upd({ name })} /></Field>
      <RefFields idp="refedit" value={r as unknown as Parameters<typeof RefFields>[0]['value']} onChange={upd} />
      {res.kind === 'error' && <p className="prelim"><b>Problem:</b> {res.message}</p>}
      {res.kind === 'circle' && <div className="readout"><div><span>Radius</span><b>{fmt(res.radius)}</b></div><div><span>Diameter</span><b>{fmt(res.radius * 2)}</b></div><div><span>Around (circumference)</span><span>{fmt(2 * Math.PI * res.radius)}</span></div></div>}
      {pm && res.kind === 'polygon' && <div className="readout">
        <div><span>Sides</span><b>{res.points.length}</b></div>
        <div><span>Side length{new Set(pm.sideLengths.map((x) => x.toFixed(3))).size > 1 ? 's' : ''}</span><b>{[...new Set(pm.sideLengths.map((x) => fmt(x)))].slice(0, 4).join(', ')}</b></div>
        <div><span>Inside angle at corners</span><span>{[...new Set(pm.interiorAnglesDeg.map((x) => `${x.toFixed(2)}°`))].slice(0, 4).join(', ')}</span></div>
        {res.regular && <div><span>Miter saw setting for each joint</span><b>{(90 - (pm.interiorAnglesDeg[0] ?? 0) / 2).toFixed(2)}°</b></div>}
        <div><span>All the way around</span><span>{fmt(pm.perimeter)}</span></div>
      </div>}
      <p className="hint">{users} piece{users === 1 ? '' : 's'} and {deps} other layout line{deps === 1 ? '' : 's'} follow this. Changing it updates them; locked or hand-edited pieces are kept and reported first.</p>
      <div className="row">
        <Toggle on={!!r.hidden} onChange={(hidden) => upd({ hidden })}>{r.hidden ? 'Hidden' : 'Hide'}</Toggle>
        <button type="button" className="btn small" data-testid="refedit-delete" onClick={() => dispatch({ type: 'deleteReference', id: r.id }, 'Delete layout')}>Delete</button>
        <button type="button" className="btn small" onClick={() => useApp.getState().selectRef(null)}>Close</button>
      </div>
    </>
  );
}

function ArrayDetails({ a }: { a: ArrayDef }) {
  const p = useApp((s) => s.project);
  const dispatch = useApp((s) => s.dispatch);
  const upd = (patch: Partial<Omit<ArrayDef, 'id'>>) => dispatch({ type: 'updateArray', id: a.id, patch }, 'Edit pattern');
  const copies = Object.values(p.components).filter((c) => c.generatedBy?.arrayId === a.id);
  const manual = copies.filter((c) => c.manualOverride || c.locked).length;
  return (
    <>
      <h3>{a.type === 'linear' ? 'Row pattern' : 'Radial pattern'}</h3>
      <Field label="Name"><TextInput value={a.name} onCommit={(name) => upd({ name })} /></Field>
      <Field label="Total count"><CountInput id="arrayedit-count" value={a.count} min={2} disabled={!!a.countFromRef} onCommit={(count) => upd({ count })} /></Field>
      {a.countFromRef && <p className="hint">The count comes from layout "{p.references[a.countFromRef]?.name ?? 'missing'}" (currently {arrayCount(p, a)}).</p>}
      {a.type === 'linear' && a.step && <Field label="Spacing" wide><label>Spacing, centre to centre — right, back, up</label><VecInput idPrefix="arrayedit-step" value={a.step} onCommit={(step) => upd({ step })} /></Field>}
      {a.type === 'radial' && <Field label="Through"><AngleInput value={a.sweepDeg ?? 360} onCommit={(sweepDeg) => upd({ sweepDeg })} /></Field>}
      {a.type === 'radial' && a.centerRef && <p className="hint">Centred on layout "{p.references[a.centerRef]?.name ?? 'missing'}".</p>}
      <div className="readout"><div><span>Originals</span><span>{a.sourceIds.length}</span></div><div><span>Copies made</span><span>{copies.length}</span></div><div><span>Hand-edited or locked copies</span><span>{manual}</span></div><div><span>Copies removed by hand</span><span>{a.excluded?.length ?? 0}</span></div></div>
      <div className="row">
        <button type="button" className="btn small" onClick={() => useApp.getState().select(copies.map((c) => c.id))}>Select the copies</button>
        <button type="button" className="btn small" onClick={() => dispatch({ type: 'deleteArray', id: a.id, keepCopies: true }, 'Break pattern')}>Break apart (keep pieces)</button>
        <button type="button" className="btn small" onClick={() => dispatch({ type: 'deleteArray', id: a.id, keepCopies: false }, 'Delete pattern')}>Delete copies</button>
      </div>
    </>
  );
}
