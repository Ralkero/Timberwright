/**
 * Tool forms shown at the top of the right-hand panel. Every button here ends in an ordinary construction
 * command (`dispatch`), the same commands the sample projects are scripted from.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { v, type Vec3 } from '../core/math';
import { crosscutPlane } from '../core/geometry/machining';
import { evaluateWaste, kernelReady } from '../core/geometry/solid';
import { resolveRef } from '../core/geometry/reference';
import { worldAabb, worldCenter, type OrientationPreset } from '../core/geometry/bounds';
import { LUMBER_SIZES, MATERIALS, lookupLumber } from '../core/lumber/library';
import { KIND_LABEL, type Anchor, type Component, type ComponentKind, type Face, type MachiningOp, type MachiningOpInput, type PointRef, type Project, type Reference, type ReferenceInput, type Stock } from '../core/model/types';
import { useApp, type SnapInfo, type ToolId } from '../state/store';
import { viewportRef } from '../render/viewport';
import { AngleInput, CountInput, Field, LengthInput, OptLengthInput, Select, TextInput, Toggle, VecInput, useFmt } from './inputs';

// ───────────────────────── helpers ─────────────────────────
export function pickPoint(prompt: string, cb: (s: SnapInfo) => void, keep = false) {
  useApp.getState().requestPick({ prompt, onPick: (s) => { if (!keep) useApp.getState().requestPick(null); cb(s); } });
}
function PickBtn({ prompt, onPick, children, id }: { prompt: string; onPick: (s: SnapInfo) => void; children?: ReactNode; id?: string }) {
  return <button type="button" className="btn small" data-testid={id} onClick={() => pickPoint(prompt, onPick)}>{children ?? 'Pick in view'}</button>;
}
const AXES = [[0, 'Left ↔ right'], [1, 'Front ↔ back'], [2, 'Up ↕ down']] as const;
function AxisSelect({ value, onChange, id }: { value: 0 | 1 | 2; onChange: (a: 0 | 1 | 2) => void; id?: string }) {
  return <Select id={id} value={String(value) as '0'} onChange={(x) => onChange(Number(x) as 0 | 1 | 2)} options={AXES.map(([a, l]) => [String(a) as '0', l] as const)} />;
}
function useSelected(): Component[] {
  const sel = useApp((s) => s.selection);
  const comps = useApp((s) => s.project.components);
  return useMemo(() => sel.map((id) => comps[id]).filter((c): c is Component => !!c), [sel, comps]);
}
const NeedSel = ({ n = 1, what = 'piece' }: { n?: number; what?: string }) => <p className="hint">Select {n > 1 ? `at least ${n} ${what}s` : `the ${what}(s)`} in the view first. Hold Shift to select several.</p>;
const toAnchor = (s: SnapInfo): Anchor => ({ point: s.point, ...(s.componentId ? { componentId: s.componentId } : {}), ...(s.refPoint ? { ref: s.refPoint } : {}) });
const refsOf = (p: Project, types: Reference['type'][]) => Object.values(p.references).filter((r) => types.includes(r.type));
function RefSelect({ value, onChange, types, id, none }: { value: string; onChange: (id: string) => void; types: Reference['type'][]; id?: string; none?: string }) {
  const p = useApp((s) => s.project);
  const list = refsOf(p, types);
  return <Select id={id} value={value} onChange={onChange} options={[['', none ?? (list.length ? '— choose —' : '— none drawn yet —')] as const, ...list.map((r) => [r.id, r.name] as const)]} />;
}

// ───────────────────────── add a piece ─────────────────────────
const ADD_DEFAULT: Record<ComponentKind, { nominal: string; length: number; orient: OrientationPreset; material: string; shape?: Stock['shape']; w?: number; t?: number }> = {
  lumber: { nominal: '2x4', length: 96, orient: 'flat', material: 'pt-pine' },
  post: { nominal: '6x6', length: 96, orient: 'upright', material: 'pt-pine' },
  beam: { nominal: '2x10', length: 144, orient: 'edge', material: 'pt-pine' },
  joist: { nominal: '2x8', length: 144, orient: 'edge', material: 'pt-pine' },
  rim: { nominal: '2x8', length: 144, orient: 'edge', material: 'pt-pine' },
  blocking: { nominal: '2x8', length: 14.5, orient: 'edge', material: 'pt-pine' },
  decking: { nominal: '5/4x6', length: 144, orient: 'flat', material: 'pt-pine' },
  rail: { nominal: '2x4', length: 96, orient: 'flat', material: 'pt-pine' },
  baluster: { nominal: 'custom', length: 36, orient: 'upright', material: 'aluminum-black', shape: 'round', w: 0.75, t: 0.75 },
  stair: { nominal: '2x12', length: 48, orient: 'flat', material: 'pt-pine' },
  footing: { nominal: 'custom', length: 12, orient: 'upright', material: 'concrete', shape: 'round', w: 12, t: 12 },
  generic: { nominal: 'custom', length: 24, orient: 'flat', material: 'generic', shape: 'box', w: 12, t: 12 },
};
const ORIENTS = [['flat', 'Laid flat (wide face up)'], ['edge', 'On edge (like a joist)'], ['upright', 'Standing up (like a post)']] as const;

function AddForm({ kind }: { kind: ComponentKind }) {
  const d = ADD_DEFAULT[kind];
  const dispatch = useApp((s) => s.dispatch);
  const overrides = useApp((s) => s.project.settings.lumberOverrides);
  const fmt = useFmt();
  const [nominal, setNominal] = useState(d.nominal);
  const [shape, setShape] = useState<Stock['shape']>(d.shape ?? 'box');
  const [w, setW] = useState(d.w ?? 3.5);
  const [t, setT] = useState(d.t ?? 1.5);
  const [length, setLength] = useState(d.length);
  const [orient, setOrient] = useState<OrientationPreset>(d.orient);
  const [heading, setHeading] = useState(0);
  const [pos, setPos] = useState<Vec3>([0, 0, 0]);
  const [material, setMaterial] = useState(d.material);
  const size = nominal === 'custom' ? undefined : lookupLumber(nominal, overrides);
  const place = (at: Vec3) => {
    const r = dispatch({
      type: 'addComponent', kind, length, position: at, orientation: orient, headingDeg: heading, material,
      ...(nominal === 'custom' ? { stock: { shape, width: w, thickness: shape === 'box' ? t : w } } : { nominal }),
    }, `Add ${KIND_LABEL[kind].toLowerCase()}`);
    if (r.report.ok && r.report.created[0]) useApp.getState().select([r.report.created[0]]);
  };
  return (
    <>
      <Field label="Size">
        <Select id="add-size" value={nominal} onChange={setNominal} options={[...LUMBER_SIZES.map((s) => [s.nominal, s.nominal.replace('x', ' × ')] as const), ['custom', 'Custom size…'] as const]} />
      </Field>
      {size && <p className="hint">Actual size {fmt(size.thickness)} × {fmt(size.width)}.{size.note ? ` ${size.note}.` : ''}</p>}
      {nominal === 'custom' && (
        <>
          <Field label="Shape"><Select id="add-shape" value={shape} onChange={setShape} options={[['box', 'Rectangular'], ['round', 'Round (solid)'], ['tube', 'Round (hollow)']] as const} /></Field>
          <Field label={shape === 'box' ? 'Width' : 'Diameter'}><LengthInput id="add-width" value={w} min={1e-6} onCommit={setW} /></Field>
          {shape === 'box' && <Field label="Thickness"><LengthInput id="add-thickness" value={t} min={1e-6} onCommit={setT} /></Field>}
        </>
      )}
      <Field label={orient === 'upright' ? 'Height' : 'Length'}><LengthInput id="add-length" value={length} min={1e-6} onCommit={setLength} /></Field>
      <Field label="Set"><Select id="add-orient" value={orient} onChange={setOrient} options={ORIENTS} /></Field>
      <Field label="Turned"><AngleInput id="add-heading" value={heading} onCommit={setHeading} title="0° runs left-to-right, 90° runs front-to-back" /></Field>
      <Field label="Material"><Select id="add-material" value={material} onChange={setMaterial} options={MATERIALS.map((m) => [m.id, m.name] as const)} /></Field>
      <Field label="Start corner" wide><label>Start corner — left/right, front/back, height</label><VecInput idPrefix="add-pos" value={pos} onCommit={setPos} /></Field>
      <div className="row">
        <button type="button" className="btn primary" data-testid="add-place" onClick={() => place(pos)}>Place {KIND_LABEL[kind].toLowerCase()}</button>
        <button type="button" className="btn" data-testid="add-click" onClick={() => pickPoint(`Click where the ${KIND_LABEL[kind].toLowerCase()} starts (Esc to finish)`, (s) => { setPos(s.point); place(s.point); }, true)}>Place by clicking…</button>
      </div>
      <p className="hint">Type sizes the way you would say them: 12' 6-3/8", 150 3/8, 7 1/4.</p>
    </>
  );
}

// ───────────────────────── layout (reference) geometry ─────────────────────────
type RefDraft = Record<string, unknown> & { type: Reference['type'] };
const REF_DEFAULT: Record<string, RefDraft> = {
  'ref-point': { type: 'point', at: [0, 0, 0] },
  'ref-line': { type: 'line', a: [0, 0, 0], b: [96, 0, 0] },
  'ref-centerline': { type: 'line', a: [0, 0, 0], b: [96, 0, 0], centerline: true },
  'ref-rect': { type: 'rect', origin: [0, 0, 0], width: 96, depth: 96, rotationDeg: 0 },
  'ref-circle': { type: 'circle', center: [0, 0, 0], radius: 60 },
  'ref-arc': { type: 'arc', center: [0, 0, 0], radius: 60, startDeg: 0, endDeg: 90 },
  'ref-polygon': { type: 'polygon', points: [] },
  'ref-ngon': { type: 'ngon', center: [0, 0, 0], radius: 60, sides: 8, fit: 'flats', rotationDeg: 0 },
  'ref-offset': { type: 'offset', sourceId: '', distance: 36 },
  'ref-radial': { type: 'radial', sourceId: '', count: 8, startDeg: 0 },
  'ref-plane': { type: 'plane', point: [0, 0, 0], normal: [1, 0, 0] },
  'ref-elevation': { type: 'elevation', z: 36 },
};
export const REF_TYPE_LABEL: Record<Reference['type'], string> = {
  point: 'Point', line: 'Line', rect: 'Rectangle', circle: 'Circle', arc: 'Arc', polygon: 'Polygon', ngon: 'Regular polygon',
  offset: 'Offset line', radial: 'Radial lines', plane: 'Cutting plane', elevation: 'Level line (elevation)',
};

/** Fields for one piece of layout geometry. Used both for a new one and to edit an existing one. */
export function RefFields({ value, onChange, idp = 'ref' }: { value: RefDraft; onChange: (patch: Record<string, unknown>) => void; idp?: string }) {
  const r = value as unknown as Reference;
  const fmt = useFmt();
  const P = ({ k, label }: { k: string; label: string }) => (
    <Field label={label} wide>
      <div className="row" style={{ justifyContent: 'space-between' }}><label>{label}</label><PickBtn id={`${idp}-pick-${k}`} prompt={`Click the ${label.toLowerCase()}`} onPick={(s) => onChange({ [k]: s.point })} /></div>
      <VecInput idPrefix={`${idp}-${k}`} value={(value[k] as Vec3) ?? [0, 0, 0]} onCommit={(x) => onChange({ [k]: x })} />
    </Field>
  );
  switch (r.type) {
    case 'point': return <P k="at" label="Position" />;
    case 'line': return <><P k="a" label="First end" /><P k="b" label="Second end" /><p className="hint">Length {fmt(v.dist(r.a, r.b))}</p></>;
    case 'rect': return (<>
      <P k="origin" label="Front-left corner" />
      <Field label="Width (left-right)"><LengthInput id={`${idp}-width`} value={r.width} min={1e-6} onCommit={(x) => onChange({ width: x })} /></Field>
      <Field label="Depth (front-back)"><LengthInput id={`${idp}-depth`} value={r.depth} min={1e-6} onCommit={(x) => onChange({ depth: x })} /></Field>
      <Field label="Turned"><AngleInput value={r.rotationDeg} onCommit={(x) => onChange({ rotationDeg: x })} /></Field>
    </>);
    case 'circle': return (<>
      <P k="center" label="Centre" />
      <Field label="Diameter"><LengthInput id={`${idp}-diameter`} value={r.radius * 2} min={1e-6} onCommit={(x) => onChange({ radius: x / 2 })} /></Field>
      <Field label="Radius"><LengthInput id={`${idp}-radius`} value={r.radius} min={1e-6} onCommit={(x) => onChange({ radius: x })} /></Field>
      <Field label="Keep-clear gap"><OptLengthInput id={`${idp}-clearance`} value={r.clearance ?? null} placeholder="none" onCommit={(x) => onChange({ clearance: x ?? undefined })} /></Field>
      <p className="hint">If a keep-clear gap is set, Checks will flag framing that comes closer than this to the circle.</p>
    </>);
    case 'arc': return (<>
      <P k="center" label="Centre" />
      <Field label="Radius"><LengthInput value={r.radius} min={1e-6} onCommit={(x) => onChange({ radius: x })} /></Field>
      <Field label="Starts at"><AngleInput value={r.startDeg} onCommit={(x) => onChange({ startDeg: x })} /></Field>
      <Field label="Ends at"><AngleInput value={r.endDeg} onCommit={(x) => onChange({ endDeg: x })} /></Field>
    </>);
    case 'polygon': return (<>
      <p className="hint">{r.points.length} corner{r.points.length === 1 ? '' : 's'}. Click corners in order around the outline.</p>
      {r.points.map((pt, i) => <VecInput key={i} value={pt} onCommit={(x) => onChange({ points: r.points.map((q, j) => (j === i ? x : q)) })} />)}
      <div className="row">
        <button type="button" className="btn small" data-testid={`${idp}-poly-click`} onClick={() => { let pts = r.points; pickPoint('Click each corner in order (Esc to finish)', (s) => { pts = [...pts, s.point]; onChange({ points: pts }); }, true); }}>Add corners by clicking…</button>
        <button type="button" className="btn small" onClick={() => onChange({ points: [...r.points, r.points[r.points.length - 1] ?? [0, 0, 0]] })}>Add corner</button>
        <button type="button" className="btn small" disabled={!r.points.length} onClick={() => onChange({ points: r.points.slice(0, -1) })}>Remove last</button>
      </div>
    </>);
    case 'ngon': return (<>
      <Field label="Around circle"><RefSelect id={`${idp}-source`} value={r.sourceId ?? ''} types={['circle', 'offset']} none="— own centre & radius —" onChange={(x) => onChange({ sourceId: x || undefined })} /></Field>
      {!r.sourceId && <><P k="center" label="Centre" /><Field label="Radius"><LengthInput value={r.radius} min={1e-6} onCommit={(x) => onChange({ radius: x })} /></Field></>}
      <Field label="Sides"><CountInput id={`${idp}-sides`} value={r.sides} min={3} max={360} onCommit={(x) => onChange({ sides: x })} /></Field>
      <Field label="Fit"><Select id={`${idp}-fit`} value={r.fit} onChange={(x) => onChange({ fit: x })} options={[['flats', 'Flats touch the circle (outside it)'], ['corners', 'Corners touch the circle (inside it)']] as const} /></Field>
      <Field label="Turned"><AngleInput value={r.rotationDeg} onCommit={(x) => onChange({ rotationDeg: x })} /></Field>
    </>);
    case 'offset': return (<>
      <Field label="Offset from"><RefSelect id={`${idp}-source`} value={r.sourceId} types={['circle', 'line', 'rect', 'polygon', 'ngon', 'arc', 'offset']} onChange={(x) => onChange({ sourceId: x })} /></Field>
      <Field label="Distance"><LengthInput id={`${idp}-distance`} value={r.distance} onCommit={(x) => onChange({ distance: x })} /></Field>
      <p className="hint">A positive distance goes outward (bigger circle, outside of an outline). It follows the original if that changes.</p>
    </>);
    case 'radial': return (<>
      <Field label="Inner circle"><RefSelect id={`${idp}-source`} value={r.sourceId} types={['circle', 'offset', 'ngon']} onChange={(x) => onChange({ sourceId: x })} /></Field>
      <Field label="Outer circle"><RefSelect id={`${idp}-outer`} value={r.outerId ?? ''} types={['circle', 'offset', 'ngon']} none="— none —" onChange={(x) => onChange({ outerId: x || undefined })} /></Field>
      <Field label="How many"><CountInput id={`${idp}-count`} value={r.count} min={2} max={360} onCommit={(x) => onChange({ count: x })} /></Field>
      <Field label="First one at"><AngleInput value={r.startDeg} onCommit={(x) => onChange({ startDeg: x })} /></Field>
      <p className="hint">Evenly spaced lines running out from the centre, between the two circles.</p>
    </>);
    case 'plane': return (<>
      <P k="point" label="A point on the plane" />
      <Field label="Faces"><Select value={r.normal.join(',')} onChange={(x) => onChange({ normal: x.split(',').map(Number) })}
        options={[['1,0,0', 'Left ↔ right (a wall running front-back)'], ['0,1,0', 'Front ↔ back (a wall running left-right)'], ['0,0,1', 'Up (a level surface)'], ...(['1,0,0', '0,1,0', '0,0,1'].includes(r.normal.join(',')) ? [] : [[r.normal.join(','), 'Custom direction'] as const])] as const} /></Field>
    </>);
    case 'elevation': return <Field label="Height"><LengthInput id={`${idp}-z`} value={r.z} onCommit={(x) => onChange({ z: x })} /></Field>;
  }
}

