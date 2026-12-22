/**
 * Kristen's Deck — demonstration project, built entirely from ordinary construction commands.
 *
 * EVERY dimension here is preliminary. Values and their standing (owner specified / estimated / conflicting /
 * unknown) are recorded in the project's measurement register and in docs/SOURCE_RECONCILIATION.md.
 * Nothing in this file is structural design; member sizes are the owner's planning inputs, not verified.
 *
 * Model frame (inches): X = 0 is the house wall carrying the existing deck, −X runs out toward the pool.
 * Y runs along the wall, from the yard-side edge of the existing upper deck (Y = 0) toward the stairs and driveway.
 * Overhead view therefore shows the pool extension on the LEFT and the existing deck on the RIGHT.
 */
import { DEG, type Vec3 } from '../math';
import type { Binding, Project, Verification } from '../model/types';
import { worldAabb } from '../geometry/bounds';
import { evaluate } from '../geometry/solid';
import { block, piece, Script, type PieceOpts } from './script';

const SRC_PHOTO = 'Estimated from site photographs';
const SRC_OWNER = "Owner's planning conversations (Nov 2026)";
const SRC_PLAN = "Owner's hand-drawn plan (1 Dec 2026)";
const SRC_PROV = 'Provisional value chosen for visualization';

export function buildKristensDeck(): Script {
  const s = new Script("Kristen's Deck (preliminary)", 'Pool deck extension with a full walkway around the pool. PRELIMINARY — every dimension needs field verification.');

  // ───────── elevations (provisional) ─────────
  const UPPER = 96;          // existing upper deck surface, "about 8 ft"
  const LANDING = 48;        // existing stair landing, "about 4 ft"
  const STEP = 7.25;         // one step down — rise NOT established
  const DECK = LANDING - STEP; // new deck surface 40.75
  const JT = DECK - 1, JB = JT - 9.25, BB = JB - 9.25, FT = 2;
  const RAIL = 42, POSTTOP = 4;
  // ───────── plan ─────────
  const BACK_A = -125.5, BACK_B = -159, FAR = -348, WIDTH = 290, JOG = 144;
  const CX = -393.6, CY = 145, R = 144, SECTIONS = 16, ROT = 191.25;

  const asm = {
    house: s.group('House (existing, simplified)', [], true),
    upper: s.group('Existing upper deck', [], true),
    stairs: s.group('Existing stairs & landing', [], true),
    pool: s.group('Pool (existing)', [], true),
    posts: s.group('New deck — posts & footings'),
    beams: s.group('New deck — beams'),
    framing: s.group('New deck — joists & rims'),
    decking: s.group('New deck — decking'),
    walkFrame: s.group('Pool walkway — framing'),
    walkDeck: s.group('Pool walkway — decking'),
    rails: s.group('New deck — railings'),
  };
  const ex = (a: string, layer = 'existing'): PieceOpts => ({ asm: a, layer, material: 'pt-weathered', ver: 'estimated', source: SRC_PHOTO });

  // ═════════ House (reference only) ═════════
  const H: PieceOpts = { asm: asm.house, layer: 'site', ver: 'estimated', source: SRC_PHOTO };
  block(s, 'Foundation wall', [0, -120, 0], [312, 360, 96], { ...H, material: 'siding-white', notes: 'House depth is not recorded anywhere; 26 ft is a placeholder.' });
  block(s, 'Upper storey', [0, -120, 96], [312, 384, 108], { ...H, material: 'siding-white', notes: 'Overhangs the garage wall by about 2 ft (owner).' });
  const roof = block(s, 'Roof (simplified gable)', [-12, -132, 204], [336, 408, 102], { ...H, material: 'roofing' });
  s.run({ type: 'addOp', ids: [roof], op: { type: 'plane', point: [0, 0, 0], normal: [0, -102, 204] } });
  s.run({ type: 'addOp', ids: [roof], op: { type: 'plane', point: [0, 408, 0], normal: [0, 102, 204] } });
  block(s, 'Deck door', [-1, 90, UPPER], [1, 36, 80], { ...H, material: 'glass' });
  block(s, 'Upper window', [-1, -66, UPPER + 36], [1, 36, 48], { ...H, material: 'glass' });
  block(s, 'Ground-level door', [-1, 150, 0], [1, 36, 80], { ...H, material: 'roofing' });
  block(s, 'Garage door 1', [24, 240, 0], [96, 1, 84], { ...H, material: 'siding-white' });
  block(s, 'Garage door 2', [156, 240, 0], [96, 1, 84], { ...H, material: 'siding-white' });

  // ═════════ Railing helper (ordinary rail parts + a row pattern of balusters) ═════════
  function railBay(axis: 'x' | 'y', from: number, to: number, line: number, zDeck: number, height: number, o: PieceOpts, label: string) {
    const span = to - from;
    const at = (along: number, across: number, z: number): Vec3 => (axis === 'x' ? [along, across, z] : [across, along, z]);
    const rail = { ...o, kind: 'rail' as const, layer: 'railing' };
    piece(s, 'rail', '2x4', at(from, line - 0.75, zDeck + 3.5), axis, span, { ...rail, name: `${label} bottom rail` });
    piece(s, 'rail', '2x4', at(from, line - 0.75, zDeck + height - 4.5), axis, span, { ...rail, name: `${label} top rail` });
    piece(s, 'rail', '5/4x6', at(from, line - 2.75, zDeck + height - 1), axis, span, { ...rail, orient: 'flat', name: `${label} cap` });
    const n = Math.floor((span - 1.5) / 3.25);
    if (n < 1) return;
    const first = from + (span - (n - 1) * 3.25) / 2;
    const b = s.add({
      kind: 'baluster', name: `${label} baluster`, stock: { shape: 'round', width: 0.75 }, length: height - 11.5, material: 'aluminum-black',
      position: at(first - 0.375, line - 0.375, zDeck + 7), layer: 'railing', ...(o.allow ? { allowIntersect: true } : {}), ...(o.asm ? { assemblyId: o.asm } : {}), verification: o.ver ?? 'proposed', ...(o.source ? { source: o.source } : {}),
    });
    if (n > 1) s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [b], count: n, step: axis === 'x' ? [3.25, 0, 0] : [0, 3.25, 0], name: `${label} balusters @ 3-1/4" o.c.` } });
  }

  // ═════════ Existing upper deck ═════════
  {
    const o = ex(asm.upper);
    for (const [i, y] of [0, 69.25, 138.5].entries()) piece(s, 'post', '6x6', [-125.5, y, 0], 'z', UPPER + RAIL + POSTTOP, { ...o, name: `Existing deck post ${i + 1}`, notes: 'Full-height 6×6 (owner). Position estimated from photos.' });
    piece(s, 'rim', '2x10', [-120, 0, UPPER - 10.25], 'y', 144, { ...o, name: 'Existing front band' });
    piece(s, 'rim', '2x10', [-1.5, 0, UPPER - 10.25], 'y', 144, { ...o, name: 'Existing ledger' });
    piece(s, 'rim', '2x10', [-118.5, 0, UPPER - 10.25], 'x', 117, { ...o, name: 'Existing side rim (yard)' });
    piece(s, 'rim', '2x10', [-118.5, 142.5, UPPER - 10.25], 'x', 117, { ...o, name: 'Existing side rim (stairs)' });
    const j = piece(s, 'joist', '2x10', [-118.5, 15.25, UPPER - 10.25], 'x', 117, { ...o, name: 'Existing joist' });
    s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [j], count: 8, step: [0, 16, 0], name: 'Existing joists (spacing assumed 16" o.c.)' } });
    const d = piece(s, 'decking', '5/4x6', [-120, 0, UPPER - 1], 'y', 144, { ...o, orient: 'flat', layer: 'existing', name: 'Existing decking' });
    s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [d], count: 21, step: [5.625, 0, 0], name: 'Existing decking boards' } });
    railBay('y', 5.5, 69.25, -122.75, UPPER, RAIL, o, 'Upper front rail A');
    railBay('y', 74.75, 138.5, -122.75, UPPER, RAIL, o, 'Upper front rail B');
    railBay('x', -120, 0, 2.75, UPPER, RAIL, o, 'Upper side rail');
    // knee braces (count and size estimated from photos)
    const brace = (y0: number, dir: 1 | -1, n: number) => {
      const id = piece(s, 'lumber', '4x4', [0, 0, 0], 'x', 34, { ...o, orient: 'flat', name: `Existing knee brace ${n}` });
      s.run({ type: 'placeBetween', id, a: [-122.75, y0, 61.5], b: [-122.75, y0 + dir * 24.25, 85.75], justify: 'center', lift: -1.75 });
      s.run({ type: 'addOp', ids: [id], op: { type: 'crosscut', end: 'start', at: 0, miter: 0, bevel: 45, measuredAt: 'long' } });
      s.run({ type: 'addOp', ids: [id], op: { type: 'crosscut', end: 'end', at: s.c(id).stock.length, miter: 0, bevel: 45, measuredAt: 'long' } });
    };
    brace(5.5, 1, 1); brace(69.25, -1, 2); brace(74.75, 1, 3); brace(138.5, -1, 4);
  }

  // ═════════ Existing stairs & landing ═════════
  {
    const o = ex(asm.stairs, 'stairs');
    const RISE = LANDING / 7, RUN = 10;
    // top strip at the wall
    const td = piece(s, 'decking', '5/4x6', [-34, 144, UPPER - 1], 'y', 96, { ...o, orient: 'flat', name: 'Stair head decking' });
    s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [td], count: 6, step: [5.625, 0, 0], name: 'Stair head decking boards' } });
    piece(s, 'rim', '2x10', [-34, 144, UPPER - 10.25], 'y', 96, { ...o, name: 'Stair head front rim' });
    piece(s, 'rim', '2x10', [-32.5, 238.5, UPPER - 10.25], 'x', 32.5, { ...o, name: 'Stair head side rim' });
    piece(s, 'post', '6x6', [-39.5, 234.5, 0], 'z', UPPER - 1, { ...o, layer: 'existing', name: 'Stair head post' });
    // flights: 7 risers each (photo count 7 ± 1), 10" run assumed
    const flight = (name: string, y0: number, top: Vec3, bottom: Vec3, dirX: 1 | -1) => {
      for (const [i, y] of [y0, y0 + 46.5].entries()) {
        const id = piece(s, 'stair', '2x12', [0, 0, 0], 'x', 60, { ...o, name: `${name} stringer ${i + 1}` });
        s.run({ type: 'placeBetween', id, a: [top[0], y + 0.75, top[2]], b: [bottom[0], y + 0.75, bottom[2]], justify: 'center', lift: -11.25 });
      }
      const x0 = dirX === -1 ? top[0] - RUN : top[0] + RUN - 9.25;
      const t = piece(s, 'stair', '2x10', [x0, y0 + 1.5, top[2] - RISE - 1.5], 'y', 45, { ...o, orient: 'flat', name: `${name} tread` });
      s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [t], count: 6, step: [dirX * RUN, 0, -RISE], name: `${name} treads` } });
    };
    flight('Upper flight', 144, [-34, 0, UPPER], [-104, 0, LANDING], -1);
    flight('Lower flight', 192, [-104, 0, LANDING], [-34, 0, 0], 1);
    // landing
    const ld = piece(s, 'decking', '5/4x6', [-159, 144, LANDING - 1], 'y', 96, { ...o, orient: 'flat', name: 'Landing decking' });
    s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [ld], count: 10, step: [5.625, 0, 0], name: 'Landing decking boards' } });
    piece(s, 'rim', '2x10', [-159, 149.5, LANDING - 10.25], 'y', 85, { ...o, name: 'Landing front rim' });
    piece(s, 'rim', '2x10', [-105.5, 149.5, LANDING - 10.25], 'y', 85, { ...o, name: 'Landing back rim' });
    piece(s, 'rim', '2x10', [-153.5, 144, LANDING - 10.25], 'x', 44, { ...o, name: 'Landing side rim A' });
    piece(s, 'rim', '2x10', [-153.5, 238.5, LANDING - 10.25], 'x', 44, { ...o, name: 'Landing side rim B' });
    for (const [i, y] of [175, 207].entries()) piece(s, 'joist', '2x10', [-157.5, y, LANDING - 10.25], 'x', 52, { ...o, name: `Landing joist ${i + 1}` });
    piece(s, 'post', '6x6', [-159, 144, 0], 'z', LANDING - 1, { ...o, layer: 'existing', name: 'Landing post 1' });
    piece(s, 'post', '6x6', [-109.5, 144, 0], 'z', LANDING - 1, { ...o, layer: 'existing', name: 'Landing post 2' });
    piece(s, 'post', '6x6', [-159, 234.5, 0], 'z', LANDING + RAIL + POSTTOP, { ...o, layer: 'existing', name: 'Landing post 3' });
    piece(s, 'post', '6x6', [-109.5, 234.5, 0], 'z', LANDING + RAIL + POSTTOP, { ...o, layer: 'existing', name: 'Landing post 4' });
    railBay('x', -153.5, -109.5, 237.25, LANDING, RAIL, o, 'Landing side rail');
  }

  // ═════════ Pool + layout geometry ═════════
  const pool = s.ref({ type: 'circle', center: [CX, CY, 0], radius: R, clearance: 2, name: 'Pool wall (outside face)', verification: 'unknown', notes: 'Diameter and position are NOT established. 24 ft and this centre are weak inferences.' });
  const clr = s.ref({ type: 'offset', sourceId: pool, distance: 2, name: 'Framing clearance from pool wall' });
  const walk = s.ref({ type: 'offset', sourceId: pool, distance: 36, name: 'Walkway outside edge (3 ft)' });
  const deckNgon = s.ref({ type: 'ngon', sourceId: walk, center: [0, 0, 0], radius: 0, sides: SECTIONS, fit: 'flats', rotationDeg: ROT, name: 'Walkway perimeter' });
  const rimIn = s.ref({ type: 'offset', sourceId: walk, distance: -1.5, name: 'Inside face of walkway rim', hidden: true });
  const rimNgon = s.ref({ type: 'ngon', sourceId: rimIn, center: [0, 0, 0], radius: 0, sides: SECTIONS, fit: 'flats', rotationDeg: ROT, name: 'Walkway rim inside line', hidden: true });
  const beamCirc = s.ref({ type: 'offset', sourceId: pool, distance: 19, name: 'Walkway beam circle', hidden: true });
  const beamNgon = s.ref({ type: 'ngon', sourceId: beamCirc, center: [0, 0, 0], radius: 0, sides: SECTIONS, fit: 'corners', rotationDeg: ROT, name: 'Walkway beam line' });
  const radV = s.ref({ type: 'radial', sourceId: clr, outerId: deckNgon, count: SECTIONS, startDeg: ROT, name: 'Section lines' });
  const radJ = s.ref({ type: 'radial', sourceId: clr, outerId: rimNgon, count: SECTIONS * 4, startDeg: ROT + 360 / SECTIONS / 8, name: 'Walkway joist lines', hidden: true });
  const outline = s.ref({ type: 'polygon', points: [[BACK_A, 0, 0], [BACK_A, JOG, 0], [BACK_B, JOG, 0], [BACK_B, WIDTH, 0], [FAR, WIDTH, 0], [FAR, 0, 0]], name: 'Main deck outline' });
  const zoneA = s.ref({ type: 'rect', origin: [FAR, 0, 0], width: BACK_A - FAR, depth: JOG, rotationDeg: 0, name: 'Decking zone A (straight boards)' });
  const zoneB = s.ref({ type: 'rect', origin: [FAR, JOG, 0], width: BACK_B - FAR, depth: WIDTH - JOG, rotationDeg: 0, name: 'Decking zone B (diagonal boards)' });
  s.ref({ type: 'elevation', z: DECK, name: 'New deck surface', verification: 'conflicting' });

  const P: PieceOpts = { asm: asm.pool, layer: 'pool', ver: 'unknown', source: SRC_PROV };
  const poolWall = s.add({ kind: 'generic', name: 'Pool wall', stock: { shape: 'tube', width: 2 * R, wall: 1 }, length: 40, material: 'pool-wall', position: [CX - R, CY - R, 0], orientation: 'upright', layer: 'pool', assemblyId: P.asm!, verification: 'unknown', source: SRC_PROV, notes: 'Round above-ground pool (owner). Size, height and position need field measurement.' });
  const water = s.add({ kind: 'generic', name: 'Water', stock: { shape: 'round', width: 2 * R - 2 }, length: 36, material: 'water', position: [CX - R + 1, CY - R + 1, 0], orientation: 'upright', layer: 'pool', assemblyId: P.asm!, verification: 'unknown', source: SRC_PROV });
  s.run({ type: 'anchorTo', id: poolWall, ref: { refId: pool, index: 0 }, centered: true });
  s.run({ type: 'anchorTo', id: water, ref: { refId: pool, index: 0 }, centered: true });

  // ═════════ New main deck: posts, beams, joists ═════════
  const N: PieceOpts = { ver: 'proposed', source: SRC_OWNER };
  const beamBindings: Binding[] = [];
  const postAt = (name: string, x: number, y: number, top: number, bind = false, o: PieceOpts = {}) => {
    const p = piece(s, 'post', '6x6', [x, y, FT], 'z', top - FT, { ...N, asm: asm.posts, name, ...o });
    const f = s.add({ kind: 'footing', name: `${name} footing`, stock: { shape: 'round', width: 12 }, length: 12, position: [x - 3.25, y - 3.25, FT - 12], layer: 'footings', assemblyId: asm.posts, verification: 'unknown', source: SRC_PROV, notes: 'Footing size and depth are NOT designed. Shown only to mark the location.' });
    if (bind) beamBindings.push({ target: 'component', id: p, field: 'placement.position.0', scale: -1, offset: -2.75 }, { target: 'component', id: f, field: 'placement.position.0', scale: -1, offset: -6 });
    return p;
  };
  const builtUp = (name: string, x: number, y0: number, len: number, bind = false) => {
    const o: PieceOpts = { ...N, asm: asm.beams, notes: 'Built-up beam: two 2×10 with 1/2" plywood between (owner, later note). Earlier estimate used 2×8. Not sized by anyone.' };
    const a = piece(s, 'beam', '2x10', [x - 1.75, y0, BB], 'y', len, { ...o, name: `${name} — ply 1` });
    const b = piece(s, 'beam', '2x10', [x + 0.25, y0, BB], 'y', len, { ...o, name: `${name} — ply 2` });
    const sp = s.add({ kind: 'beam', name: `${name} — 1/2" plywood spacer`, stock: { shape: 'box', width: 9.25, thickness: 0.5 }, length: len, material: 'plywood', position: [x + 0.25, y0, BB], orientation: 'edge', headingDeg: 90, layer: 'beams', assemblyId: asm.beams, verification: 'proposed', source: SRC_OWNER });
    if (bind) beamBindings.push({ target: 'component', id: a, field: 'placement.position.0', scale: -1, offset: -0.25 }, { target: 'component', id: b, field: 'placement.position.0', scale: -1, offset: 1.75 }, { target: 'component', id: sp, field: 'placement.position.0', scale: -1, offset: 0.25 });
  };
  const MAIN = 243; // main beam line, inches out from the house wall
  builtUp('Back beam A', -137.25, 0, 144);
  builtUp('Back beam B', -165.25, 144, 146);
  builtUp('Main beam (yard half)', -MAIN, 0, 145, true);
  builtUp('Main beam (road half)', -MAIN, 145, 145, true);
  for (const [i, y] of [0, 69.25, 138.5].entries()) postAt(`Back beam A post ${i + 1}`, -140, y, BB, false, { notes: 'Owner intends to tie the new deck to the existing front posts. Shown independently supported until that connection is checked.' });
  for (const [i, y] of [146, 214, 278].entries()) postAt(`Back beam B post ${i + 1}`, -168, y, BB);
  const mainPosts = [0, 94.83, 189.67, 284.5].map((y, i) => postAt(`Main beam post ${i + 1}`, -MAIN - 2.75, y, BB, true));
  // two angled beams (owner sketch: 10'-4" at 45°)
  for (const [i, [a, b]] of ([[[-246, 77], [-333.68, -10.68]], [[-246, 213], [-333.68, 300.68]]] as [number, number][][]).entries()) {
    for (const side of ['left', 'right'] as const) {
      const id = piece(s, 'beam', '2x10', [0, 0, 0], 'x', 124, { ...N, asm: asm.beams, source: SRC_PLAN, name: `Angled beam ${i + 1} — ply ${side === 'left' ? 1 : 2}`, notes: 'Two beams marked 10\'-4" at 45° on the hand plan. End positions are estimated.' });
      s.run({ type: 'placeBetween', id, a: [a![0]!, a![1]!, 0], b: [b![0]!, b![1]!, 0], justify: side, lift: BB });
    }
    postAt(`Angled beam ${i + 1} end post`, b![0]! - 1, b![1]! + (i === 0 ? 0.5 : -6), BB);
    postAt(`Angled beam ${i + 1} mid post`, (a![0]! + b![0]!) / 2 - 2.75, (a![1]! + b![1]!) / 2 - 2.75, BB);
  }

  const F: PieceOpts = { ...N, asm: asm.framing };
  piece(s, 'rim', '2x10', [BACK_A - 1.5, 0, JB], 'y', JOG, { ...F, name: 'Back rim A' });
  piece(s, 'rim', '2x10', [BACK_B - 1.5, JOG, JB], 'y', WIDTH - JOG, { ...F, name: 'Back rim B' });
  const cutAtPool: string[] = [];
  cutAtPool.push(piece(s, 'rim', '2x10', [FAR, 0, JB], 'x', BACK_A - 1.5 - FAR, { ...F, name: 'Side rim (yard)' }));
  cutAtPool.push(piece(s, 'rim', '2x10', [FAR, WIDTH - 1.5, JB], 'x', BACK_B - 1.5 - FAR, { ...F, name: 'Side rim (road)' }));
  cutAtPool.push(piece(s, 'joist', '2x10', [FAR, JOG - 1.5, JB], 'x', BACK_A - 1.5 - FAR, { ...F, name: 'Joist at landing corner' }));
  const jA = piece(s, 'joist', '2x10', [FAR, 15.25, JB], 'x', BACK_A - 1.5 - FAR, { ...F, name: 'Joist A' });
  const arrA = s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [jA], count: 8, step: [0, 16, 0], name: 'Joists zone A @ 16" o.c. (spacing provisional)' } });
  const jB = piece(s, 'joist', '2x10', [FAR, 159.25, JB], 'x', BACK_B - 1.5 - FAR, { ...F, name: 'Joist B' });
  const arrB = s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [jB], count: 8, step: [0, 16, 0], name: 'Joists zone B @ 16" o.c. (spacing provisional)' } });
  cutAtPool.push(jA, jB, ...arrA.report.created, ...arrB.report.created);
  // each joist is cut individually where it meets the pool, so the row patterns are released first
  s.run({ type: 'deleteArray', id: arrA.report.createdRefs[0]!, keepCopies: true });
  s.run({ type: 'deleteArray', id: arrB.report.createdRefs[0]!, keepCopies: true });
  s.run({ type: 'trimToBoundary', ids: cutAtPool, refId: clr, keep: 'outside' });

  // ═════════ Main deck decking ═════════
  const D: PieceOpts = { ...N, asm: asm.decking, orient: 'flat', source: SRC_PLAN };
  const dA = piece(s, 'decking', '5/4x6', [BACK_A - 5.5, 0, JT], 'y', JOG, { ...D, name: 'Deck board (straight)' });
  const rowA = s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [dA], count: 40, step: [-5.625, 0, 0], name: 'Straight decking, zone A' } });
  s.run({ type: 'deleteArray', id: rowA.report.createdRefs[0]!, keepCopies: true });
  const boardsA = [dA, ...rowA.report.created];
  s.run({ type: 'trimToBoundary', ids: boardsA, refId: zoneA, keep: 'inside', deleteRemoved: true });
  s.run({ type: 'trimToBoundary', ids: boardsA.filter((id) => s.project.components[id]), refId: pool, keep: 'outside', deleteRemoved: true });
  const dB = s.add({ kind: 'decking', nominal: '5/4x6', name: 'Deck board (diagonal)', length: 216, position: [-505, 138, JT], orientation: 'flat', headingDeg: 45, assemblyId: asm.decking, verification: 'proposed', source: SRC_PLAN, notes: 'Hand plan shows 45° boards on the road side. Decking direction is still undecided.' });
  const rowB = s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [dB], count: 46, step: [5.625 * Math.SQRT2, 0, 0], name: 'Diagonal decking, zone B' } });
  s.run({ type: 'deleteArray', id: rowB.report.createdRefs[0]!, keepCopies: true });
  const boardsB = [dB, ...rowB.report.created];
  s.run({ type: 'trimToBoundary', ids: boardsB, refId: zoneB, keep: 'inside', deleteRemoved: true });
  s.run({ type: 'trimToBoundary', ids: boardsB.filter((id) => s.project.components[id]), refId: pool, keep: 'outside', deleteRemoved: true });

  // ═════════ Pool walkway: one section built by hand, then repeated around the pool ═════════
  const W: PieceOpts = { ...N, asm: asm.walkFrame, source: SRC_PROV, notes: 'No owner drawing shows the walkway structure. This framing is a provisional arrangement for discussion only.' };
  const fit = (id: string) => { s.run({ type: 'cutToReference', ids: [id], refId: radV, index: 0 }); s.run({ type: 'cutToReference', ids: [id], refId: radV, index: 1 }); };
  const rim = piece(s, 'rim', '2x10', [0, 0, 0], 'x', 60, { ...W, name: 'Walkway rim' });
  s.run({ type: 'placeBetween', id: rim, a: { refId: deckNgon, index: 0 }, b: { refId: deckNgon, index: 1 }, justify: 'left', lift: JB });
  fit(rim);
  const ringBeam = (['left', 'right'] as const).map((side, i) => {
    const id = piece(s, 'beam', '2x10', [0, 0, 0], 'x', 60, { ...W, asm: asm.walkFrame, layer: 'beams', name: `Walkway beam — ply ${i + 1}` });
    s.run({ type: 'placeBetween', id, a: { refId: beamNgon, index: 0 }, b: { refId: beamNgon, index: 1 }, justify: side, lift: BB });
    if (side === 'left') fit(id); // the outer ply keeps square ends (a small open wedge at each joint)
    return id;
  });
  const vr = R + 19, va = ROT * DEG;
  const v0: Vec3 = [CX + vr * Math.cos(va), CY + vr * Math.sin(va), 0];
  const wPost = piece(s, 'post', '6x6', [v0[0] - 2.75, v0[1] - 2.75, FT], 'z', BB - FT, { ...W, layer: 'posts', name: 'Walkway post' });
  s.run({ type: 'rotate', ids: [wPost], axis: 'z', angleDeg: ROT - 180 });
  s.run({ type: 'anchorTo', id: wPost, ref: { refId: beamNgon, index: 0 }, centered: true });
  const wFoot = s.add({ kind: 'footing', name: 'Walkway footing', stock: { shape: 'round', width: 12 }, length: 12, position: [v0[0] - 6, v0[1] - 6, FT - 12], layer: 'footings', assemblyId: asm.walkFrame, verification: 'unknown', source: SRC_PROV, notes: 'Footing size and depth are NOT designed.' });
  s.run({ type: 'anchorTo', id: wFoot, ref: { refId: beamNgon, index: 0 }, centered: true });
  const wJoists = [0, 1, 2, 3].map((i) => {
    const id = piece(s, 'joist', '2x10', [0, 0, 0], 'x', 36, { ...W, layer: 'framing', name: `Walkway joist ${i + 1}` });
    s.run({ type: 'placeBetween', id, a: { refId: radJ, index: 2 * i }, b: { refId: radJ, index: 2 * i + 1 }, justify: 'center', lift: JB });
    s.run({ type: 'cutToReference', ids: [id], refId: rimNgon, index: 0 });
    return id;
  });
  const frameArr = s.run({ type: 'createArray', array: { type: 'radial', sourceIds: [rim, ...ringBeam, wPost, wFoot, ...wJoists], count: SECTIONS, countFromRef: deckNgon, centerRef: pool, sweepDeg: 360, name: 'Walkway framing, repeated around pool' } });

  const WD: PieceOpts = { ...N, asm: asm.walkDeck, orient: 'flat', source: SRC_PROV };
  const wb0 = piece(s, 'decking', '5/4x6', [0, 0, 0], 'x', 60, { ...WD, name: 'Walkway board 1' });
  s.run({ type: 'placeBetween', id: wb0, a: { refId: deckNgon, index: 0 }, b: { refId: deckNgon, index: 1 }, justify: 'left', lift: JT });
  fit(wb0);
  const mid = (ROT + 180 / SECTIONS) * DEG;
  const boards = [wb0];
  for (let i = 1; i <= 6; i++) {
    const id = s.run({ type: 'duplicate', ids: [wb0], offset: [-Math.cos(mid) * 5.625 * i, -Math.sin(mid) * 5.625 * i, 0] }).report.created[0]!;
    s.run({ type: 'updateComponent', ids: [id], patch: { name: `Walkway board ${i + 1}` } });
    boards.push(id);
  }
  s.run({ type: 'trimToBoundary', ids: boards, refId: pool, keep: 'outside', deleteRemoved: true });
  const sectionBoards = Object.values(s.project.components).filter((c) => c.assemblyId === asm.walkDeck).map((c) => c.id);
  const deckArr = s.run({ type: 'createArray', array: { type: 'radial', sourceIds: sectionBoards, count: SECTIONS, countFromRef: deckNgon, centerRef: pool, sweepDeg: 360, name: 'Walkway decking, repeated around pool' } });

  // Where the walkway runs under / into the main deck, the main deck governs: remove walkway framing there and
  // trim walkway boards back to the main deck outline (ordinary delete + boundary trim).
  const inMain = (id: string, margin: number) => { const b = worldAabb(s.c(id)); return b.max[0] > FAR + margin && b.min[1] < WIDTH - margin && b.max[1] > margin; };
  const fullyInMain = (id: string) => { const b = worldAabb(s.c(id)); return b.min[0] >= FAR - 0.01 && b.min[1] >= -0.01 && b.max[1] <= WIDTH + 0.01; };
  s.run({ type: 'delete', ids: frameArr.report.created.filter((id) => inMain(id, 0.5)) });
  s.run({ type: 'delete', ids: deckArr.report.created.filter(fullyInMain) });
  const straddling = deckArr.report.created.filter((id) => s.project.components[id] && inMain(id, 0.25));
  s.run({ type: 'trimToBoundary', ids: straddling, refId: outline, keep: 'outside', deleteRemoved: true });

  // ═════════ New railings (back and both sides; the pool edge is left open — see register) ═════════
  const RL: PieceOpts = { ...N, asm: asm.rails, allow: true, notes: 'Rail to match existing: 2×4 rails, flat 5/4 cap, 3/4" black round aluminum balusters at 3-1/4" o.c., cap at 42" (owner).' };
  railBay('y', 5.5, 69.25, -122.75, DECK, RAIL, RL, 'Back rail A');
  railBay('y', 74.75, 138.5, -122.75, DECK, RAIL, RL, 'Back rail B');
  const yardX = [-348, -275.67, -203.33, -131];
  yardX.forEach((x, i) => piece(s, 'post', '6x6', [x, -5.5, JB], 'z', DECK + RAIL + POSTTOP - JB, { ...N, asm: asm.rails, layer: 'railing', name: `Yard-side rail post ${i + 1}`, allow: true, notes: 'Guard post fixed to the rim and blocked into the framing (owner). Connection not detailed. Decking must be notched around the post (notch not modeled).' }));
  for (let i = 0; i < 3; i++) railBay('x', yardX[i]! + 5.5, yardX[i + 1]!, -2.75, DECK, RAIL, RL, `Yard-side rail ${i + 1}`);
  const roadX = [-348, -286.83, -225.67, -164.5];
  roadX.forEach((x, i) => {
    const p = piece(s, 'post', '6x6', [x, WIDTH, FT], 'z', DECK + RAIL + POSTTOP - FT, { ...N, asm: asm.rails, layer: 'railing', name: `Road-side continuous post ${i + 1}`, allow: true, notes: 'Continuous 6×6 from footing to post top on the road side (owner). Decking must be notched around the post (notch not modeled).' });
    s.add({ kind: 'footing', name: `Road-side post ${i + 1} footing`, stock: { shape: 'round', width: 12 }, length: 12, position: [x - 3.25, WIDTH - 3.25, FT - 12], layer: 'footings', assemblyId: asm.posts, verification: 'unknown', source: SRC_PROV, notes: 'Footing size and depth are NOT designed.' });
    void p;
  });
  for (let i = 0; i < 3; i++) railBay('x', roadX[i]! + 5.5, roadX[i + 1]!, WIDTH + 2.75, DECK, RAIL, RL, `Road-side rail ${i + 1}`);
  piece(s, 'post', '6x6', [-159, 284.5, FT], 'z', DECK + RAIL + POSTTOP - FT, { ...N, asm: asm.rails, layer: 'railing', name: 'Back corner post (road side)' });
  railBay('y', 240, 284.5, -156.25, DECK, RAIL, RL, 'Back rail C');

  // ═════════ Measurement register ═════════
  const M = (name: string, value: number | null, status: Verification, source: string, notes: string, o: { unit?: 'length' | 'angle' | 'count'; critical?: boolean; bindings?: Binding[] } = {}) =>
    s.run({ type: 'addMeasurement', measurement: { name, value, unit: o.unit ?? 'length', status, source, notes, ...(o.critical ? { critical: true } : {}), bindings: o.bindings ?? [] } });
  M('Pool diameter (outside of wall)', 2 * R, 'unknown', 'Not stated anywhere in the source documents', 'Never given. "12 by 20" was a guess; a 24\'-2" line on the plan may be the deck width. 24 ft is a placeholder. MEASURE THE POOL.', { critical: true, bindings: [{ target: 'reference', id: pool, field: 'radius', scale: 0.5 }, { target: 'component', id: poolWall, field: 'stock.width' }, { target: 'component', id: water, field: 'stock.width', offset: -2 }] });
  M('Pool centre — distance out from house wall', -CX, 'estimated', 'Inferred from "10\'-9\\" to the pool" + assumed diameter', 'Derived, not measured. Depends on the unknown pool diameter.', { critical: true, bindings: [{ target: 'reference', id: pool, field: 'center.0', scale: -1 }] });
  M('Pool centre — distance along wall from yard-side edge of upper deck', CY, 'estimated', 'Inferred from the hand plan', 'Pool is "directly out from the existing deck" (owner). Exact offset not measured.', { critical: true, bindings: [{ target: 'reference', id: pool, field: 'center.1' }] });
  M('Pool wall height above grade', 40, 'conflicting', 'Owner: "at least 3 ft"; photo estimate about 4 ft; sketch heights 27"–48" around the rim', 'Grade falls away around the pool. One height cannot be right everywhere. Measure at several points.', { critical: true, bindings: [{ target: 'component', id: poolWall, field: 'stock.length' }, { target: 'component', id: water, field: 'stock.length', offset: -4 }] });
  M('Pool walkway width', 36, 'owner-specified', SRC_OWNER, 'Owner: "three foot around … all the way around the pool". A complete 360° walkway is the confirmed intent. Later sketches crop the pool and show only the house side.', { bindings: [{ target: 'reference', id: walk, field: 'distance' }, { target: 'reference', id: rimIn, field: 'distance', offset: -1.5 }] });
  M('Walkway sections around pool', SECTIONS, 'proposed', SRC_PROV, 'Number of straight framing sections around the round pool. Not specified by the owner.', { unit: 'count', bindings: [{ target: 'reference', id: deckNgon, field: 'sides' }, { target: 'reference', id: rimNgon, field: 'sides' }, { target: 'reference', id: beamNgon, field: 'sides' }, { target: 'reference', id: radV, field: 'count' }, { target: 'reference', id: radJ, field: 'count', scale: 4 }] });
  M('Framing clearance to pool wall', 2, 'unknown', SRC_PROV, 'Manufacturer clearance and service access are not known. Deck loads must not bear on the pool wall or coping.', { critical: true, bindings: [{ target: 'reference', id: clr, field: 'distance' }, { target: 'reference', id: pool, field: 'clearance' }] });
  M('Main beam line — distance out from house wall', MAIN, 'conflicting', 'Owner: beam 10\'-9" out from the existing deck front (= 20\'-9" from the wall)', 'Shown 6" closer to the house than stated so the beam clears the assumed pool position. Resolve once the pool is measured.', { bindings: beamBindings });
  M('Existing upper deck width', 144, 'owner-specified', SRC_OWNER, 'Approximately 12 ft.');
  M('Existing upper deck projection', 120, 'conflicting', 'Owner: 10 ft; hand plan marks "12?"', 'Verify.');
  M('Existing upper deck height above grade', UPPER, 'estimated', SRC_OWNER, 'Approximately 8 ft.');
  M('Existing landing width', 96, 'owner-specified', SRC_OWNER, 'Approximately 8 ft.');
  M('Existing landing height above grade', LANDING, 'estimated', SRC_OWNER, 'Approximately 4 ft. Used as the working datum.');
  M('Step down from landing to new deck', STEP, 'conflicting', 'Owner: "one step down"; photo markup circles 18"; sketch heights imply 14"–18"', 'A 7-1/4" rise is only an assumption. If the real drop is 14"–18" more than one riser is needed.', { critical: true });
  M('New deck surface above grade (at house side)', DECK, 'estimated', 'Derived: landing height minus one step', '"Level with the pool rim" (owner). Depends on unverified heights.', { critical: true });
  M('New deck width along house', WIDTH, 'conflicting', '20 ft (owner, Nov); 22 ft (homeowner sketch); 24\'-2" (scaled plan, latest: 12\' + 8\' + 4\'-2")', 'Latest plan value shown.');
  M('New deck projection', null, 'conflicting', '13 ft and 14 ft both discussed; 10\'-9" to the beam', 'Not resolved. The model runs the deck to the pool.');
  M('Joist spacing', 16, 'proposed', SRC_PROV, 'Not set by the owner. Diagonal 5/4 decking usually needs closer spacing — check before building.');
  M('Railing height to top of cap', RAIL, 'owner-specified', SRC_OWNER, '42". Post tops 4" above the cap.');
  M('Baluster spacing on centre', 3.25, 'owner-specified', SRC_OWNER, '3/4" black round aluminum balusters at 3-1/4" o.c.');
  M('House wall length', 360, 'estimated', 'Sketch marks 30 ft across the gable', 'End points not verified.');
  M('Grade elevation at each footing', null, 'unknown', 'No survey exists', 'Ground "sweeps away" behind the pool (owner). The model shows flat ground.', { critical: true });
  M('Pool coping / top rail elevation', null, 'unknown', 'Not measured', 'Needed to set the deck height.', { critical: true });
  M('Footing size and depth', null, 'unknown', 'Not designed', 'Depends on loads, soil and local frost depth. Requires design.', { critical: true });
  M('Existing post, beam and ledger locations', null, 'unknown', 'Photos only', 'Needed before tying new framing to the existing deck.', { critical: true });
  M('Guard at pool edge and walkway outer edge', null, 'unknown', 'Owner (24 Nov): leave out the rail around the pool, two short returns only', 'UNRESOLVED SAFETY ITEM: the model shows NO guard on the pool edge or the outer edge of the walkway, which is about 3–4 ft above grade. Pool barrier, guard and gate requirements must be checked with the local authority. The two 18" returns are not modeled.', { critical: true });
  M('Back rail under the upper deck vs existing knee braces', null, 'unknown', 'Found while modeling', 'With the brace positions estimated from photos, a 42" rail between the existing posts runs into the knee braces. The rail would have to be fitted around them or the detail changed. Check on site.', { critical: true });
  void mainPosts;

  s.run({ type: 'saveCamera', camera: { name: 'Presentation', position: [-700, -330, 330], target: [-250, 150, 40], ortho: false } });
  return s;
}

/** Quick integrity facts used by tests and the status document. */
export function deckFacts(p: Project) {
  const comps = Object.values(p.components);
  const bad = comps.filter((c) => evaluate(c.stock, c.ops).errors.length > 0);
  return { components: comps.length, machined: comps.filter((c) => c.ops.length > 0).length, invalid: bad.map((c) => c.name) };
}
