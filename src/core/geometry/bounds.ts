/** Bounds and placement helpers for components (all derived from the analytic stock + finished extents). */
import { qFromAxisAngle, qFromHPR, qMul, qRotate, qToHPR, toWorld, v, DEG, type Quat, type Vec3 } from '../math';
import type { Component, Placement, Stock } from '../model/types';
import { evaluate } from './solid';

export interface Aabb { min: Vec3; max: Vec3 }

/** Finished extents in the piece's own frame (after machining). */
export function localBounds(c: Pick<Component, 'stock' | 'ops'>): Aabb {
  const r = evaluate(c.stock, c.ops);
  return { min: r.min, max: r.max };
}
export function boxCorners(b: Aabb): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) out.push([x, y, z]);
  return out;
}
export function worldCorners(c: Pick<Component, 'stock' | 'ops' | 'placement'>): Vec3[] {
  return boxCorners(localBounds(c)).map((p) => toWorld(c.placement, p));
}
export function aabbOf(points: Vec3[]): Aabb {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { if (p[i]! < min[i]!) min[i] = p[i]!; if (p[i]! > max[i]!) max[i] = p[i]!; }
  return { min, max };
}
export const worldAabb = (c: Pick<Component, 'stock' | 'ops' | 'placement'>): Aabb => aabbOf(worldCorners(c));
export const aabbCenter = (b: Aabb): Vec3 => v.scale(v.add(b.min, b.max), 0.5);
export function unionAabb(list: Aabb[]): Aabb {
  return aabbOf(list.flatMap((b) => [b.min, b.max]));
}
export function worldCenter(c: Pick<Component, 'stock' | 'ops' | 'placement'>): Vec3 {
  const b = localBounds(c);
  return toWorld(c.placement, aabbCenter(b));
}

export type OrientationPreset = 'flat' | 'edge' | 'upright';
export function presetRotation(preset: OrientationPreset, headingDeg = 0): Quat {
  return preset === 'flat' ? qFromHPR(headingDeg, 0, 0) : preset === 'edge' ? qFromHPR(headingDeg, 0, 90) : qFromHPR(headingDeg, -90, 0);
}
/**
 * Placement such that, before the heading turn, the stock's world bounding box has its minimum corner at
 * `corner`; the heading then swings the piece about that corner. This lets a carpenter say "put the board
 * here" without thinking about which local corner is the origin.
 */
export function placeAtCorner(stock: Stock, corner: Vec3, headingDeg: number, pitchDeg: number, rollDeg: number): Placement {
  const q0 = qFromHPR(0, pitchDeg, rollDeg);
  const bb = aabbOf(boxCorners({ min: [0, 0, 0], max: [stock.length, stock.width, stock.thickness] }).map((p) => qRotate(q0, p)));
  const h = qFromAxisAngle([0, 0, 1], headingDeg * DEG);
  return { position: v.add(corner, qRotate(h, v.neg(bb.min))), rotation: qMul(h, q0) };
}

/**
 * Placement for a piece spanning from A to B (length is |AB|).
 * justify: which side of the A→B line the piece sits on when looking from A toward B.
 */
export function placeSpan(stock: Stock, current: Quat, a: Vec3, b: Vec3, justify: 'left' | 'center' | 'right', lift: number): { placement: Placement; length: number } {
  const d = v.sub(b, a);
  const length = v.len(d);
  const heading = Math.atan2(d[1], d[0]) / DEG;
  const horiz = Math.hypot(d[0], d[1]);
  const pitch = -Math.atan2(d[2], horiz) / DEG;
  const roll = qToHPR(current).roll;
  const rotation = qFromHPR(heading, pitch, roll);
  const dir = v.norm(d);
  let left = v.cross([0, 0, 1], dir);
  if (v.len(left) < 1e-9) left = [0, 1, 0];
  left = v.norm(left);
  const up = v.norm(v.cross(dir, left));
  const yW = qRotate(rotation, [0, 1, 0]), zW = qRotate(rotation, [0, 0, 1]);
  let lMin = Infinity, lMax = -Infinity, uMin = Infinity;
  for (const [y, z] of [[0, 0], [stock.width, 0], [0, stock.thickness], [stock.width, stock.thickness]] as const) {
    const p = v.add(v.scale(yW, y), v.scale(zW, z));
    const l = v.dot(p, left), u = v.dot(p, up);
    lMin = Math.min(lMin, l); lMax = Math.max(lMax, l); uMin = Math.min(uMin, u);
  }
  const shiftL = justify === 'left' ? -lMin : justify === 'right' ? -lMax : -(lMin + lMax) / 2;
  const position = v.add(v.add(a, v.scale(left, shiftL)), v.scale(up, lift - uMin));
  return { placement: { position, rotation }, length };
}