function ReferenceForm({ tool }: { tool: ToolId }) {
  const dispatch = useApp((s) => s.dispatch);
  const [draft, setDraft] = useState<RefDraft>(REF_DEFAULT[tool]!);
  const [name, setName] = useState('');
  const add = () => {
    const r = dispatch({ type: 'addReference', ref: { ...(draft as unknown as ReferenceInput), ...(name ? { name } : {}) } }, 'Add layout geometry');
    if (r.report.ok && r.report.createdRefs[0]) { useApp.getState().selectRef(r.report.createdRefs[0]); if (draft.type === 'polygon') setDraft(REF_DEFAULT[tool]!); setName(''); }
  };
  return (
    <>
      <RefFields value={draft} onChange={(patch) => setDraft((d0) => ({ ...d0, ...patch }))} />
      <Field label="Name"><TextInput id="ref-name" value={name} placeholder="(optional)" onCommit={setName} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="ref-add" onClick={add}>Add to layout</button></div>
      <p className="hint">Layout lines are not lumber. Pieces can snap to them, span between their points and be cut to them.</p>
    </>
  );
}

// ───────────────────────── move / rotate / duplicate / align ─────────────────────────
function MoveForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const p = useApp((s) => s.project);
  const [delta, setDelta] = useState<Vec3>([0, 0, 0]);
  const [mode, setMode] = useState<'world' | 'local' | 'line'>('world');
  const [lineId, setLineId] = useState('');
  const [dist, setDist] = useState(6);
  if (!sel.length) return <NeedSel />;
  const ids = sel.map((c) => c.id);
  const alongLine = () => {
    const res = lineId ? resolveRef(p, lineId) : null;
    if (!res || res.kind !== 'segments' || !res.segments[0]) { useApp.getState().toast('warn', 'Choose a layout line to move along.'); return; }
    const d = v.norm(v.sub(res.segments[0][1], res.segments[0][0]));
    dispatch({ type: 'move', ids, delta: v.scale(d, dist) }, 'Move');
  };
  return (
    <>
      <Field label="Measured"><Select id="move-mode" value={mode} onChange={setMode} options={[['world', 'Square to the site (left/right, front/back, up)'], ['local', 'Along the piece itself (length, width, thickness)'], ['line', 'Along a layout line']] as const} /></Field>
      {mode !== 'line' ? (
        <>
          <Field label="Distance" wide><label>{mode === 'world' ? 'Right, back, up (negative = left, front, down)' : 'Along length, across width, through thickness'}</label><VecInput idPrefix="move" value={delta} onCommit={setDelta} /></Field>
          <div className="row">
            <button type="button" className="btn primary" data-testid="move-apply" onClick={() => dispatch({ type: 'move', ids, delta, space: mode }, 'Move')}>Move</button>
            <PickBtn id="move-pick" prompt="Click the point to move FROM" onPick={(a) => pickPoint('Click the point to move TO', (b) => dispatch({ type: 'move', ids, delta: v.sub(b.point, a.point) }, 'Move'))}>From point → to point…</PickBtn>
          </div>
        </>
      ) : (
        <>
          <Field label="Line"><RefSelect value={lineId} onChange={setLineId} types={['line']} /></Field>
          <Field label="Distance"><LengthInput value={dist} onCommit={setDist} /></Field>
          <div className="row"><button type="button" className="btn primary" onClick={alongLine}>Move</button></div>
        </>
      )}
      <p className="hint">You can also drag the selected piece in the view. It snaps to corners, edges and layout lines; hold Shift to drag freely.</p>
    </>
  );
}
function RotateForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [axis, setAxis] = useState<'x' | 'y' | 'z'>('z');
  const [angle, setAngle] = useState(90);
  const [space, setSpace] = useState<'world' | 'local'>('world');
  const [pivot, setPivot] = useState<'each' | 'selection'>('selection');
  if (!sel.length) return <NeedSel />;
  const go = (a: number) => dispatch({ type: 'rotate', ids: sel.map((c) => c.id), axis, angleDeg: a, space, pivot }, 'Rotate');
  return (
    <>
      <Field label="Turn about"><Select id="rot-axis" value={axis} onChange={setAxis} options={space === 'world'
        ? [['z', 'Upright axis (swing on the ground)'], ['y', 'Front-back axis (tip sideways)'], ['x', 'Left-right axis (tip forward/back)']] as const
        : [['x', 'Its own length (roll)'], ['y', 'Its own width'], ['z', 'Its own thickness']] as const} /></Field>
      <Field label="Measured"><Select value={space} onChange={setSpace} options={[['world', 'Square to the site'], ['local', 'About the piece itself']] as const} /></Field>
      <Field label="Pivot"><Select value={pivot} onChange={setPivot} options={[['selection', 'Middle of the selection'], ['each', 'Each piece about its own middle']] as const} /></Field>
      <Field label="Angle"><AngleInput id="rot-angle" value={angle} onCommit={setAngle} /></Field>
      <div className="row">
        <button type="button" className="btn primary" data-testid="rot-apply" onClick={() => go(angle)}>Rotate</button>
        <button type="button" className="btn" onClick={() => go(-angle)}>Other way</button>
      </div>
      <p className="hint">Positive angles turn counter-clockwise when seen from above (or from the positive end of the axis).</p>
    </>
  );
}
function DuplicateForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [offset, setOffset] = useState<Vec3>([0, 16, 0]);
  if (!sel.length) return <NeedSel />;
  return (
    <>
      <Field label="Offset" wide><label>Copy placed this far away — right, back, up</label><VecInput idPrefix="dup" value={offset} onCommit={setOffset} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="dup-apply" onClick={() => { const r = dispatch({ type: 'duplicate', ids: sel.map((c) => c.id), offset }, 'Duplicate'); if (r.report.ok) useApp.getState().select(r.report.created.filter((id) => r.project.components[id])); }}>Make a copy</button></div>
      <p className="hint">The copy keeps the same cuts. For many evenly spaced copies use Row pattern or Radial pattern.</p>
    </>
  );
}
function AlignForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [axis, setAxis] = useState<0 | 1 | 2>(0);
  const [mode, setMode] = useState<'min' | 'center' | 'max' | 'after' | 'before'>('min');
  const [gap, setGap] = useState(0);
  const [spacing, setSpacing] = useState(16);
  if (sel.length < 2) return <NeedSel n={2} />;
  const anchor = sel[sel.length - 1]!;
  const ids = sel.slice(0, -1).map((c) => c.id);
  const lo = ['left', 'front', 'bottom'][axis], hi = ['right', 'back', 'top'][axis];
  return (
    <>
      <p className="hint"><b>{anchor.name}</b> (selected last) stays put. The other {ids.length} move{ids.length === 1 ? 's' : ''} to it.</p>
      <Field label="Direction"><AxisSelect id="align-axis" value={axis} onChange={setAxis} /></Field>
      <Field label="How"><Select id="align-mode" value={mode} onChange={setMode} options={[['min', `Flush on the ${lo} faces`], ['center', 'Centres in line'], ['max', `Flush on the ${hi} faces`], ['after', `Butt against its ${hi} face`], ['before', `Butt against its ${lo} face`]] as const} /></Field>
      {(mode === 'after' || mode === 'before') && <Field label="Gap between"><LengthInput id="align-gap" value={gap} onCommit={setGap} /></Field>}
      <div className="row"><button type="button" className="btn primary" data-testid="align-apply" onClick={() => dispatch({ type: 'align', ids, anchorId: anchor.id, axis, mode, clearance: gap }, 'Align')}>Align</button></div>
      <h3>Spacing</h3>
      <Field label="On centre"><LengthInput id="space-oc" value={spacing} min={1e-6} onCommit={setSpacing} /></Field>
      <div className="row">
        <button type="button" className="btn" data-testid="space-apply" onClick={() => dispatch({ type: 'spaceOnCenter', ids: sel.map((c) => c.id), axis, spacing }, 'Space on centre')}>Space on centre</button>
        <button type="button" className="btn" data-testid="space-distribute" disabled={sel.length < 3} onClick={() => dispatch({ type: 'distribute', ids: sel.map((c) => c.id), axis }, 'Distribute')}>Spread evenly</button>
      </div>
      <p className="hint">Spacing keeps the first piece (lowest along that direction) where it is. "Spread evenly" keeps both end pieces.</p>
    </>
  );
}
function BetweenForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const fmt = useFmt();
  const [a, setA] = useState<SnapInfo | null>(null);
  const [b, setB] = useState<SnapInfo | null>(null);
  const [justify, setJustify] = useState<'left' | 'center' | 'right'>('center');
  const [lift, setLift] = useState(0);
  if (sel.length !== 1) return <p className="hint">Select one piece. It will be turned and cut to length to span between two points you pick.</p>;
  const end = (s: SnapInfo): Vec3 | PointRef => s.refPoint ?? s.point;
  return (
    <>
      <div className="row"><PickBtn id="between-a" prompt="Click the first point" onPick={setA}>First point…</PickBtn><span>{a ? a.label : 'not picked'}</span></div>
      <div className="row"><PickBtn id="between-b" prompt="Click the second point" onPick={setB}>Second point…</PickBtn><span>{b ? b.label : 'not picked'}</span></div>
      {a && b && <p className="hint">Span {fmt(v.dist(a.point, b.point))}{a.refPoint && b.refPoint ? ' — both ends are layout points, so the piece will follow them if the layout changes.' : ''}</p>}
      <Field label="Sits"><Select id="between-justify" value={justify} onChange={setJustify} options={[['center', 'Centred on the line'], ['left', 'To the left of the line'], ['right', 'To the right of the line']] as const} /></Field>
      <Field label="Raised by"><LengthInput value={lift} onCommit={setLift} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="between-apply" disabled={!a || !b} onClick={() => a && b && dispatch({ type: 'placeBetween', id: sel[0]!.id, a: end(a), b: end(b), justify, lift }, 'Fit between points')}>Fit between</button></div>
    </>
  );
}
function ArrayForm({ radial }: { radial: boolean }) {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [count, setCount] = useState(radial ? 8 : 4);
  const [step, setStep] = useState<Vec3>([0, 16, 0]);
  const [center, setCenter] = useState<Vec3>([0, 0, 0]);
  const [centerRef, setCenterRef] = useState('');
  const [countRef, setCountRef] = useState('');
  const [sweep, setSweep] = useState(360);
  if (!sel.length) return <NeedSel />;
  const create = () => dispatch({
    type: 'createArray', array: {
      type: radial ? 'radial' : 'linear', sourceIds: sel.map((c) => c.id), count,
      ...(radial ? { sweepDeg: sweep, ...(centerRef ? { centerRef } : { center }), ...(countRef ? { countFromRef: countRef } : {}) } : { step }),
    },
  }, radial ? 'Radial pattern' : 'Row pattern');
  return (
    <>
      <Field label="Total count"><CountInput id="array-count" value={count} min={2} onCommit={setCount} /></Field>
      {radial ? (
        <>
          <Field label="Around"><RefSelect id="array-center-ref" value={centerRef} onChange={setCenterRef} types={['circle', 'offset', 'ngon', 'point']} none="— a point I pick —" /></Field>
          {!centerRef && <Field label="Centre" wide><div className="row" style={{ justifyContent: 'space-between' }}><label>Centre point</label><PickBtn prompt="Click the centre to repeat around" onPick={(s) => setCenter(s.point)} /></div><VecInput idPrefix="array-center" value={center} onCommit={setCenter} /></Field>}
          <Field label="Through"><AngleInput id="array-sweep" value={sweep} onCommit={setSweep} /></Field>
          <Field label="Count from"><RefSelect id="array-count-ref" value={countRef} onChange={setCountRef} types={['radial', 'ngon']} none="— the number above —" /></Field>
        </>
      ) : (
        <Field label="Spacing" wide><label>Spacing, centre to centre — right, back, up</label><VecInput idPrefix="array-step" value={step} onCommit={setStep} /></Field>
      )}
      <div className="row"><button type="button" className="btn primary" data-testid="array-apply" onClick={create}>Create pattern</button></div>
      <p className="hint">The count includes the original. Copies follow the original: change the original or the count later and they update. A copy you move or cut by hand is kept as you left it and flagged.</p>
    </>
  );
}

