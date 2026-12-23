/**
 * Tool forms shown at the top of the right-hand panel. Every button here ends in an ordinary construction
 * command (`dispatch`), the same commands the sample projects are scripted from.
 */
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { v, type Vec3 } from '../core/math';
import { crosscutPlane } from '../core/geometry/machining';
import { evaluateWaste, kernelReady } from '../core/geometry/solid';
import { resolveRef } from '../core/geometry/reference';
import { worldAabb, worldCenter, type OrientationPreset } from '../core/geometry/bounds';
import { toWorld } from '../core/math';
import { useAnnots, useSlots, type Annot } from '../annotate';
import { resolveDraft } from '../annotate/geometry';
import { LUMBER_SIZES, MATERIALS, lookupLumber } from '../core/lumber/library';
import { KIND_LABEL, type Anchor, type Component, type ComponentKind, type Face, type MachiningOp, type MachiningOpInput, type PointRef, type Project, type Reference, type ReferenceInput, type Stock } from '../core/model/types';
import { useApp, type SnapInfo, type ToolId } from '../state/store';
import { viewportRef } from '../render/viewport';
import { FormGuide, Go, type OpId, crosscutProblem, draftProblem, opOfTool, refNeeded, ripProblem, rules, splitProblem, type Guidance, type RefNeed } from '../assist';
import { AngleInput, CountInput, Field, LengthInput, OptLengthInput, Select, TextInput, Toggle, VecInput, useFmt } from './inputs';

