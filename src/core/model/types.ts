/**
 * The authoritative, renderer-independent construction model.
 * Everything here is plain JSON-serialisable data. Rendering meshes are DERIVED from this model.
 */
import type { Quat, Vec3 } from '../math';
import type { LumberOverrides } from '../lumber/library';
import type { Precision } from '../units/length';

export type ComponentKind =
  | 'lumber' | 'post' | 'beam' | 'joist' | 'rim' | 'blocking' | 'decking'
  | 'rail' | 'baluster' | 'stair' | 'footing' | 'generic';

export const KIND_LABEL: Record<ComponentKind, string> = {
  lumber: 'Lumber', post: 'Post', beam: 'Beam', joist: 'Joist', rim: 'Rim joist', blocking: 'Blocking',
  decking: 'Decking board', rail: 'Railing member', baluster: 'Baluster', stair: 'Stair part',
  footing: 'Footing', generic: 'Generic object',
};

export type Verification = 'field-verified' | 'owner-specified' | 'proposed' | 'estimated' | 'conflicting' | 'unknown';
export const VERIFICATION_LABEL: Record<Verification, string> = {
  'field-verified': 'Field verified', 'owner-specified': 'Owner specified', proposed: 'Proposed',
  estimated: 'Estimated', conflicting: 'Conflicting', unknown: 'Unknown',
};

/**
 * Original stock before any machining, in the piece's own frame:
 *   local X = along the length (0 = "start end", length = "far end")
 *   local Y = across the width  (0 = "front edge", width = "back edge")
 *   local Z = through the thickness (0 = "bottom face", thickness = "top face")
 * 'round' is a solid cylinder and 'tube' a hollow one, both with the axis along local X and
 * diameter = width (thickness is kept equal to width).
 */
export interface Stock {
  shape: 'box' | 'round' | 'tube';
  length: number;
  width: number;
  thickness: number;
  /** wall thickness, tube only */
  wall?: number;
}

export interface Placement { position: Vec3; rotation: Quat }

// ───────────────────────── Machining operations ─────────────────────────
export type End = 'start' | 'end';
export type Face = 'front' | 'back' | 'top' | 'bottom';

interface OpBase { id: string; enabled: boolean; note?: string }

/**
 * Saw cut across the piece at one end (square crosscut, miter, bevel or compound).
 *  miter = saw miter-gauge setting in degrees: 0 is a square cut; the cut line is swung across the wide face.
 *          (Included angle between cut line and the board edge = 90° − miter.)
 *  bevel = blade tilt in degrees: 0 is square through the thickness.
 *  Positive miter puts the LONG point on the front edge; positive bevel puts it on the bottom face.
 *  `at` is the distance from the stock's start end to the cut, measured where `measuredAt` says.
 */
export interface CrosscutOp extends OpBase {
  type: 'crosscut'; end: End; at: number; miter: number; bevel: number; measuredAt: 'long' | 'short' | 'center';
}
/** Rip to a width (axis 'width') or re-saw to a thickness (axis 'thickness'), optionally bevelled. */
export interface RipOp extends OpBase {
  type: 'rip'; axis: 'width' | 'thickness'; keep: number; from: 'near' | 'far'; bevel: number;
}
/** Dependency on reference geometry; resolved again whenever the reference changes. */
export interface OpRef { refId: string; index?: number }
/** Cut on an arbitrary plane given in the piece's own frame. Material on the +normal side is removed. */
export interface PlaneOp extends OpBase {
  type: 'plane'; point: Vec3; normal: Vec3;
  /** If set the plane follows this reference (reference plane, or the vertical plane through a reference line). */
  ref?: OpRef;
  /** +1 / −1: which side of the reference's oriented plane is kept. */
  keepSide?: 1 | -1;
}
/** Rectangular notch cut in from a face. Extensible to dados / rabbets / laps (same solid, different naming). */
export interface NotchOp extends OpBase {
  type: 'notch'; face: Face; at: number; length: number; depth: number;
  /** Optional partial extent across the piece (offset from the near side + size); default is all the way across. */
  across?: { offset: number; size: number };
}
/** Drilled hole from a face. */
export interface HoleOp extends OpBase {
  type: 'hole'; face: Face; at: number; offset: number; diameter: number; depth?: number;
}
export type BoundaryShape =
  | { kind: 'circle'; center: Vec3; axis: Vec3; radius: number }
  | { kind: 'polygon'; origin: Vec3; u: Vec3; v: Vec3; points: [number, number][] };