// ───────────────────────── cutting ─────────────────────────
/** Shows the waste of a pending cut in red on the first selected board. */
function useCutPreview(c: Component | undefined, op: MachiningOpInput | null) {
  const key = op ? JSON.stringify(op) : '';
  const ready = useApp((s) => s.kernelReady);
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !c || !op || !ready || !kernelReady()) { vp?.setPreview(null); return; }
    let waste = null;
    try { waste = evaluateWaste(c.stock, c.ops, { ...op, id: 'preview', enabled: true } as MachiningOp); } catch { waste = null; }
    vp.setPreview(waste ? [{ mesh: waste, frame: c.placement, color: '#d32f2f', opacity: 0.6 }] : null);
    return () => vp.setPreview(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, key, ready]);
}
const FACES = [['top', 'Top face'], ['bottom', 'Bottom face'], ['front', 'Front edge'], ['back', 'Back edge']] as const;
const applyOp = (sel: Component[], op: MachiningOpInput, label: string) => useApp.getState().dispatch({ type: 'addOp', ids: sel.map((c) => c.id), op }, label);
const PreviewNote = () => <p className="hint"><span style={{ color: '#d32f2f', fontWeight: 700 }}>Red</span> in the view is the waste that will be removed. Everything else is kept.</p>;

function CrosscutForm() {
  const sel = useSelected();
  const fmt = useFmt();
  const c = sel[0];
  const [end, setEnd] = useState<'start' | 'end'>('end');
  const [at, setAt] = useState<number | null>(null);
  const [miter, setMiter] = useState(0);
  const [bevel, setBevel] = useState(0);
  const [measuredAt, setMeasuredAt] = useState<'long' | 'short' | 'center'>('long');
  const atVal = at ?? (c ? (end === 'end' ? c.stock.length - 12 : 12) : 0);
  const op: MachiningOpInput | null = c ? { type: 'crosscut', end, at: atVal, miter, bevel, measuredAt: miter || bevel ? measuredAt : 'center' } : null;
  useCutPreview(c, op);
  if (!c || !op) return <NeedSel what="board" />;
  let info: ReturnType<typeof crosscutPlane> | null = null;
  try { info = crosscutPlane(c.stock, { ...op, id: 'p', enabled: true } as Extract<MachiningOp, { type: 'crosscut' }>); } catch { info = null; }
  const angled = miter !== 0 || bevel !== 0;
  return (
    <>
      <Field label="Which end"><Select id="cut-end" value={end} onChange={(x) => { setEnd(x); setAt(null); }} options={[['end', 'Far end (cut off the far end)'], ['start', 'Start end (cut off the start)']] as const} /></Field>
      <Field label="Cut at"><LengthInput id="cut-at" value={atVal} onCommit={setAt} title="Measured along the board from its start end" /></Field>
      <Field label="Miter"><AngleInput id="cut-miter" value={miter} limit={89.9} onCommit={setMiter} title="Angle across the wide face. 0° is a square cut." /></Field>
      <Field label="Bevel"><AngleInput id="cut-bevel" value={bevel} limit={89.9} onCommit={setBevel} title="Blade tilt through the thickness. 0° is a square cut." /></Field>
      {angled && <Field label="Measured to"><Select id="cut-measured" value={measuredAt} onChange={setMeasuredAt} options={[['long', 'Long point'], ['short', 'Short point'], ['center', 'Middle of the board']] as const} /></Field>}
      {info && (
        <div className="readout" data-testid="cut-readout">
          <div><span>Stock length</span><b>{fmt(c.stock.length)}</b></div>
          {angled ? <><div><span>Long point at</span><b>{fmt(info.longX)}</b></div><div><span>Short point at</span><b>{fmt(info.shortX)}</b></div></> : <div><span>Square cut at</span><b>{fmt(info.centerX)}</b></div>}
          <div><span>Kept length{angled ? ' (long point)' : ''}</span><b>{fmt(end === 'end' ? info.longX : c.stock.length - info.longX)}</b></div>
          {miter !== 0 && <div><span>Miter: saw setting / angle at the tip</span><b>{Math.abs(miter)}° / {90 - Math.abs(miter)}°</b></div>}
          {bevel !== 0 && <div><span>Bevel: blade tilt / angle at the tip</span><b>{Math.abs(bevel)}° / {90 - Math.abs(bevel)}°</b></div>}
        </div>
      )}
      <div className="row"><button type="button" className="btn primary" data-testid="cut-apply" onClick={() => applyOp(sel, op, 'Cut')}>Make the cut{sel.length > 1 ? ` on ${sel.length} boards` : ''}</button></div>
      <PreviewNote />
      <p className="hint">Angles are saw settings: 0° is square, 45° is a standard miter. A positive miter leaves the long point on the front edge, a negative one on the back edge; a positive bevel leaves the long point on the bottom face. All distances are from the start end of the board.</p>
    </>
  );
}
function RipForm() {
  const sel = useSelected();
  const c = sel[0];
  const [axis, setAxis] = useState<'width' | 'thickness'>('width');
  const [keep, setKeep] = useState<number | null>(null);
  const [from, setFrom] = useState<'near' | 'far'>('near');
  const [bevel, setBevel] = useState(0);
  const full = c ? (axis === 'width' ? c.stock.width : c.stock.thickness) : 0;
  const op: MachiningOpInput | null = c ? { type: 'rip', axis, keep: keep ?? full / 2, from, bevel } : null;
  useCutPreview(c, op);
  if (!c || !op) return <NeedSel what="board" />;
  return (
    <>
      <Field label="Rip"><Select id="rip-axis" value={axis} onChange={(x) => { setAxis(x); setKeep(null); }} options={[['width', 'To width (narrower board)'], ['thickness', 'To thickness (re-saw thinner)']] as const} /></Field>
      <Field label="Keep"><LengthInput id="rip-keep" value={op.type === 'rip' ? op.keep : 0} min={1e-6} onCommit={setKeep} /></Field>
      <Field label="Keep the"><Select value={from} onChange={setFrom} options={axis === 'width' ? [['near', 'Front edge side'], ['far', 'Back edge side']] as const : [['near', 'Bottom face side'], ['far', 'Top face side']] as const} /></Field>
      <Field label="Blade tilt"><AngleInput value={bevel} limit={60} onCommit={setBevel} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="rip-apply" onClick={() => applyOp(sel, op, 'Rip')}>Rip</button></div>
      <PreviewNote />
    </>
  );
}
function NotchForm() {
  const sel = useSelected();
  const c = sel[0];
  const [face, setFace] = useState<Face>('bottom');
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(5.5);
  const [depth, setDepth] = useState(1.5);
  const [partial, setPartial] = useState(false);
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(1.5);
  const op: MachiningOpInput | null = c ? { type: 'notch', face, at, length, depth, ...(partial ? { across: { offset, size } } : {}) } : null;
  useCutPreview(c, op);
  if (!c || !op) return <NeedSel what="board" />;
  return (
    <>
      <Field label="Cut into"><Select id="notch-face" value={face} onChange={setFace} options={FACES} /></Field>
      <Field label="Starts at"><LengthInput id="notch-at" value={at} onCommit={setAt} title="From the start end of the board" /></Field>
      <Field label="Notch length"><LengthInput id="notch-length" value={length} min={1e-6} onCommit={setLength} /></Field>
      <Field label="Notch depth"><LengthInput id="notch-depth" value={depth} min={1e-6} onCommit={setDepth} /></Field>
      <div className="row"><Toggle on={partial} onChange={setPartial}>Only part-way across</Toggle></div>
      {partial && <><Field label="In from side"><LengthInput value={offset} onCommit={setOffset} /></Field><Field label="Notch width"><LengthInput value={size} min={1e-6} onCommit={setSize} /></Field></>}
      <div className="row"><button type="button" className="btn primary" data-testid="notch-apply" onClick={() => applyOp(sel, op, 'Notch')}>Cut the notch</button></div>
      <PreviewNote />
    </>
  );
}
function HoleForm() {
  const sel = useSelected();
  const c = sel[0];
  const [face, setFace] = useState<Face>('top');
  const [at, setAt] = useState(6);
  const [offset, setOffset] = useState<number | null>(null);
  const [dia, setDia] = useState(0.5);
  const [depth, setDepth] = useState<number | null>(null);
  const across = c ? (face === 'top' || face === 'bottom' ? c.stock.width : c.stock.thickness) : 0;
  const op: MachiningOpInput | null = c ? { type: 'hole', face, at, offset: offset ?? across / 2, diameter: dia, ...(depth !== null ? { depth } : {}) } : null;
  useCutPreview(c, op);
  if (!c || !op) return <NeedSel what="board" />;
  return (
    <>
      <Field label="Drill into"><Select value={face} onChange={(x) => { setFace(x); setOffset(null); }} options={FACES} /></Field>
      <Field label="From start end"><LengthInput id="hole-at" value={at} onCommit={setAt} /></Field>
      <Field label="In from side"><LengthInput value={offset ?? across / 2} onCommit={setOffset} /></Field>
      <Field label="Diameter"><LengthInput id="hole-dia" value={dia} min={1e-6} onCommit={setDia} /></Field>
      <Field label="Depth"><OptLengthInput value={depth} placeholder="all the way through" onCommit={setDepth} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="hole-apply" onClick={() => applyOp(sel, op, 'Drill')}>Drill</button></div>
      <PreviewNote />
    </>
  );
}
function CutRefForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const p = useApp((s) => s.project);
  const [refId, setRefId] = useState('');
  const [index, setIndex] = useState(0);
  const [keep, setKeep] = useState<'auto' | '1' | '-1'>('auto');
  const res = refId && p.references[refId] ? resolveRef(p, refId) : null;
  const nSeg = res?.kind === 'segments' ? res.segments.length : res?.kind === 'polygon' ? res.points.length : 1;
  if (!sel.length) return <NeedSel what="board" />;
  return (
    <>
      <Field label="Cut along"><RefSelect id="cutref-ref" value={refId} onChange={(x) => { setRefId(x); setIndex(0); }} types={['line', 'plane', 'elevation', 'radial', 'rect', 'polygon', 'ngon', 'offset']} /></Field>
      {nSeg > 1 && <Field label="Which line"><CountInput id="cutref-index" value={index + 1} min={1} max={nSeg} onCommit={(x) => setIndex(x - 1)} /></Field>}
      <Field label="Keep"><Select value={keep} onChange={setKeep} options={[['auto', 'The bigger part of each board'], ['1', 'The left side of the line'], ['-1', 'The right side of the line']] as const} /></Field>
      <div className="row"><button type="button" className="btn primary" data-testid="cutref-apply" disabled={!refId} onClick={() => dispatch({ type: 'cutToReference', ids: sel.map((c) => c.id), refId, index, keep: keep === 'auto' ? 'auto' : (Number(keep) as 1 | -1) }, 'Cut to layout line')}>Cut {sel.length} board{sel.length === 1 ? '' : 's'} to the line</button></div>
      <p className="hint">The cut is a plumb (vertical) cut straight down through the layout line, or along the plane. It stays tied to the line: move the line and the cut follows. "Left" and "right" are as seen walking from the line's first end to its second.</p>
    </>
  );
}
function BoundaryForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [refId, setRefId] = useState('');
  const [keep, setKeep] = useState<'inside' | 'outside'>('outside');
  const [del, setDel] = useState(true);
  if (!sel.length) return <NeedSel what="board" />;
  return (
    <>
      <Field label="Boundary"><RefSelect id="bound-ref" value={refId} onChange={setRefId} types={['circle', 'offset', 'rect', 'polygon', 'ngon']} /></Field>
      <Field label="Keep what is"><Select id="bound-keep" value={keep} onChange={setKeep} options={[['outside', 'Outside the boundary'], ['inside', 'Inside the boundary']] as const} /></Field>
      <div className="row"><Toggle on={del} onChange={setDel}>Remove boards that are cut away completely</Toggle></div>
      <div className="row"><button type="button" className="btn primary" data-testid="bound-apply" disabled={!refId} onClick={() => dispatch({ type: 'trimToBoundary', ids: sel.map((c) => c.id), refId, keep, deleteRemoved: del }, 'Trim to boundary')}>Trim {sel.length} board{sel.length === 1 ? '' : 's'}</button></div>
      <p className="hint">Trims every selected board where it crosses the boundary — for example decking around a pool. A board cut into two by the boundary becomes two separate pieces. Curved cuts are true to within 0.005". The trim follows the boundary if its size changes.</p>
    </>
  );
}
function SplitForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const c = sel[0];
  const [at, setAt] = useState<number | null>(null);
  const [miter, setMiter] = useState(0);
  const [bevel, setBevel] = useState(0);
  if (sel.length !== 1 || !c) return <p className="hint">Select one board to cut into two pieces.</p>;
  const atVal = at ?? c.stock.length / 2;
  return (
    <>
      <Field label="Cut at"><LengthInput id="split-at" value={atVal} min={0} onCommit={setAt} title="From the start end, at the middle of the board" /></Field>
      <Field label="Miter"><AngleInput value={miter} limit={89.9} onCommit={setMiter} /></Field>
      <Field label="Bevel"><AngleInput value={bevel} limit={89.9} onCommit={setBevel} /></Field>
      <div className="row">
        <button type="button" className="btn primary" data-testid="split-apply" onClick={() => dispatch({ type: 'split', id: c.id, at: atVal, miter, bevel }, 'Cut in two')}>Cut in two</button>
        <button type="button" className="btn" onClick={() => dispatch({ type: 'splitPieces', id: c.id }, 'Separate pieces')}>Separate loose pieces</button>
      </div>
      <p className="hint">Both pieces are kept. The first keeps its name; the second becomes a new piece that remembers where it came from. No saw-kerf allowance is taken.</p>
    </>
  );
}

