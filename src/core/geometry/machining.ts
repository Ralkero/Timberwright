/**
 * Analytical definitions of machining operations in a piece's own frame.
 * This file contains NO mesh code: it turns carpentry parameters (miter, bevel, long point …) into exact
 * planes, boxes and cylinders. The solid kernel (solid.ts) consumes these; measurements such as long-point
 * and short-point lengths are computed here directly from the plane equations.
 */
import { DEG, v, type Vec3 } from '../math';
import type { CrosscutOp, HoleOp, MachiningOp, NotchOp, RipOp, Stock } from '../model/types';

/** Geometry tolerances (inches). See GEOMETRY_ENGINE.md. */
export const TOL = {
  /** Lengths closer than this are treated as equal. */
  length: 1e-6,
  /** Maximum distance between a true circle and the straight facets used to cut it in the solid kernel. */
  curve: 0.005,
  /** A cut that leaves less than this volume (cubic inches) is treated as removing the whole piece. */
  minVolume: 1e-4,
  /** Overlaps shallower than this are treated as touching, not intersecting. */
  contact: 1 / 32,
};

/** A half-space: material with  normal·p > offset  is WASTE. */
export interface CutPlane { normal: Vec3; offset: number }
export interface CutBox { min: Vec3; max: Vec3 }
export interface CutCylinder { center: Vec3; axis: Vec3; radius: number; /** undefined = unlimited both ways */ from?: number; to?: number }

const corners = (s: Stock): [number, number][] => [[0, 0], [s.width, 0], [0, s.thickness], [s.width, s.thickness]];

export interface CrosscutInfo extends CutPlane {
  /** x position of the cut along each of the four long edges of the stock */
  edgeX: number[];
  longX: number; shortX: number; centerX: number;
}

/** The exact cutting plane of a crosscut / miter / bevel / compound cut, plus its long and short points. */
export function crosscutPlane(stock: Stock, op: CrosscutOp): CrosscutInfo {
  if (Math.abs(op.miter) >= 89.9 || Math.abs(op.bevel) >= 89.9) throw new Error('Miter and bevel angles must be less than 90°');
  const cm = Math.cos(op.miter * DEG), sm = Math.sin(op.miter * DEG);
  const cb = Math.cos(op.bevel * DEG), sb = Math.sin(op.bevel * DEG);
  // Waste-side normal. For the far end waste is toward +X, for the start end toward −X; the Y/Z parts are
  // chosen so that a positive angle always puts the long point on the front edge / bottom face.
  const n: Vec3 = op.end === 'end' ? [cb * cm, cb * sm, sb] : [-cb * cm, cb * sm, sb];
  const cs = corners(stock);
  const e = cs.map(([y, z]) => -(n[1] * y + n[2] * z) / n[0]);
  const eCenter = -(n[1] * stock.width / 2 + n[2] * stock.thickness / 2) / n[0];
  const eMax = Math.max(...e), eMin = Math.min(...e);
  const eLong = op.end === 'end' ? eMax : eMin;
  const eShort = op.end === 'end' ? eMin : eMax;
  const eRef = op.measuredAt === 'long' ? eLong : op.measuredAt === 'short' ? eShort : eCenter;
  const c = op.at - eRef; // x = c + e(y,z)
  return {
    normal: n, offset: n[0] * c,
    edgeX: e.map((ei) => c + ei), longX: c + eLong, shortX: c + eShort, centerX: c + eCenter,
  };
}

export function ripPlane(stock: Stock, op: RipOp): CutPlane {
  const cb = Math.cos(op.bevel * DEG), sb = Math.sin(op.bevel * DEG);
  const full = op.axis === 'width' ? stock.width : stock.thickness;
  const other = op.axis === 'width' ? stock.thickness : stock.width;
  const a = op.axis === 'width' ? 1 : 2, b = op.axis === 'width' ? 2 : 1;
  const n: Vec3 = [0, 0, 0];
  const p: Vec3 = [0, 0, 0];
  // Kept dimension is measured on the wider side of a bevelled rip.
  if (op.from === 'near') { n[a] = cb; n[b] = sb; p[a] = op.keep; p[b] = op.bevel >= 0 ? 0 : other; }
  else { n[a] = -cb; n[b] = sb; p[a] = full - op.keep; p[b] = op.bevel >= 0 ? 0 : other; }
  return { normal: n, offset: v.dot(n, p) };
}