// ───────────────────────── helpers ─────────────────────────
export function pickPoint(prompt: string, cb: (s: SnapInfo) => void, keep = false) {
  useApp.getState().requestPick({ prompt, onPick: (s) => { if (!keep) useApp.getState().requestPick(null); cb(s); } });
}
function PickBtn({ prompt, onPick, children, id, op }: { prompt: string; onPick: (s: SnapInfo) => void; children?: ReactNode; id?: string; op?: OpId }) {
  if (op) return <Go id={id} op={op} onClick={() => pickPoint(prompt, onPick)}>{children}</Go>;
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
/**
 * The board a cutting form describes: the first one selected or, while nothing is selected, the one it was describing
 * a moment ago — so the form and everything typed into it stay put while the assistance note asks for a board.
 */
function useBoard(sel: Component[]): { c: Component | undefined; waiting: boolean } {
  const held = useRef<string | null>(null);
  const comps = useApp((s) => s.project.components);
  if (sel[0]) held.current = sel[0].id;
  const c = sel[0] ?? (held.current ? comps[held.current] : undefined);
  return { c, waiting: !sel.length };
}
/** The four corners of a board's cross-section at each given distance along it — the line a saw would follow. */
function cutPath(c: Component, xs: number[]): Vec3[] {
  const { width: w, thickness: t } = c.stock;
  const yz: [number, number][] = [[0, 0], [w, 0], [0, t], [w, t]];
  return [0, 1, 3, 2].map((i) => toWorld(c.placement, [xs[i] ?? xs[0]!, yz[i]![0], yz[i]![1]]));
}
const midOf = (c: Component, x: number): Vec3 => toWorld(c.placement, [x, c.stock.width / 2, c.stock.thickness]);
const centreOf = (sel: Component[]): Vec3 => { const s: Vec3 = [0, 0, 0]; for (const c of sel) { const m = worldCenter(c); s[0] += m[0]; s[1] += m[1]; s[2] += m[2]; } return v.scale(s, 1 / Math.max(1, sel.length)); };
/** The piece(s) a tool is working on, named in the drawing. */
function subject(sel: Component[], tag: string, key = 'subject'): Annot[] {
  if (!sel.length) return [];
  if (sel.length === 1) return [{ key, geo: { piece: sel[0]!.id }, tag, label: sel[0]!.name, role: 'subject', priority: 5 }];
  return [{ key, geo: { pieces: sel.map((c) => c.id) }, tag, label: `${sel.length} pieces`, role: 'subject', priority: 5 }];
}
/** Which end of a board lengths are measured from. */
function endAnnots(c: Component, fields: string[], far = false): Annot[] {
  return [
    { key: 'end-start', geo: { piece: c.id, part: 'start' }, label: 'Start end', note: 'Distances are measured from here', role: 'guide', priority: 6, field: fields },
    ...(far ? [{ key: 'end-far', geo: { piece: c.id, part: 'end' as const }, label: 'Far end', role: 'guide' as const, priority: 4, field: fields }] : []),
  ];
}
const toAnchor = (s: SnapInfo): Anchor => ({ point: s.point, ...(s.componentId ? { componentId: s.componentId } : {}), ...(s.refPoint ? { ref: s.refPoint } : {}) });
const refsOf = (p: Project, types: Reference['type'][]) => Object.values(p.references).filter((r) => types.includes(r.type));
/**
 * A list of layout references to choose from. With `slot` it is also linked to the drawing: the candidates are
 * labelled there by the same names this list shows, and clicking one sets this field through the same `onChange`.
 */
function RefSelect({ value, onChange, types, id, none, slot }: { value: string; onChange: (id: string) => void; types: Reference['type'][]; id?: string; none?: string; slot?: { label: string; role: 'primary' | 'secondary' | 'guide'; auto?: boolean; index?: number; note?: string; passive?: boolean } }) {
  const p = useApp((s) => s.project);
  const list = refsOf(p, types);
  useSlots(() => (slot && id ? [{ field: id, label: slot.label, role: slot.role, value: p.references[value] ? value : '', candidates: list.map((r) => ({ id: r.id, name: r.name })), onPick: onChange, ...(slot.auto ? { auto: true } : {}), ...(slot.index !== undefined ? { index: slot.index } : {}), ...(slot.note ? { note: slot.note } : {}), ...(slot.passive ? { passive: true } : {}) }] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, slot?.label, slot?.role, slot?.auto, slot?.index, slot?.note, slot?.passive, value, list.map((r) => `${r.id}:${r.name}`).join('|')]);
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
  const project = useApp((s) => s.project);
  const editing = idp !== 'ref';
  // what the numbers in this form mean, drawn on the layout itself
  useAnnots(() => {
    const out: Annot[] = [];
    const res = resolveDraft(project, value);
    if (!res) return out;
    if (r.type === 'circle' && res.kind === 'circle') {
      const c = res.center, R = res.radius, e: Vec3 = [c[0] + R, c[1], c[2]], w: Vec3 = [c[0] - R, c[1], c[2]];
      out.push({ key: 'centre', geo: { point: c }, label: 'Centre', note: 'Everything is measured from here', role: 'guide', priority: 6, field: [`${idp}-pick-center`, `${idp}-center-x`, `${idp}-center-y`, `${idp}-center-z`] });
      out.push({ key: 'radius', geo: { segment: [c, e] }, label: `Radius ${fmt(R)}`, note: 'Centre to the line', role: 'measure', when: 'active', field: `${idp}-radius`, priority: 9 });
      out.push({ key: 'diameter', geo: { segment: [w, e] }, label: `Diameter ${fmt(R * 2)}`, note: 'Straight across, through the centre', role: 'measure', when: 'active', field: `${idp}-diameter`, priority: 9 });
    }
    if (r.type === 'offset' && r.sourceId && project.references[r.sourceId]) {
      const src = resolveRef(project, r.sourceId);
      if (src.kind === 'circle' && res.kind === 'circle') {
        const k = Math.SQRT1_2, a: Vec3 = [src.center[0] - src.radius * k, src.center[1] - src.radius * k, src.center[2]], b: Vec3 = [res.center[0] - res.radius * k, res.center[1] - res.radius * k, res.center[2]];
        out.push({ key: 'distance', geo: { segment: [a, b], arrow: true }, label: `Distance ${fmt(Math.abs(r.distance))}`, note: r.distance >= 0 ? 'Outward, away from the centre' : 'Inward, toward the centre', role: 'measure', field: `${idp}-distance`, priority: 7 });
      }
    }
    if (r.type === 'radial' || (r.type === 'ngon' && r.sourceId)) {
      const src = r.sourceId && project.references[r.sourceId] ? resolveRef(project, r.sourceId) : null;
      const c = src && (src.kind === 'circle' || src.kind === 'polygon') ? src.center : null;
      if (c) out.push({ key: 'centre', geo: { point: c }, label: r.type === 'radial' ? 'Common centre' : 'Centre', note: r.type === 'radial' ? 'Every radial line aims at this point' : 'Centre of the circle it follows', role: 'guide', priority: 5 });
    }
    // editing something already drawn: stay quiet until one of its boxes is pointed at or typed in
    return editing ? out.filter((a) => a.field).map((a) => ({ ...a, when: 'active' as const })) : out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.references, JSON.stringify(value), idp, fmt]);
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
        {r.points.length > 0 && <button type="button" className="btn small" onClick={() => onChange({ points: r.points.slice(0, -1) })}>Remove last</button>}
      </div>
    </>);
    case 'ngon': return (<>
      <Field label="Around circle"><RefSelect id={`${idp}-source`} value={r.sourceId ?? ''} types={['circle', 'offset']} none="— own centre & radius —" slot={{ label: 'Around circle', role: 'primary', passive: editing, note: 'The curve the straight sides follow' }} onChange={(x) => onChange({ sourceId: x || undefined })} /></Field>
      {!r.sourceId && <><P k="center" label="Centre" /><Field label="Radius"><LengthInput value={r.radius} min={1e-6} onCommit={(x) => onChange({ radius: x })} /></Field></>}
      <Field label="Sides"><CountInput id={`${idp}-sides`} value={r.sides} min={3} max={360} onCommit={(x) => onChange({ sides: x })} /></Field>
      <Field label="Fit"><Select id={`${idp}-fit`} value={r.fit} onChange={(x) => onChange({ fit: x })} options={[['flats', 'Flats touch the circle (outside it)'], ['corners', 'Corners touch the circle (inside it)']] as const} /></Field>
      <Field label="Turned"><AngleInput value={r.rotationDeg} onCommit={(x) => onChange({ rotationDeg: x })} /></Field>
    </>);
    case 'offset': return (<>
      <Field label="Offset from"><RefSelect id={`${idp}-source`} value={r.sourceId} types={['circle', 'rect', 'polygon', 'ngon', 'offset']} slot={{ label: 'Offset from', role: 'primary', auto: !editing, passive: editing, note: 'The original line' }} onChange={(x) => onChange({ sourceId: x })} /></Field>
      <Field label="Distance"><LengthInput id={`${idp}-distance`} value={r.distance} onCommit={(x) => onChange({ distance: x })} /></Field>
      <p className="hint">A positive distance goes outward (bigger circle, outside of an outline). It follows the original if that changes.</p>
    </>);
    case 'radial': return (<>
      <Field label="Inner circle"><RefSelect id={`${idp}-source`} value={r.sourceId} types={['circle', 'offset', 'ngon']} slot={{ label: 'Inner circle', role: 'primary', auto: !editing, passive: editing, note: 'Radial lines start on this line' }} onChange={(x) => onChange({ sourceId: x })} /></Field>
      <Field label="Outer circle"><RefSelect id={`${idp}-outer`} value={r.outerId ?? ''} types={['circle', 'offset', 'ngon']} none="— none —" slot={{ label: 'Outer circle', role: 'secondary', auto: !editing && !!r.sourceId, passive: editing, note: 'Radial lines end on this line' }} onChange={(x) => onChange({ outerId: x || undefined })} /></Field>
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

// what a form that works from existing layout geometry needs, and what to offer when there is none
const NEED_LINE: RefNeed = { types: ['line'], field: 'Line', control: 'move-line', why: 'Moving along a layout line needs a straight line to follow.', make: ['line'], tool: 'move' };
const NEED_CUTREF: RefNeed = { types: ['line', 'plane', 'elevation', 'radial', 'rect', 'polygon', 'ngon', 'offset'], field: 'Cut along', control: 'cutref-ref', why: 'Cut to line needs a straight layout line for the saw to follow.', others: 'A circle cannot be used here; use Trim to boundary for a round cut.', make: ['line'], tool: 'cut-ref' };
const NEED_BOUND: RefNeed = { types: ['circle', 'offset', 'rect', 'polygon', 'ngon'], field: 'Boundary', control: 'bound-ref', why: 'Trim to boundary needs a circle or a closed outline to trim to.', others: 'An open line has no inside or outside; use Cut to line for that.', make: ['circle', 'rect'], tool: 'cut-boundary' };
const NEED_OFFSET: RefNeed = { types: ['circle', 'rect', 'polygon', 'ngon', 'offset'], field: 'Offset from', control: 'ref-source', why: 'The offset tool needs an existing circle or closed outline to measure from.', others: 'An open line or arc cannot be offset, because it has no inside or outside.', make: ['circle', 'rect'], tool: 'ref-offset' };
const NEED_RADIAL: RefNeed = { types: ['circle', 'offset', 'ngon'], field: 'Inner circle', control: 'ref-source', why: 'Radial lines run out from the centre of a circle, so there has to be a circle for them to start on.', make: ['circle'], tool: 'ref-radial' };
/** Why this layout line or shape cannot be added yet. The last word is the resolver's own, the one the command asks. */
function draftNeed(p: Project, draft: RefDraft, tool: ToolId): Guidance | null {
  const src = (draft.sourceId as string | undefined) ?? '';
  if (draft.type === 'offset' || draft.type === 'radial') { const g = refNeeded(p, src, draft.type === 'offset' ? NEED_OFFSET : NEED_RADIAL); if (g) return g; }
  if (draft.type === 'polygon' && (draft.points as Vec3[]).length < 3) { const n = (draft.points as Vec3[]).length; return { id: 'ref-polygon:corners', severity: 'block', title: 'A polygon needs at least three corners.', text: n ? `It has ${n} so far.` : 'Click them in order around the outline.', fixes: [{ do: 'press', id: 'ref-poly-click', label: n ? 'Click more corners' : 'Click the corners now' }] }; }
  const msg = draftProblem(p, draft);
  return msg ? { id: `${tool}:invalid`, severity: 'block', title: 'This cannot be drawn with these settings.', text: `${msg.replace(/\.?$/, '.')}`, fixes: [] } : null;
}

function ReferenceForm({ tool }: { tool: ToolId }) {
  const dispatch = useApp((s) => s.dispatch);
  const [draft, setDraft] = useState<RefDraft>(REF_DEFAULT[tool]!);
  const [name, setName] = useState('');
  // what was last added, and as which layout line: the preview stays hidden only while that line is still in the drawing
  const [added, setAdded] = useState<{ sig: string; id: string } | null>(null);
  const add = () => {
    const r = dispatch({ type: 'addReference', ref: { ...(draft as unknown as ReferenceInput), ...(name ? { name } : {}) } }, 'Add layout geometry');
    if (r.report.ok && r.report.createdRefs[0]) { setAdded({ sig: JSON.stringify(draft), id: r.report.createdRefs[0] }); useApp.getState().selectRef(r.report.createdRefs[0]); if (draft.type === 'polygon') setDraft(REF_DEFAULT[tool]!); setName(''); }
  };
  const project = useApp((s) => s.project);
  const fmt = useFmt();
  // the thing "Add to layout" will draw, shown before it is added
  useAnnots(() => {
    const d = draft as unknown as Reference;
    if (added && JSON.stringify(draft) === added.sig && project.references[added.id]) return []; // just added: the real one is in the drawing now
    const what = tool === 'ref-centerline' ? 'centerline' : REF_TYPE_LABEL[d.type].toLowerCase();
    const note = d.type === 'circle' ? `${fmt(d.radius * 2)} across`
      : d.type === 'offset' ? `${fmt(Math.abs(d.distance))} ${d.distance >= 0 ? 'outside' : 'inside'} ${project.references[d.sourceId]?.name ?? ''}`.trim()
      : d.type === 'radial' ? `${d.count} lines${d.outerId ? ', inner circle to outer circle' : ' from the inner circle'}`
      : d.type === 'ngon' ? `${d.sides} straight sides` : d.type === 'line' ? fmt(v.dist(d.a, d.b)) : 'Not added yet';
    return [{ key: 'new', geo: { draft }, tag: 'Preview', label: `New ${what}`, note, role: 'fresh', priority: 9, field: 'ref-add' }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(draft), project.references, tool, fmt, added]);
  return (
    <>
      <RefFields value={draft} onChange={(patch) => setDraft((d0) => ({ ...d0, ...patch }))} />
      <Field label="Name"><TextInput id="ref-name" value={name} placeholder="(optional)" onCommit={setName} /></Field>
      <div className="row"><Go id="ref-add" primary also={draftNeed(project, draft, tool)} onClick={add}>Add to layout</Go></div>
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
  const [from, setFrom] = useState<Vec3 | null>(null);
  const picking = useApp((s) => !!s.pick);
  const fmt = useFmt();
  useEffect(() => { if (!picking) setFrom(null); }, [picking]);
  useAnnots(() => {
    if (!sel.length) return [];
    const out = subject(sel, sel.some((c) => c.locked) ? 'Locked' : 'Moving');
    const c0 = centreOf(sel);
    let d: Vec3 | null = null;
    if (mode === 'world') d = delta;
    else if (mode === 'local') d = v.sub(toWorld(sel[0]!.placement, delta), toWorld(sel[0]!.placement, [0, 0, 0]));
    else { const res = lineId && p.references[lineId] ? resolveRef(p, lineId) : null; if (res && res.kind === 'segments' && res.segments[0]) d = v.scale(v.norm(v.sub(res.segments[0][1], res.segments[0][0])), dist); }
    if (d && v.len(d) > 1e-6 && !from) {
      out.push({ key: 'move-arrow', geo: { segment: [c0, v.add(c0, d)], arrow: true }, label: `Move ${fmt(v.len(d))}`, note: 'The arrow points where it goes', role: 'measure', priority: 7, field: ['move-x', 'move-y', 'move-z', 'move-apply'] });
      out.push({ key: 'move-to', geo: { point: v.add(c0, d) }, label: 'Destination', note: 'Its middle ends up here', role: 'fresh', priority: 6, field: 'move-apply' });
    }
    if (from) out.push({ key: 'move-from', geo: { point: from }, tag: 'Move from', label: 'Start point', note: 'Now click where this point should go', role: 'primary', n: 1, priority: 9 });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, delta.join(','), mode, lineId, dist, from, p.references, fmt]);
  const ids = sel.map((c) => c.id);
  const alongLine = () => {
    const res = lineId ? resolveRef(p, lineId) : null;
    if (!res || res.kind !== 'segments' || !res.segments[0]) return; // the button says so before it gets here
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
            <Go id="move-apply" op="move" primary also={rules.zeroMove(delta, 'move-x')} onClick={() => dispatch({ type: 'move', ids, delta, space: mode }, 'Move')}>Move</Go>
            <PickBtn id="move-pick" op="move" prompt="Click the point to move FROM" onPick={(a) => { setFrom(a.point); pickPoint('Click the point to move TO', (b) => dispatch({ type: 'move', ids, delta: v.sub(b.point, a.point) }, 'Move')); }}>From point → to point…</PickBtn>
          </div>
        </>
      ) : (
        <>
          <Field label="Line"><RefSelect id="move-line" value={lineId} onChange={setLineId} types={['line']} slot={{ label: 'Line', role: 'primary', auto: true, note: 'Pieces slide along this line' }} /></Field>
          <Field label="Distance"><LengthInput id="move-dist" value={dist} onCommit={setDist} /></Field>
          <div className="row"><Go id="move-line-apply" op="move" primary also={refNeeded(p, lineId, NEED_LINE)} onClick={alongLine}>Move</Go></div>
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
  useAnnots(() => {
    if (!sel.length) return [];
    const out = subject(sel, 'Turning');
    const one = pivot === 'each' || sel.length === 1;
    const c0 = one ? worldCenter(sel[0]!) : centreOf(sel);
    const i = 'xyz'.indexOf(axis);
    const unit: Vec3 = [0, 0, 0]; unit[i] = 1;
    const dir = space === 'world' ? unit : v.norm(v.sub(toWorld(sel[0]!.placement, unit), toWorld(sel[0]!.placement, [0, 0, 0])));
    const L = Math.max(18, ...sel.map((c) => c.stock.length)) * 0.6;
    if (pivot === 'selection' || sel.length === 1) {
      out.push({ key: 'pivot', geo: { point: c0 }, label: 'Pivot', note: sel.length > 1 ? 'Middle of the selection — it all swings about here' : 'The piece turns about its middle', role: 'guide', priority: 7, field: ['rot-pivot', 'rot-apply'] });
      out.push({ key: 'axis', geo: { segment: [v.sub(c0, v.scale(dir, L)), v.add(c0, v.scale(dir, L))] }, label: 'Turn axis', note: 'Like a hinge pin: the piece swings around this line', role: 'guide', priority: 6, field: ['rot-axis', 'rot-angle'] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, axis, space, pivot]);
  const go = (a: number) => dispatch({ type: 'rotate', ids: sel.map((c) => c.id), axis, angleDeg: a, space, pivot }, 'Rotate');
  return (
    <>
      <Field label="Turn about"><Select id="rot-axis" value={axis} onChange={setAxis} options={space === 'world'
        ? [['z', 'Upright axis (swing on the ground)'], ['y', 'Front-back axis (tip sideways)'], ['x', 'Left-right axis (tip forward/back)']] as const
        : [['x', 'Its own length (roll)'], ['y', 'Its own width'], ['z', 'Its own thickness']] as const} /></Field>
      <Field label="Measured"><Select id="rot-space" value={space} onChange={setSpace} options={[['world', 'Square to the site'], ['local', 'About the piece itself']] as const} /></Field>
      <Field label="Pivot"><Select id="rot-pivot" value={pivot} onChange={setPivot} options={[['selection', 'Middle of the selection'], ['each', 'Each piece about its own middle']] as const} /></Field>
      <Field label="Angle"><AngleInput id="rot-angle" value={angle} onCommit={setAngle} /></Field>
      <div className="row">
        <Go id="rot-apply" op="rotate" primary onClick={() => go(angle)}>Rotate</Go>
        <Go id="rot-other" op="rotate" onClick={() => go(-angle)}>Other way</Go>
      </div>
      <p className="hint">Positive angles turn counter-clockwise when seen from above (or from the positive end of the axis).</p>
    </>
  );
}
function DuplicateForm() {
  const sel = useSelected();
  const dispatch = useApp((s) => s.dispatch);
  const [offset, setOffset] = useState<Vec3>([0, 16, 0]);
  const fmt = useFmt();
  useAnnots(() => {
    if (!sel.length) return [];
    const c0 = centreOf(sel);
    return [...subject(sel, 'Original'),
      ...(v.len(offset) > 1e-6 ? [{ key: 'dup-arrow', geo: { segment: [c0, v.add(c0, offset)] as [Vec3, Vec3], arrow: true }, label: `Offset ${fmt(v.len(offset))}`, role: 'measure' as const, priority: 6, field: ['dup-x', 'dup-y', 'dup-z'] },
        { key: 'dup-to', geo: { point: v.add(c0, offset) }, label: 'Copy goes here', note: 'Middle of the new copy', role: 'fresh' as const, priority: 7, field: 'dup-apply' }] : [])];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, offset.join(','), fmt]);
  return (
    <>
      <Field label="Offset" wide><label>Copy placed this far away — right, back, up</label><VecInput idPrefix="dup" value={offset} onCommit={setOffset} /></Field>
      <div className="row"><Go id="dup-apply" op="duplicate" primary onClick={() => { const r = dispatch({ type: 'duplicate', ids: sel.map((c) => c.id), offset }, 'Duplicate'); if (r.report.ok) useApp.getState().select(r.report.created.filter((id) => r.project.components[id])); }}>Make a copy</Go></div>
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
  useAnnots(() => {
    if (sel.length < 2) return [];
    const anchor = sel[sel.length - 1]!, movers = sel.slice(0, -1);
    const box = worldAabb(anchor);
    const out: Annot[] = [{ key: 'anchor', geo: { piece: anchor.id }, tag: 'Stays put', label: anchor.name, note: 'Selected last — the others line up to it', role: 'primary', priority: 8 },
      ...(movers.length <= 3 ? movers.map((c, i) => ({ key: `mover-${c.id}`, geo: { piece: c.id }, tag: 'Moves', label: c.name, role: 'subject' as const, priority: 6, bias: i * 0.3 })) : subject(movers, 'Move'))];
    // the plane or face everything lines up on
    const at = mode === 'min' || mode === 'before' ? box.min[axis] : mode === 'max' || mode === 'after' ? box.max[axis] : (box.min[axis] + box.max[axis]) / 2;
    const o = [0, 1, 2].filter((i) => i !== axis) as [number, number];
    const corner = (a: number, b: number): Vec3 => { const q: Vec3 = [0, 0, 0]; q[axis] = at; q[o[0]] = a; q[o[1]] = b; return q; };
    const pad = 3;
    out.push({ key: 'plane', geo: { path: [corner(box.min[o[0]] - pad, box.min[o[1]] - pad), corner(box.max[o[0]] + pad, box.min[o[1]] - pad), corner(box.max[o[0]] + pad, box.max[o[1]] + pad), corner(box.min[o[0]] - pad, box.max[o[1]] + pad)], closed: true },
      label: mode === 'center' ? 'Centerline' : mode === 'min' || mode === 'max' ? 'Alignment face' : 'Butts against this face', note: mode === 'center' ? 'Middles line up here' : 'The other pieces come to this face', role: 'guide', priority: 7, field: ['align-axis', 'align-mode', 'align-apply'] });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, axis, mode]);
  const anchor = sel.length > 1 ? sel[sel.length - 1] : undefined;
  const ids = sel.slice(0, -1).map((c) => c.id);
  const lo = ['left', 'front', 'bottom'][axis], hi = ['right', 'back', 'top'][axis];
  return (
    <>
      {anchor && <p className="hint"><b>{anchor.name}</b> (selected last) stays put. The other {ids.length} move{ids.length === 1 ? 's' : ''} to it.</p>}
      <Field label="Direction"><AxisSelect id="align-axis" value={axis} onChange={setAxis} /></Field>
      <Field label="How"><Select id="align-mode" value={mode} onChange={setMode} options={[['min', `Flush on the ${lo} faces`], ['center', 'Centres in line'], ['max', `Flush on the ${hi} faces`], ['after', `Butt against its ${hi} face`], ['before', `Butt against its ${lo} face`]] as const} /></Field>
      {(mode === 'after' || mode === 'before') && <Field label="Gap between"><LengthInput id="align-gap" value={gap} onCommit={setGap} /></Field>}
      <div className="row"><Go id="align-apply" op="align" primary onClick={() => anchor && dispatch({ type: 'align', ids, anchorId: anchor.id, axis, mode, clearance: gap }, 'Align')}>Align</Go></div>
      <h3>Spacing</h3>
      <Field label="On centre"><LengthInput id="space-oc" value={spacing} min={1e-6} onCommit={setSpacing} /></Field>
      <div className="row">
        <Go id="space-apply" op="space-oc" onClick={() => dispatch({ type: 'spaceOnCenter', ids: sel.map((c) => c.id), axis, spacing }, 'Space on centre')}>Space on centre</Go>
        <Go id="space-distribute" op="distribute" onClick={() => dispatch({ type: 'distribute', ids: sel.map((c) => c.id), axis }, 'Distribute')}>Spread evenly</Go>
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
  useAnnots(() => {
    if (sel.length !== 1) return [];
    return [...subject(sel, 'Piece to fit'),
      ...(a ? [{ key: 'bw-a', geo: { point: a.point }, tag: 'First point', label: a.label, note: 'The start end of the piece goes here', role: 'primary' as const, n: 1, accepted: true, priority: 9, field: 'between-a' }] : []),
      ...(b ? [{ key: 'bw-b', geo: { point: b.point }, tag: 'Second point', label: b.label, note: 'The far end of the piece goes here', role: 'secondary' as const, n: 2, accepted: true, priority: 9, field: 'between-b' }] : []),
      ...(a && b ? [{ key: 'bw-span', geo: { segment: [a.point, b.point] as [Vec3, Vec3] }, label: `Span ${fmt(v.dist(a.point, b.point))}`, note: 'The piece is cut to this length', role: 'measure' as const, priority: 7, field: 'between-apply' }] : [])];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, a, b, fmt]);
  const end = (s: SnapInfo): Vec3 | PointRef => s.refPoint ?? s.point;
  return (
    <>
      <div className="row"><PickBtn id="between-a" prompt="Click the first point" onPick={setA}>First point…</PickBtn><span>{a ? a.label : 'not picked'}</span></div>
      <div className="row"><PickBtn id="between-b" prompt="Click the second point" onPick={setB}>Second point…</PickBtn><span>{b ? b.label : 'not picked'}</span></div>
      {a && b && <p className="hint">Span {fmt(v.dist(a.point, b.point))}{a.refPoint && b.refPoint ? ' — both ends are layout points, so the piece will follow them if the layout changes.' : ''}</p>}
      <Field label="Sits"><Select id="between-justify" value={justify} onChange={setJustify} options={[['center', 'Centred on the line'], ['left', 'To the left of the line'], ['right', 'To the right of the line']] as const} /></Field>
      <Field label="Raised by"><LengthInput id="between-lift" value={lift} onCommit={setLift} /></Field>
      <div className="row"><Go id="between-apply" op="between" primary also={rules.bothPoints(a, b)} onClick={() => a && b && dispatch({ type: 'placeBetween', id: sel[0]!.id, a: end(a), b: end(b), justify, lift }, 'Fit between points')}>Fit between</Go></div>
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
  const p = useApp((s) => s.project);
  const fmt = useFmt();
  useAnnots(() => {
    if (!sel.length) return [];
    const out = subject(sel, 'Original');
    const c0 = centreOf(sel);
    if (!radial) {
      if (v.len(step) > 1e-6) {
        out.push({ key: 'arr-step', geo: { segment: [c0, v.add(c0, step)], arrow: true }, label: `Spacing ${fmt(v.len(step))}`, note: 'Centre to centre, in this direction', role: 'measure', priority: 7, field: ['array-step-x', 'array-step-y', 'array-step-z'] });
        out.push({ key: 'arr-first', geo: { point: v.add(c0, step) }, label: 'First copy', note: `${count - 1} cop${count === 2 ? 'y' : 'ies'} in a row from here`, role: 'fresh', priority: 6, field: ['array-count', 'array-apply'] });
        if (count > 2) out.push({ key: 'arr-last', geo: { point: v.add(c0, v.scale(step, count - 1)) }, label: 'Last copy', role: 'fresh', priority: 4, field: ['array-count', 'array-apply'] });
      }
      return out;
    }
    let cen: Vec3 | null = center;
    if (centerRef) { const res = p.references[centerRef] ? resolveRef(p, centerRef) : null; cen = res && (res.kind === 'circle' || res.kind === 'polygon') ? res.center : res && res.kind === 'point' ? res.at : null; }
    if (cen) {
      const c1: Vec3 = [cen[0], cen[1], c0[2]];
      out.push({ key: 'arr-centre', geo: { point: c1 }, label: 'Centre of the pattern', note: 'Copies are swung around this point', role: 'guide', priority: 8, field: ['array-center-ref', 'array-center-x', 'array-center-y', 'array-center-z'] });
      const full = Math.abs(sweep) >= 360 - 1e-9, n = Math.max(2, count);
      const ang = ((full ? sweep / n : sweep / (n - 1)) * Math.PI) / 180;
      const rx = c0[0] - c1[0], ry = c0[1] - c1[1];
      const first: Vec3 = [c1[0] + rx * Math.cos(ang) - ry * Math.sin(ang), c1[1] + rx * Math.sin(ang) + ry * Math.cos(ang), c0[2]];
      out.push({ key: 'arr-arm', geo: { segment: [c1, c0] }, label: 'Start of the sweep', note: 'From the centre to the original', role: 'guide', quiet: true, priority: 3, field: 'array-sweep' });
      if (!countRef) out.push({ key: 'arr-first', geo: { point: first }, label: 'First copy', note: `${n} in all, ${((ang * 180) / Math.PI).toFixed(1)}° apart`, role: 'fresh', priority: 6, field: ['array-count', 'array-sweep', 'array-apply'] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, radial, count, step.join(','), center.join(','), centerRef, countRef, sweep, p.references, fmt]);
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
          <Field label="Around"><RefSelect id="array-center-ref" value={centerRef} onChange={setCenterRef} types={['circle', 'offset', 'ngon', 'point']} none="— a point I pick —" slot={{ label: 'Around', role: 'primary', note: 'The pattern swings around its centre' }} /></Field>
          {!centerRef && <Field label="Centre" wide><div className="row" style={{ justifyContent: 'space-between' }}><label>Centre point</label><PickBtn id="array-center-pick" prompt="Click the centre to repeat around" onPick={(s) => setCenter(s.point)} /></div><VecInput idPrefix="array-center" value={center} onCommit={setCenter} /></Field>}
          <Field label="Through"><AngleInput id="array-sweep" value={sweep} onCommit={setSweep} /></Field>
          <Field label="Count from"><RefSelect id="array-count-ref" value={countRef} onChange={setCountRef} types={['radial', 'ngon']} none="— the number above —" slot={{ label: 'Count from', role: 'guide', note: 'One copy for each of these' }} /></Field>
        </>
      ) : (
        <Field label="Spacing" wide><label>Spacing, centre to centre — right, back, up</label><VecInput idPrefix="array-step" value={step} onCommit={setStep} /></Field>
      )}
      <div className="row"><Go id="array-apply" op={radial ? 'radial-array' : 'linear-array'} primary also={radial ? null : rules.zeroStep(step, 'array-step-y')} onClick={create}>Create pattern</Go></div>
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
  const { c, waiting } = useBoard(sel);
  const [end, setEnd] = useState<'start' | 'end'>('end');
  const [at, setAt] = useState<number | null>(null);
  const [miter, setMiter] = useState(0);
  const [bevel, setBevel] = useState(0);
  const [measuredAt, setMeasuredAt] = useState<'long' | 'short' | 'center'>('long');
  const atVal = at ?? (c ? (end === 'end' ? c.stock.length - 12 : 12) : 0);
  const op: MachiningOpInput | null = c ? { type: 'crosscut', end, at: atVal, miter, bevel, measuredAt: miter || bevel ? measuredAt : 'center' } : null;
  useCutPreview(waiting ? undefined : c, op);
  useAnnots(() => {
    if (!c || !op || waiting) return [];
    let k: ReturnType<typeof crosscutPlane> | null = null;
    try { k = crosscutPlane(c.stock, { ...op, id: 'p', enabled: true } as Extract<MachiningOp, { type: 'crosscut' }>); } catch { k = null; }
    const out: Annot[] = [...subject([c], sel.length > 1 ? `Board being cut (first of ${sel.length})` : 'Board being cut'), ...endAnnots(c, ['cut-end', 'cut-at'], true)];
    if (!k) return out;
    const L = c.stock.length, keptMid = end === 'end' ? k.centerX / 2 : (k.centerX + L) / 2, wasteMid = end === 'end' ? (k.centerX + L) / 2 : k.centerX / 2;
    out.push({ key: 'cut-line', geo: { path: cutPath(c, k.edgeX), closed: true }, label: 'Cut line', note: `${fmt(atVal)} from the start end`, role: 'requested', priority: 9, field: ['cut-at', 'cut-miter', 'cut-bevel', 'cut-apply'] });
    out.push({ key: 'cut-keep', geo: { point: midOf(c, keptMid) }, label: 'Kept', note: `${fmt(end === 'end' ? k.longX : L - k.longX)} stays`, role: 'keep', priority: 7, field: 'cut-end' });
    if (wasteMid > 0 && wasteMid < L) out.push({ key: 'cut-waste', geo: { point: midOf(c, wasteMid) }, label: 'Waste', note: 'Cut off (shown red)', role: 'waste', priority: 7, field: 'cut-end' });
    if (miter !== 0 || bevel !== 0) {
      const yz: [number, number][] = [[0, 0], [c.stock.width, 0], [0, c.stock.thickness], [c.stock.width, c.stock.thickness]];
      const at = (x: number): Vec3 => { const i = k!.edgeX.findIndex((e) => Math.abs(e - x) < 1e-9); const q = yz[Math.max(0, i)]!; return toWorld(c.placement, [x, q[0], q[1]]); };
      out.push({ key: 'cut-long', geo: { point: at(k.longX) }, label: 'Long point', note: `${fmt(k.longX)} from the start end`, role: 'measure', priority: 8, field: 'cut-measured' });
      out.push({ key: 'cut-short', geo: { point: at(k.shortX) }, label: 'Short point', note: `${fmt(k.shortX)} from the start end`, role: 'measure', priority: 8, field: 'cut-measured' });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, waiting, sel.length, JSON.stringify(op), fmt]);
  if (!c || !op) return null; // the note above the form asks for a board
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
      <div className="row"><Go id="cut-apply" op="cut-cross" primary also={crosscutProblem(c, { end, at: atVal, miter, bevel, measuredAt: angled ? measuredAt : 'center' }, fmt)} onClick={() => applyOp(sel, op, 'Cut')}>Make the cut{sel.length > 1 ? ` on ${sel.length} boards` : ''}</Go></div>
      <PreviewNote />
      <p className="hint">Angles are saw settings: 0° is square, 45° is a standard miter. A positive miter leaves the long point on the front edge, a negative one on the back edge; a positive bevel leaves the long point on the bottom face. All distances are from the start end of the board.</p>
    </>
  );
}
function RipForm() {
  const sel = useSelected();
  const { c, waiting } = useBoard(sel);
  const [axis, setAxis] = useState<'width' | 'thickness'>('width');
  const [keep, setKeep] = useState<number | null>(null);
  const [from, setFrom] = useState<'near' | 'far'>('near');
  const [bevel, setBevel] = useState(0);
  const fmt = useFmt();
  const full = c ? (axis === 'width' ? c.stock.width : c.stock.thickness) : 0;
  const op: MachiningOpInput | null = c ? { type: 'rip', axis, keep: keep ?? full / 2, from, bevel } : null;
  useCutPreview(waiting ? undefined : c, op);
  useAnnots(() => {
    if (!c || !op || waiting || op.type !== 'rip') return [];
    const L = c.stock.length, w = c.stock.width, t = c.stock.thickness, k = op.keep;
    const line: [Vec3, Vec3] = axis === 'width' ? [[0, from === 'near' ? k : w - k, t], [L, from === 'near' ? k : w - k, t]] : [[0, 0, from === 'near' ? k : t - k], [L, 0, from === 'near' ? k : t - k]];
    const lo = axis === 'width' ? (from === 'near' ? 'Front edge' : 'Back edge') : (from === 'near' ? 'Bottom face' : 'Top face');
    const keepAt: Vec3 = axis === 'width' ? [L / 2, from === 'near' ? k / 2 : w - k / 2, t] : [L / 2, 0, from === 'near' ? k / 2 : t - k / 2];
    return [...subject([c], 'Board being ripped'),
      { key: 'rip-line', geo: { segment: [toWorld(c.placement, line[0]), toWorld(c.placement, line[1])] }, label: 'Rip line', note: `${fmt(k)} in from the ${lo.toLowerCase()}`, role: 'requested', priority: 9, field: ['rip-keep', 'rip-axis', 'rip-apply'] },
      { key: 'rip-keep', geo: { point: toWorld(c.placement, keepAt) }, label: 'Kept', note: `${lo} side`, role: 'keep', priority: 7, field: 'rip-from' }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, waiting, JSON.stringify(op), fmt]);
  if (!c || !op) return null; // the note above the form asks for a board
  return (
    <>
      <Field label="Rip"><Select id="rip-axis" value={axis} onChange={(x) => { setAxis(x); setKeep(null); }} options={[['width', 'To width (narrower board)'], ['thickness', 'To thickness (re-saw thinner)']] as const} /></Field>
      <Field label="Keep"><LengthInput id="rip-keep" value={op.type === 'rip' ? op.keep : 0} min={1e-6} onCommit={setKeep} /></Field>
      <Field label="Keep the"><Select id="rip-from" value={from} onChange={setFrom} options={axis === 'width' ? [['near', 'Front edge side'], ['far', 'Back edge side']] as const : [['near', 'Bottom face side'], ['far', 'Top face side']] as const} /></Field>
      <Field label="Blade tilt"><AngleInput id="rip-bevel" value={bevel} limit={60} onCommit={setBevel} /></Field>
      <div className="row"><Go id="rip-apply" op="cut-rip" primary also={ripProblem(c, axis, op.type === 'rip' ? op.keep : 0, fmt)} onClick={() => applyOp(sel, op, 'Rip')}>Rip</Go></div>
      <PreviewNote />
    </>
  );
}
function NotchForm() {
  const sel = useSelected();
  const { c, waiting } = useBoard(sel);
  const [face, setFace] = useState<Face>('bottom');
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(5.5);
  const [depth, setDepth] = useState(1.5);
  const [partial, setPartial] = useState(false);
  const [offset, setOffset] = useState(0);
  const [size, setSize] = useState(1.5);
  const op: MachiningOpInput | null = c ? { type: 'notch', face, at, length, depth, ...(partial ? { across: { offset, size } } : {}) } : null;
  useCutPreview(waiting ? undefined : c, op);
  useAnnots(() => (c && !waiting ? [...subject([c], 'Board being notched'), ...endAnnots(c, ['notch-at']),
    { key: 'notch-at', geo: { point: toWorld(c.placement, [at + length / 2, face === 'front' ? 0 : face === 'back' ? c.stock.width : c.stock.width / 2, face === 'bottom' ? 0 : face === 'top' ? c.stock.thickness : c.stock.thickness / 2]) }, label: 'Notch', note: `Cut into the ${FACES.find((f) => f[0] === face)![1].toLowerCase()} (shown red)`, role: 'waste', priority: 8, field: ['notch-face', 'notch-length', 'notch-depth', 'notch-apply'] }] : []),
    [c, waiting, at, length, face]);
  if (!c || !op) return null; // the note above the form asks for a board
  return (
    <>
      <Field label="Cut into"><Select id="notch-face" value={face} onChange={setFace} options={FACES} /></Field>
      <Field label="Starts at"><LengthInput id="notch-at" value={at} onCommit={setAt} title="From the start end of the board" /></Field>
      <Field label="Notch length"><LengthInput id="notch-length" value={length} min={1e-6} onCommit={setLength} /></Field>
      <Field label="Notch depth"><LengthInput id="notch-depth" value={depth} min={1e-6} onCommit={setDepth} /></Field>
      <div className="row"><Toggle on={partial} onChange={setPartial}>Only part-way across</Toggle></div>
      {partial && <><Field label="In from side"><LengthInput id="notch-offset" value={offset} onCommit={setOffset} /></Field><Field label="Notch width"><LengthInput id="notch-width" value={size} min={1e-6} onCommit={setSize} /></Field></>}
      <div className="row"><Go id="notch-apply" op="cut-notch" primary onClick={() => applyOp(sel, op, 'Notch')}>Cut the notch</Go></div>
      <PreviewNote />
    </>
  );
}
function HoleForm() {
  const sel = useSelected();
  const { c, waiting } = useBoard(sel);
  const [face, setFace] = useState<Face>('top');
  const [at, setAt] = useState(6);
  const [offset, setOffset] = useState<number | null>(null);
  const [dia, setDia] = useState(0.5);
  const [depth, setDepth] = useState<number | null>(null);
  const across = c ? (face === 'top' || face === 'bottom' ? c.stock.width : c.stock.thickness) : 0;
  const op: MachiningOpInput | null = c ? { type: 'hole', face, at, offset: offset ?? across / 2, diameter: dia, ...(depth !== null ? { depth } : {}) } : null;
  useCutPreview(waiting ? undefined : c, op);
  useAnnots(() => {
    if (!c || waiting) return [];
    const o = offset ?? across / 2;
    const at3: Vec3 = face === 'top' ? [at, o, c.stock.thickness] : face === 'bottom' ? [at, o, 0] : face === 'front' ? [at, 0, o] : [at, c.stock.width, o];
    return [...subject([c], 'Board being drilled'), ...endAnnots(c, ['hole-at']),
      { key: 'hole', geo: { point: toWorld(c.placement, at3) }, label: 'Hole centre', note: `Drilled into the ${FACES.find((f) => f[0] === face)![1].toLowerCase()}`, role: 'requested', priority: 8, field: ['hole-at', 'hole-dia', 'hole-apply'] }];
  }, [c, waiting, at, offset, across, face]);
  if (!c || !op) return null; // the note above the form asks for a board
  return (
    <>
      <Field label="Drill into"><Select id="hole-face" value={face} onChange={(x) => { setFace(x); setOffset(null); }} options={FACES} /></Field>
      <Field label="From start end"><LengthInput id="hole-at" value={at} onCommit={setAt} /></Field>
      <Field label="In from side"><LengthInput id="hole-offset" value={offset ?? across / 2} onCommit={setOffset} /></Field>
      <Field label="Diameter"><LengthInput id="hole-dia" value={dia} min={1e-6} onCommit={setDia} /></Field>
      <Field label="Depth"><OptLengthInput id="hole-depth" value={depth} placeholder="all the way through" onCommit={setDepth} /></Field>
      <div className="row"><Go id="hole-apply" op="cut-hole" primary onClick={() => applyOp(sel, op, 'Drill')}>Drill</Go></div>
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
  useAnnots(() => {
    const out = subject(sel, sel.length === 1 ? 'Board being cut' : 'Boards being cut');
    if (res && nSeg > 1 && (res.kind === 'segments' || res.kind === 'polygon')) {
      // the other lines of the same layout stay visible but quiet, so "Which line" can be counted off
      out.push({ key: 'cutref-all', geo: { ref: refId }, label: `${p.references[refId]?.name ?? ''} — ${nSeg} lines`, note: 'Numbered in the order they were drawn', role: 'candidate', quiet: true, priority: 2, field: 'cutref-index' });
      const seg = res.kind === 'segments' ? res.segments[index] : ([res.points[index], res.points[(index + 1) % res.points.length]] as [Vec3, Vec3] | undefined[]);
      if (seg && seg[0] && seg[1]) {
        out.push({ key: 'cutref-a', geo: { point: seg[0] }, label: 'First end of the line', note: '"Left" and "right" are as seen walking from here…', role: 'guide', n: 1, when: 'active', priority: 8, field: 'cutref-keep' });
        out.push({ key: 'cutref-b', geo: { point: seg[1] }, label: 'Second end', note: '…toward here', role: 'guide', n: 2, when: 'active', priority: 8, field: 'cutref-keep' });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, refId, index, nSeg, p.references]);
  return (
    <>
      <Field label="Cut along"><RefSelect id="cutref-ref" value={refId} onChange={(x) => { setRefId(x); setIndex(0); }} types={['line', 'plane', 'elevation', 'radial', 'rect', 'polygon', 'ngon', 'offset']} slot={{ label: 'Cut along', role: 'primary', auto: true, ...(nSeg > 1 ? { index, note: `Cutting line: number ${index + 1} of ${nSeg}` } : { note: 'Cutting line — the saw follows this' }) }} /></Field>
      {nSeg > 1 && <Field label="Which line"><CountInput id="cutref-index" value={index + 1} min={1} max={nSeg} onCommit={(x) => setIndex(x - 1)} /></Field>}
      <Field label="Keep"><Select id="cutref-keep" value={keep} onChange={setKeep} options={[['auto', 'The bigger part of each board'], ['1', 'The left side of the line'], ['-1', 'The right side of the line']] as const} /></Field>
      <div className="row"><Go id="cutref-apply" op="cut-ref" primary also={refNeeded(p, refId, NEED_CUTREF)} onClick={() => dispatch({ type: 'cutToReference', ids: sel.map((c) => c.id), refId, index, keep: keep === 'auto' ? 'auto' : (Number(keep) as 1 | -1) }, 'Cut to layout line')}>Cut {sel.length || ''} board{sel.length === 1 ? '' : 's'} to the line</Go></div>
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
  const p = useApp((s) => s.project);
  useAnnots(() => {
    const out = subject(sel, sel.length === 1 ? 'Board to trim' : 'Boards to trim');
    const res = refId && p.references[refId] ? resolveRef(p, refId) : null;
    if (res && (res.kind === 'circle' || res.kind === 'polygon')) {
      // one mark inside the boundary and one outside it, saying which is kept
      const c = res.center, R = res.kind === 'circle' ? res.radius : v.dist(res.points[0] ?? c, c);
      const z = sel[0] ? worldAabb(sel[0]).max[2] : c[2];
      const inside: Vec3 = [c[0] + R * 0.45, c[1] - R * 0.45, z], outside: Vec3 = [c[0] + (R + 14) * Math.SQRT1_2, c[1] - (R + 14) * Math.SQRT1_2, z];
      out.push({ key: 'b-in', geo: { point: inside }, label: keep === 'inside' ? 'Kept' : 'Removed', note: 'Inside the boundary', role: keep === 'inside' ? 'keep' : 'waste', priority: 8, field: 'bound-keep' });
      out.push({ key: 'b-out', geo: { point: outside }, label: keep === 'outside' ? 'Kept' : 'Removed', note: 'Outside the boundary', role: keep === 'outside' ? 'keep' : 'waste', priority: 8, field: 'bound-keep' });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, refId, keep, p.references]);
  return (
    <>
      <Field label="Boundary"><RefSelect id="bound-ref" value={refId} onChange={setRefId} types={['circle', 'offset', 'rect', 'polygon', 'ngon']} slot={{ label: 'Boundary', role: 'primary', auto: true, note: 'Cutting boundary — boards are cut where they cross it' }} /></Field>
      <Field label="Keep what is"><Select id="bound-keep" value={keep} onChange={setKeep} options={[['outside', 'Outside the boundary'], ['inside', 'Inside the boundary']] as const} /></Field>
      <div className="row"><Toggle on={del} onChange={setDel}>Remove boards that are cut away completely</Toggle></div>
      <div className="row"><Go id="bound-apply" op="cut-boundary" primary also={refNeeded(p, refId, NEED_BOUND)} onClick={() => dispatch({ type: 'trimToBoundary', ids: sel.map((c) => c.id), refId, keep, deleteRemoved: del }, 'Trim to boundary')}>Trim {sel.length || ''} board{sel.length === 1 ? '' : 's'}</Go></div>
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
  const fmt = useFmt();
  useAnnots(() => {
    if (sel.length !== 1 || !c) return [];
    const x = at ?? c.stock.length / 2;
    let xs = [x, x, x, x];
    try { xs = crosscutPlane(c.stock, { type: 'crosscut', id: 'p', enabled: true, end: 'end', at: x, miter, bevel, measuredAt: 'center' } as Extract<MachiningOp, { type: 'crosscut' }>).edgeX; } catch { /* square */ }
    return [...subject([c], 'Board being cut in two'), ...endAnnots(c, ['split-at']),
      { key: 'split-line', geo: { path: cutPath(c, xs), closed: true }, label: 'Cut line', note: `${fmt(x)} from the start end`, role: 'requested', priority: 9, field: ['split-at', 'split-apply'] },
      { key: 'split-1', geo: { point: midOf(c, x / 2) }, label: 'First piece', note: 'Keeps the name', role: 'keep', priority: 6 },
      { key: 'split-2', geo: { point: midOf(c, (x + c.stock.length) / 2) }, label: 'Second piece', note: 'Becomes a new piece', role: 'keep', priority: 6 }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, c, at, miter, bevel, fmt]);
  if (!c) return null;
  const atVal = at ?? c.stock.length / 2;
  return (
    <>
      <Field label="Cut at"><LengthInput id="split-at" value={atVal} min={0} onCommit={setAt} title="From the start end, at the middle of the board" /></Field>
      <Field label="Miter"><AngleInput id="split-miter" value={miter} limit={89.9} onCommit={setMiter} /></Field>
      <Field label="Bevel"><AngleInput id="split-bevel" value={bevel} limit={89.9} onCommit={setBevel} /></Field>
      <div className="row">
        <Go id="split-apply" op="cut-split" primary also={splitProblem(c, atVal, fmt)} onClick={() => dispatch({ type: 'split', id: c.id, at: atVal, miter, bevel }, 'Cut in two')}>Cut in two</Go>
        <Go id="split-loose" op="cut-split" title="For a board that a notch or cut has already left in more than one piece" onClick={() => dispatch({ type: 'splitPieces', id: c.id }, 'Separate pieces')}>Separate loose pieces</Go>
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
  useAnnots(() => {
    const names = angle ? ['One arm', 'Corner', 'Other arm'] : ['First point', 'Second point'];
    const notes = angle ? ['', 'The angle is measured here', ''] : ['Measured from here', 'Measured to here'];
    return pts.map((s, i) => ({ key: `m-${i}`, geo: { point: s.point }, tag: names[i]!, label: s.label, ...(notes[i] ? { note: notes[i]! } : {}), role: (angle ? (i === 1 ? 'guide' : 'primary') : i === 0 ? 'primary' : 'secondary') as Annot['role'], n: i + 1, accepted: true, priority: 8 }));
  }, [pts, angle]);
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
        <Go id="measure-pin" also={rules.measurePoints(pts.length, need)} onClick={() => { dispatch({ type: 'pinMeasure', kind: angle ? 'angle' : 'distance', anchors: pts.map(toAnchor) }, 'Pin measurement'); setPts([]); }}>Pin this measurement</Go>
        {pts.length > 0 && <button type="button" className="btn" data-testid="measure-clear" onClick={() => setPts([])}>Clear</button>}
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
  const epoch = useApp((s) => s.formEpoch);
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
      {/* a new epoch (a tutorial step being reset) starts the form again from its defaults */}
      <Fragment key={epoch}><FormGuide key={tool} op={opOfTool(tool)}>{body}</FormGuide></Fragment>
    </div>
  );
}