/** Trim against a closed boundary (true circle or straight-sided polygon), keeping inside or outside. */
export interface BoundaryOp extends OpBase {
  type: 'boundary'; shape: BoundaryShape; keep: 'inside' | 'outside'; ref?: OpRef;
}
/** After a cut leaves separate pieces, keep only the piece nearest this point (piece identity after splitting). */
export interface KeepPieceOp extends OpBase { type: 'keepPiece'; near: Vec3 }

export type MachiningOp = CrosscutOp | RipOp | PlaneOp | NotchOp | HoleOp | BoundaryOp | KeepPieceOp;
export type MachiningOpInput = DistributiveOmit<MachiningOp, 'id' | 'enabled'> & { enabled?: boolean };
export type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;

// ───────────────────────── Components ─────────────────────────
/** A key point on reference geometry (polygon corner, line end, circle centre …). */
export interface PointRef { refId: string; index: number }

export interface BetweenRelation {
  a: PointRef; b: PointRef;
  /** Which side of the A→B line the piece sits on, looking from A to B: its left face, centreline or right face on the line. */
  justify: 'left' | 'center' | 'right';
  /** Height of the piece's bottom above the reference points. */
  lift: number;
}

export interface Component {
  id: string;
  name: string;
  kind: ComponentKind;
  material: string;
  species?: string;
  grade?: string;
  /** Nominal lumber size such as "2x10"; undefined for custom stock. */
  nominal?: string;
  stock: Stock;
  placement: Placement;
  ops: MachiningOp[];
  assemblyId?: string;
  layer: string;
  notes?: string;
  locked?: boolean;
  hidden?: boolean;
  verification: Verification;
  source?: string;
  /** Where this component came from. 'manual' = placed by hand; 'array' = generated copy of a pattern. */
  origin: 'manual' | 'array';
  generatedBy?: { arrayId: string; index: number; sourceId: string };
  /** A generated or measurement-driven component that was then edited by hand. Regeneration will not overwrite it. */
  manualOverride?: boolean;
  /** For a hand-edited pattern copy: fingerprint of what the pattern gave it at the moment it was edited. */
  patternBase?: string;
  /** Set by regeneration when a locked / hand-edited component no longer matches what drives it. */
  conflict?: string;
  /** Keeps the piece spanning between two reference points. */
  between?: BetweenRelation;
  /** Keeps the piece pinned to a layout point (position = point + offset; `centered` pins the middle of the stock instead of its corner). */
  anchor?: { ref: PointRef; offset: Vec3; centered?: boolean };
  /** If this piece was produced by splitting another, the original's id. */
  splitFrom?: string;
  /** Marks intersections with these components as intentional (validation ignores them). */
  allowIntersect?: boolean;
  rev: number;
}

export interface Assembly {
  id: string; name: string; parentId?: string; notes?: string;
  /** Existing-conditions / reference assemblies (house, pool …) are excluded from material reports. */
  reference?: boolean;
}

export type LayerState = 'visible' | 'transparent' | 'hidden';
export interface Layer { id: string; name: string; state: LayerState; color: string }

// ───────────────────────── Reference geometry ─────────────────────────
interface RefBase { id: string; name: string; hidden?: boolean; notes?: string; verification?: Verification }
export type Reference = RefBase & (
  | { type: 'point'; at: Vec3 }
  | { type: 'line'; a: Vec3; b: Vec3; centerline?: boolean }
  | { type: 'rect'; origin: Vec3; width: number; depth: number; rotationDeg: number }
  | { type: 'circle'; center: Vec3; radius: number; /** keep-out clearance checked by validation */ clearance?: number }
  | { type: 'arc'; center: Vec3; radius: number; startDeg: number; endDeg: number }
  | { type: 'polygon'; points: Vec3[] }
  /** Regular polygon. With sourceId it is drawn around that circle/offset and follows it. */
  | { type: 'ngon'; sourceId?: string; center: Vec3; radius: number; sides: number; fit: 'corners' | 'flats'; rotationDeg: number }
  /** Boundary offset outward (+) or inward (−) from another closed reference. */
  | { type: 'offset'; sourceId: string; distance: number }
  /** Evenly spaced radial layout lines about the centre of a circle / polygon, from innerId to outerId boundaries. */
  | { type: 'radial'; sourceId: string; outerId?: string; count: number; startDeg: number; innerRadius?: number; outerRadius?: number }
  | { type: 'plane'; point: Vec3; normal: Vec3 }
  | { type: 'elevation'; z: number }
);
export type ReferenceInput = DistributiveOmit<Reference, 'id' | 'name'> & { name?: string };