const PAD = 1; // cutters overshoot the stock by this much so no cutter face is coplanar with a stock face

export function notchBox(stock: Stock, op: NotchOp): CutBox {
  const x0 = op.at <= TOL.length ? -PAD : op.at;
  const x1 = op.at + op.length >= stock.length - TOL.length ? stock.length + PAD : op.at + op.length;
  const min: Vec3 = [x0, -PAD, -PAD], max: Vec3 = [x1, stock.width + PAD, stock.thickness + PAD];
  const depthAxis = op.face === 'front' || op.face === 'back' ? 1 : 2;
  const acrossAxis = depthAxis === 1 ? 2 : 1;
  const full = depthAxis === 1 ? stock.width : stock.thickness;
  if (op.face === 'front' || op.face === 'bottom') max[depthAxis] = op.depth; else min[depthAxis] = full - op.depth;
  if (op.across) {
    const acrossFull = acrossAxis === 1 ? stock.width : stock.thickness;
    min[acrossAxis] = op.across.offset <= TOL.length ? -PAD : op.across.offset;
    max[acrossAxis] = op.across.offset + op.across.size >= acrossFull - TOL.length ? acrossFull + PAD : op.across.offset + op.across.size;
  }
  return { min, max };
}

export function holeCylinder(stock: Stock, op: HoleOp): CutCylinder {
  const depthAxis = op.face === 'front' || op.face === 'back' ? 1 : 2;
  const acrossAxis = depthAxis === 1 ? 2 : 1;
  const full = depthAxis === 1 ? stock.width : stock.thickness;
  const center: Vec3 = [op.at, 0, 0];
  center[acrossAxis] = op.offset;
  const axis: Vec3 = [0, 0, 0];
  axis[depthAxis] = 1;
  const depth = op.depth === undefined || op.depth >= full - TOL.length ? full + PAD : op.depth;
  if (op.face === 'front' || op.face === 'bottom') return { center, axis, radius: op.diameter / 2, from: -PAD, to: depth };
  return { center, axis, radius: op.diameter / 2, from: full - depth, to: full + PAD };
}

/** Number of straight facets needed so a circle of this radius is approximated within TOL.curve. */
export function circleSegments(radius: number, tol = TOL.curve): number {
  if (radius <= tol) return 48;
  const n = Math.ceil(Math.PI / Math.acos(1 - tol / radius));
  return Math.max(48, Math.min(1440, n + (n % 2)));
}

/** Carpenter-readable one-line summary of an operation. */
export function describeOp(op: MachiningOp, fmt: (inches: number) => string): string {
  const deg = (d: number) => `${Number(d.toFixed(2))}°`;
  switch (op.type) {
    case 'crosscut': {
      const end = op.end === 'start' ? 'start end' : 'far end';
      const kind = op.miter === 0 && op.bevel === 0 ? 'Square cut' : op.bevel === 0 ? `Miter ${deg(op.miter)}` : op.miter === 0 ? `Bevel ${deg(op.bevel)}` : `Compound miter ${deg(op.miter)} / bevel ${deg(op.bevel)}`;
      return `${kind}, ${end}, at ${fmt(op.at)}${op.miter || op.bevel ? ` (${op.measuredAt} point)` : ''}`;
    }
    case 'rip': return `${op.axis === 'width' ? 'Rip to width' : 'Re-saw to thickness'} ${fmt(op.keep)}${op.bevel ? `, bevel ${deg(op.bevel)}` : ''}`;
    case 'plane': return op.ref ? 'Cut to fit layout line' : 'Plane cut';
    case 'notch': return `Notch ${fmt(op.length)} long × ${fmt(op.depth)} deep, ${op.face} face, ${fmt(op.at)} from start`;
    case 'hole': return `Hole ⌀${fmt(op.diameter)}, ${op.face} face, ${fmt(op.at)} from start`;
    case 'boundary': return op.shape.kind === 'circle'
      ? `Curved trim to radius ${fmt(op.shape.radius)} (keep ${op.keep})`
      : `Trim to ${op.shape.points.length}-sided boundary (keep ${op.keep})`;
    case 'keepPiece': return 'Keep this piece of a divided board';
  }
}