// ───────────────────────── measuring ─────────────────────────
function MeasureForm({ angle }: { angle: boolean }) {
  const fmt = useFmt();
  const dispatch = useApp((s) => s.dispatch);
  const sel = useSelected();
  const [pts, setPts] = useState<SnapInfo[]>([]);
  const need = angle ? 3 : 2;
  useEffect(() => {
    let cur: SnapInfo[] = [];
    const prompt = angle ? 'Click: one arm, then the corner, then the other arm' : 'Click the two points to measure between';
    pickPoint(prompt, (s) => { cur = cur.length >= need ? [s] : [...cur, s]; setPts(cur); }, true);
    return () => { useApp.getState().requestPick(null); viewportRef.current?.setTemp([]); };
  }, [angle, need]);
  const a = pts[0]?.point, b = pts[1]?.point, c = pts[2]?.point;
  let deg: number | null = null;
  if (angle && a && b && c) { const u = v.norm(v.sub(a, b)), w = v.norm(v.sub(c, b)); deg = (Math.acos(Math.max(-1, Math.min(1, v.dot(u, w)))) * 180) / Math.PI; }
  useEffect(() => {
    const vp = viewportRef.current; if (!vp) return;
    const P = pts.map((s) => s.point);
    if (!angle && a && b) vp.setTemp(P, { text: fmt(v.dist(a, b)), at: v.lerp(a, b, 0.5) });
    else if (angle && deg !== null && b) vp.setTemp(P, { text: `${deg.toFixed(2)}°`, at: b });
    else vp.setTemp(P);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts]);
  const two = sel.length === 2 ? [worldAabb(sel[0]!), worldAabb(sel[1]!)] as const : null;
  return (
    <>
      <p className="hint">{pts.length < need ? `Point ${pts.length + 1} of ${need}: click in the view. The marker shows what it is snapping to.` : 'Click again to start a new measurement.'}</p>
      {!angle && a && b && (
        <div className="readout" data-testid="measure-readout">
          <div><span>Straight distance</span><b data-testid="measure-distance">{fmt(v.dist(a, b))}</b></div>
          <div><span>Level (horizontal)</span><b>{fmt(Math.hypot(b[0] - a[0], b[1] - a[1]))}</b></div>
          <div><span>Rise (vertical)</span><b>{fmt(Math.abs(b[2] - a[2]))}</b></div>
          <div><span>Left ↔ right</span><span>{fmt(Math.abs(b[0] - a[0]))}</span></div>
          <div><span>Front ↔ back</span><span>{fmt(Math.abs(b[1] - a[1]))}</span></div>
        </div>
      )}
      {angle && deg !== null && <div className="readout" data-testid="measure-readout"><div><span>Angle at the corner</span><b>{deg.toFixed(2)}°</b></div><div><span>Supplement</span><span>{(180 - deg).toFixed(2)}°</span></div></div>}
      <div className="row">
        <button type="button" className="btn" data-testid="measure-pin" disabled={pts.length < need} onClick={() => { dispatch({ type: 'pinMeasure', kind: angle ? 'angle' : 'distance', anchors: pts.map(toAnchor) }, 'Pin measurement'); setPts([]); }}>Pin this measurement</button>
        <button type="button" className="btn" disabled={!pts.length} onClick={() => setPts([])}>Clear</button>
      </div>
      <p className="hint">A pinned measurement stays on the drawing and follows the pieces it is attached to.</p>
      {two && (
        <>
          <h3>Between the two selected pieces</h3>
          <div className="readout">
            <div><span>Centre to centre</span><b>{fmt(v.dist(worldCenter(sel[0]!), worldCenter(sel[1]!)))}</b></div>
            {AXES.map(([ax, label]) => {
              const gap = Math.max(two[0].min[ax] - two[1].max[ax], two[1].min[ax] - two[0].max[ax]);
              return <div key={ax}><span>Face to face, {label.toLowerCase()}</span><span>{gap > 1e-6 ? fmt(gap) : 'overlapping'}</span></div>;
            })}
            {AXES.map(([ax, label]) => <div key={`c${ax}`}><span>Centres, {label.toLowerCase()}</span><span>{fmt(Math.abs(worldCenter(sel[0]!)[ax] - worldCenter(sel[1]!)[ax]))}</span></div>)}
          </div>
        </>
      )}
    </>
  );
}
function SectionForm() {
  const section = useApp((s) => s.section);
  const set = useApp((s) => s.set);
  const fmt = useFmt();
  const [lo, hi] = viewportRef.current?.modelExtent(section.axis) ?? [-100, 100];
  const upd = (patch: Partial<typeof section>) => set({ section: { ...section, ...patch } });
  return (
    <>
      <div className="row"><Toggle id="section-on" on={section.enabled} onChange={(x) => upd({ enabled: x, ...(x && (section.offset < lo || section.offset > hi) ? { offset: (lo + hi) / 2 } : {}) })}>{section.enabled ? 'Section cut is ON' : 'Turn section cut on'}</Toggle></div>
      <Field label="Slice across"><AxisSelect value={section.axis} onChange={(a) => { const [l2, h2] = viewportRef.current?.modelExtent(a) ?? [-100, 100]; upd({ axis: a, offset: (l2 + h2) / 2 }); }} /></Field>
      <Field label="Position"><LengthInput id="section-offset" value={section.offset} onCommit={(x) => upd({ offset: x })} /></Field>
      <input type="range" aria-label="Section position" min={lo} max={hi} step={0.5} value={Math.min(hi, Math.max(lo, section.offset))} onChange={(e) => upd({ offset: Number(e.target.value) })} style={{ width: '100%' }} />
      <div className="row"><Toggle on={section.flip} onChange={(x) => upd({ flip: x })}>Show the other side</Toggle><span className="hint">at {fmt(section.offset)}</span></div>
      <p className="hint">The section cut only hides part of the drawing so you can look inside. It does not cut any lumber.</p>
    </>
  );
}