// ───────────────────────── Arrays (patterns) ─────────────────────────
export interface ArrayDef {
  id: string; name: string;
  type: 'linear' | 'radial';
  sourceIds: string[];
  /** Total number of members INCLUDING the original. */
  count: number;
  /** If set, count follows the number of sides / lines of this reference. */
  countFromRef?: string;
  /** linear: step between neighbours (world). */
  step?: Vec3;
  /** radial: centre (follows centerRef when given), sweep in degrees (360 = full circle, evenly divided). */
  center?: Vec3; centerRef?: string; sweepDeg?: number;
  /** Copies the user deleted on purpose; regeneration will not bring them back. */
  excluded?: string[];
}

// ───────────────────────── Measurement register ─────────────────────────
export interface Binding {
  target: 'reference' | 'component' | 'array';
  id: string;
  /** Dotted field path on the target, e.g. "radius", "center.0", "stock.length", "placement.position.2", "count". */
  field: string;
  scale?: number;
  offset?: number;
}
export interface Measurement {
  id: string; name: string;
  value: number | null;
  unit: 'length' | 'angle' | 'count';
  source: string;
  status: Verification;
  notes?: string;
  /** Important measurement that must be field verified before building. */
  critical?: boolean;
  bindings: Binding[];
}

/** A pinned tape measurement. Anchors follow their component / reference where possible. */
export interface Anchor { point: Vec3; componentId?: string; local?: Vec3; ref?: PointRef }
export interface PinnedMeasure { id: string; kind: 'distance' | 'angle'; anchors: Anchor[]; label?: string }

export interface SavedCamera { id: string; name: string; position: Vec3; target: Vec3; ortho: boolean; zoom?: number }

export interface ProjectSettings {
  displayPrecision: Precision;
  lengthStyle: 'ft-in' | 'in' | 'mm';
  gridSpacing: number;
  gridVisible: boolean;
  lumberOverrides: LumberOverrides;
}

export interface Project {
  format: 'timberwright';
  version: 1;
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  modifiedAt: string;
  /** Counter for stable, human-readable ids. */
  nextId: number;
  settings: ProjectSettings;
  layers: Layer[];
  assemblies: Record<string, Assembly>;
  components: Record<string, Component>;
  references: Record<string, Reference>;
  arrays: Record<string, ArrayDef>;
  measurements: Record<string, Measurement>;
  pinned: PinnedMeasure[];
  cameras: SavedCamera[];
  /** Pairs "idA|idB" whose intersection the user marked as intentional. */
  intentionalIntersections: string[];
  /** Reports generated from this project carry this notice until measurements are verified. */
  preliminary: boolean;
}

export const DEFAULT_LAYERS: Layer[] = [
  { id: 'reference', name: 'Layout lines', state: 'visible', color: '#2f6fb3' },
  { id: 'site', name: 'Site & existing house', state: 'visible', color: '#8a8f94' },
  { id: 'existing', name: 'Existing structure', state: 'visible', color: '#8c7b63' },
  { id: 'pool', name: 'Pool', state: 'visible', color: '#4ea3c7' },
  { id: 'footings', name: 'Footings', state: 'visible', color: '#9b9b96' },
  { id: 'posts', name: 'Posts', state: 'visible', color: '#7a5c36' },
  { id: 'beams', name: 'Beams', state: 'visible', color: '#a0522d' },
  { id: 'framing', name: 'Joists & framing', state: 'visible', color: '#c58b3a' },
  { id: 'decking', name: 'Decking', state: 'visible', color: '#b89b6a' },
  { id: 'stairs', name: 'Stairs', state: 'visible', color: '#8b6f47' },
  { id: 'railing', name: 'Railings', state: 'visible', color: '#5b4a3a' },
  { id: 'general', name: 'General', state: 'visible', color: '#777777' },
];

export const KIND_DEFAULT_LAYER: Record<ComponentKind, string> = {
  lumber: 'general', post: 'posts', beam: 'beams', joist: 'framing', rim: 'framing', blocking: 'framing',
  decking: 'decking', rail: 'railing', baluster: 'railing', stair: 'stairs', footing: 'footings', generic: 'general',
};

export function emptyProject(name = 'Untitled project'): Project {
  const now = new Date().toISOString();
  return {
    format: 'timberwright', version: 1,
    id: `p-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    name, createdAt: now, modifiedAt: now, nextId: 1,
    settings: { displayPrecision: 16, lengthStyle: 'ft-in', gridSpacing: 12, gridVisible: true, lumberOverrides: {} },
    layers: DEFAULT_LAYERS.map((l) => ({ ...l })),
    assemblies: {}, components: {}, references: {}, arrays: {}, measurements: {},
    pinned: [], cameras: [], intentionalIntersections: [], preliminary: true,
  };
}
