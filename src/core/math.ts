/**
 * Minimal renderer-independent vector / quaternion maths (float64).
 * World frame: X = left→right, Y = front→back, Z = up. Units: inches.
 */
export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // x, y, z, w

export const DEG = Math.PI / 180;
export const v = {
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a: Vec3): number => Math.hypot(a[0], a[1], a[2]),
  dist: (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: (a: Vec3): Vec3 => {
    const l = Math.hypot(a[0], a[1], a[2]);
    return l === 0 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  neg: (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]],
  eq: (a: Vec3, b: Vec3, eps = 1e-9): boolean => Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps && Math.abs(a[2] - b[2]) <= eps,
};

export const Q_IDENTITY: Quat = [0, 0, 0, 1];

export function qFromAxisAngle(axis: Vec3, angleRad: number): Quat {
  const n = v.norm(axis);
  const s = Math.sin(angleRad / 2);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(angleRad / 2)];
}
export function qMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function qConj(q: Quat): Quat { return [-q[0], -q[1], -q[2], q[3]]; }
export function qNorm(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
export function qRotate(q: Quat, p: Vec3): Vec3 {
  const [x, y, z, w] = q;
  const ix = w * p[0] + y * p[2] - z * p[1];
  const iy = w * p[1] + z * p[0] - x * p[2];
  const iz = w * p[2] + x * p[1] - y * p[0];
  const iw = -x * p[0] - y * p[1] - z * p[2];
  return [
    ix * w + iw * -x + iy * -z - iz * -y,
    iy * w + iw * -y + iz * -x - ix * -z,
    iz * w + iw * -z + ix * -y - iy * -x,
  ];
}
/** Heading (about world Z), then pitch (about local Y), then roll (about local X). Degrees. */
export function qFromHPR(headingDeg: number, pitchDeg: number, rollDeg: number): Quat {
  const h = qFromAxisAngle([0, 0, 1], headingDeg * DEG);
  const p = qFromAxisAngle([0, 1, 0], pitchDeg * DEG);
  const r = qFromAxisAngle([1, 0, 0], rollDeg * DEG);
  return qNorm(qMul(qMul(h, p), r));
}
/** Inverse of qFromHPR. Returns degrees, cleaned of float noise. */
export function qToHPR(q: Quat): { heading: number; pitch: number; roll: number } {
  const ax = qRotate(q, [1, 0, 0]);
  const ay = qRotate(q, [0, 1, 0]);
  const az = qRotate(q, [0, 0, 1]);
  // R = Rz(h) Ry(p) Rx(r);  R[2][0] = -sin p
  const sp = Math.max(-1, Math.min(1, -ax[2]));
  const pitch = Math.asin(sp);
  let heading: number, roll: number;
  if (Math.abs(sp) > 1 - 1e-9) { // gimbal: board standing straight up/down
    heading = Math.atan2(-ay[0], ay[1]);
    roll = 0;
  } else {
    heading = Math.atan2(ax[1], ax[0]);
    roll = Math.atan2(ay[2], az[2]);
  }
  const clean = (r: number) => { const d = r / DEG; const k = Math.round(d * 1e6) / 1e6; return Object.is(k, -0) ? 0 : k; };
  return { heading: clean(heading), pitch: clean(pitch), roll: clean(roll) };
}

export interface Frame { position: Vec3; rotation: Quat }
export const toWorld = (f: Frame, local: Vec3): Vec3 => v.add(qRotate(f.rotation, local), f.position);
export const toLocal = (f: Frame, world: Vec3): Vec3 => qRotate(qConj(f.rotation), v.sub(world, f.position));
export const dirToWorld = (f: Frame, d: Vec3): Vec3 => qRotate(f.rotation, d);
export const dirToLocal = (f: Frame, d: Vec3): Vec3 => qRotate(qConj(f.rotation), d);

/** Column-major 4x4 from a frame (for kernels / renderers). */
export function frameToMat4(f: Frame, scale: Vec3 = [1, 1, 1]): number[] {
  const x = v.scale(qRotate(f.rotation, [1, 0, 0]), scale[0]);
  const y = v.scale(qRotate(f.rotation, [0, 1, 0]), scale[1]);
  const z = v.scale(qRotate(f.rotation, [0, 0, 1]), scale[2]);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, f.position[0], f.position[1], f.position[2], 1];
}
/** Shortest-arc quaternion that turns unit vector a onto unit vector b. */
export function qBetween(a: Vec3, b: Vec3): Quat {
  const d = v.dot(a, b);
  if (d > 1 - 1e-12) return [0, 0, 0, 1];
  if (d < -1 + 1e-12) {
    let axis = v.cross([1, 0, 0], a);
    if (v.len(axis) < 1e-6) axis = v.cross([0, 1, 0], a);
    return qFromAxisAngle(axis, Math.PI);
  }
  const c = v.cross(a, b);
  return qNorm([c[0], c[1], c[2], 1 + d]);
}
export const round = (x: number, places = 9) => { const k = 10 ** places; return Math.round(x * k) / k; };