// ───────────────────────── dispatcher ─────────────────────────
export const TOOL_TITLE: Partial<Record<ToolId, string>> = {
  'add-lumber': 'Add lumber', 'add-post': 'Add a post', 'add-beam': 'Add a beam', 'add-joist': 'Add a joist', 'add-rim': 'Add a rim joist', 'add-blocking': 'Add blocking',
  'add-decking': 'Add a decking board', 'add-rail': 'Add a railing member', 'add-baluster': 'Add a baluster', 'add-stair': 'Add a stair part', 'add-footing': 'Add a footing', 'add-generic': 'Add another object',
  'ref-point': 'Layout point', 'ref-line': 'Layout line', 'ref-centerline': 'Centerline', 'ref-rect': 'Layout rectangle', 'ref-circle': 'Layout circle', 'ref-arc': 'Layout arc',
  'ref-polygon': 'Layout polygon', 'ref-ngon': 'Regular polygon', 'ref-offset': 'Offset line', 'ref-radial': 'Radial lines', 'ref-plane': 'Cutting plane', 'ref-elevation': 'Level line',
  move: 'Move', rotate: 'Rotate', duplicate: 'Duplicate', align: 'Align & space', spacing: 'Align & space', between: 'Fit between two points', 'linear-array': 'Row pattern', 'radial-array': 'Radial pattern',
  'cut-cross': 'Crosscut / miter / bevel', 'cut-rip': 'Rip', 'cut-notch': 'Notch', 'cut-hole': 'Drill a hole', 'cut-ref': 'Cut to a layout line', 'cut-boundary': 'Trim to a boundary', 'cut-split': 'Cut a board in two',
  measure: 'Measure distance', 'measure-angle': 'Measure angle', section: 'Section cut',
};
export function ToolPanel() {
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const title = TOOL_TITLE[tool];
  if (!title) return null;
  let body: ReactNode = null;
  if (tool.startsWith('add-')) body = <AddForm key={tool} kind={tool.slice(4) as ComponentKind} />;
  else if (tool.startsWith('ref-')) body = <ReferenceForm key={tool} tool={tool} />;
  else switch (tool) {
    case 'move': body = <MoveForm />; break;
    case 'rotate': body = <RotateForm />; break;
    case 'duplicate': body = <DuplicateForm />; break;
    case 'align': case 'spacing': body = <AlignForm />; break;
    case 'between': body = <BetweenForm />; break;
    case 'linear-array': body = <ArrayForm key="lin" radial={false} />; break;
    case 'radial-array': body = <ArrayForm key="rad" radial />; break;
    case 'cut-cross': body = <CrosscutForm />; break;
    case 'cut-rip': body = <RipForm />; break;
    case 'cut-notch': body = <NotchForm />; break;
    case 'cut-hole': body = <HoleForm />; break;
    case 'cut-ref': body = <CutRefForm />; break;
    case 'cut-boundary': body = <BoundaryForm />; break;
    case 'cut-split': body = <SplitForm />; break;
    case 'measure': body = <MeasureForm key="d" angle={false} />; break;
    case 'measure-angle': body = <MeasureForm key="a" angle />; break;
    case 'section': body = <SectionForm />; break;
    default: body = null;
  }
  return (
    <div className="toolcard" data-testid="toolcard">
      <div className="tc-head"><span>{title}</span><button type="button" className="btn small" data-testid="tool-done" onClick={() => setTool('select')}>Done</button></div>
      {body}
    </div>
  );
}
