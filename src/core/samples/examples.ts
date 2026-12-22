/** Two small example projects, each a script of ordinary commands (they mirror acceptance demonstrations A and B). */
import { Script } from './script';

/** Unconventional woodworking cuts on ordinary boards. */
export function buildCarpentryExample(): Script {
  const s = new Script('Example — woodworking cuts', 'Boards with miter, bevel, compound, notch, rip and drilled-hole operations. Select a board and open its cut history.');
  // 1. a 2×10 at an exact fractional length with a miter at each end and a notch
  const a = s.add({ kind: 'lumber', nominal: '2x10', length: 99.625, name: '2×10 — mitered both ends, notched', position: [0, 0, 0], orientation: 'flat' });
  s.run({ type: 'addOp', ids: [a], op: { type: 'crosscut', end: 'start', at: 0, miter: 30, bevel: 0, measuredAt: 'long' } });
  s.run({ type: 'addOp', ids: [a], op: { type: 'crosscut', end: 'end', at: 99.625, miter: 22.5, bevel: 0, measuredAt: 'long' } });
  s.run({ type: 'addOp', ids: [a], op: { type: 'notch', face: 'back', at: 40, length: 5.5, depth: 3.5 } });
  // 2. an independent copy, changed on its own
  const b = s.run({ type: 'duplicate', ids: [a], offset: [0, 18, 0] }).report.created[0]!;
  s.run({ type: 'updateComponent', ids: [b], patch: { name: '2×10 copy — changed independently' }, stock: { length: 84 } });
  s.run({ type: 'updateOp', id: b, opId: s.c(b).ops[1]!.id, patch: { at: 84, miter: 45 } });
  // 3. compound miter + bevel on a 2×6
  const c = s.add({ kind: 'lumber', nominal: '2x6', length: 72, name: '2×6 — compound cut 30° miter / 20° bevel', position: [0, 36, 0], orientation: 'flat' });
  s.run({ type: 'addOp', ids: [c], op: { type: 'crosscut', end: 'end', at: 72, miter: 30, bevel: 20, measuredAt: 'long' } });
  s.run({ type: 'addOp', ids: [c], op: { type: 'crosscut', end: 'start', at: 0, miter: 0, bevel: 45, measuredAt: 'long' } });
  // 4. a 6×6 post notched to receive a beam, with a through bolt hole
  const d = s.add({ kind: 'post', nominal: '6x6', length: 48, name: '6×6 post — beam seat notch and bolt hole', position: [0, 52, 0], orientation: 'flat' });
  s.run({ type: 'addOp', ids: [d], op: { type: 'notch', face: 'top', at: 38.75, length: 9.25, depth: 3 } });
  s.run({ type: 'addOp', ids: [d], op: { type: 'hole', face: 'top', at: 43.375, offset: 2.75, diameter: 0.5 } });
  // 5. bevelled rip and a half-lap
  const e = s.add({ kind: 'lumber', nominal: '2x8', length: 60, name: '2×8 — ripped to 6" with a 15° bevel', position: [0, 66, 0], orientation: 'flat' });
  s.run({ type: 'addOp', ids: [e], op: { type: 'rip', axis: 'width', keep: 6, from: 'near', bevel: 15 } });
  const f = s.add({ kind: 'lumber', nominal: '4x4', length: 48, name: '4×4 — half-lap at the end and a centre dado', position: [0, 80, 0], orientation: 'flat' });
  s.run({ type: 'addOp', ids: [f], op: { type: 'notch', face: 'top', at: 0, length: 3.5, depth: 1.75 } });
  s.run({ type: 'addOp', ids: [f], op: { type: 'notch', face: 'top', at: 22.25, length: 3.5, depth: 1 } });
  s.run({ type: 'group', ids: [a, b, c, d, e, f], name: 'Cut examples' });
  return s;
}

/** A circular walkway: circle → 36" offset → segmented perimeter → fitted beam → radial copies → trimmed decking. */
export function buildCircularExample(): Script {
  const s = new Script('Example — circular walkway', 'A 12-section walkway around an 18 ft circle. Change the circle diameter or the number of sections and the layout follows.');
  const circle = s.ref({ type: 'circle', center: [0, 0, 0], radius: 108, name: 'Inner circle (18 ft)' });
  const outer = s.ref({ type: 'offset', sourceId: circle, distance: 36, name: 'Outside edge (36" offset)' });
  const ngon = s.ref({ type: 'ngon', sourceId: outer, center: [0, 0, 0], radius: 0, sides: 12, fit: 'corners', rotationDeg: 0, name: 'Perimeter (12 sections)' });
  const radial = s.ref({ type: 'radial', sourceId: circle, outerId: ngon, count: 12, startDeg: 0, name: 'Section lines' });
  const beam = s.add({ kind: 'beam', nominal: '2x8', length: 80, name: 'Perimeter beam' });
  s.run({ type: 'placeBetween', id: beam, a: { refId: ngon, index: 0 }, b: { refId: ngon, index: 1 }, justify: 'left', lift: 0 });
  s.run({ type: 'cutToReference', ids: [beam], refId: radial, index: 0 });
  s.run({ type: 'cutToReference', ids: [beam], refId: radial, index: 1 });
  s.run({ type: 'createArray', array: { type: 'radial', sourceIds: [beam], count: 12, countFromRef: ngon, centerRef: circle, sweepDeg: 360, name: 'Perimeter beams' } });
  // decking boards laid straight across one side, then trimmed to the circle and the perimeter
  const board = s.add({ kind: 'decking', nominal: '5/4x6', length: 120, name: 'Deck board', position: [96, -60, 7.25], orientation: 'flat', headingDeg: 90 });
  const row = s.run({ type: 'createArray', array: { type: 'linear', sourceIds: [board], count: 9, step: [5.625, 0, 0], name: 'Deck boards' } });
  s.run({ type: 'deleteArray', id: row.report.createdRefs[0]!, keepCopies: true });
  const boards = [board, ...row.report.created];
  s.run({ type: 'trimToBoundary', ids: boards, refId: circle, keep: 'outside', deleteRemoved: true });
  s.run({ type: 'trimToBoundary', ids: boards.filter((id) => s.project.components[id]), refId: ngon, keep: 'inside', deleteRemoved: true });
  s.run({ type: 'addMeasurement', measurement: { name: 'Circle diameter', value: 216, unit: 'length', source: 'Example', status: 'proposed', notes: 'Change this and the walkway follows.', bindings: [{ target: 'reference', id: circle, field: 'radius', scale: 0.5 }] } });
  s.run({ type: 'addMeasurement', measurement: { name: 'Number of sections', value: 12, unit: 'count', source: 'Example', status: 'proposed', bindings: [{ target: 'reference', id: ngon, field: 'sides' }, { target: 'reference', id: radial, field: 'count' }] } });
  return s;
}
