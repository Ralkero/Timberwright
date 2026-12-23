import { emptyPractice } from '../practice';
import { evaluate, kernelReady } from '../../core/geometry/solid';
import { toWorld } from '../../core/math';
import type { Component, Reference } from '../../core/model/types';
import type { Ctx, Lesson, Need } from '../types';
import type { StepLabel } from '../../annotate/types';
import type { Fix, Guidance } from '../../assist/types';
import { useApp } from '../../state/store';
import { resolveRef } from '../../core/geometry/reference';
import { PM, PTS, U, accept, acceptReview, arrayCentre, arrays, attempts, attr, choose, cut, held, info, leftovers, near, openTool, panels, pickRefPoint, press, quote, refName, refPoint, refs, selectTool, typeIn, viewIs } from './kit';

type R<T extends Reference['type']> = Extract<Reference, { type: T }>;
// The layout this lesson builds. Each of these is the object the learner was CREDITED for in its own step (its id
// is kept in the lesson memo by `accept`), never "the first circle in the project": an abandoned attempt that is
// still in the drawing must not be mistaken for the real thing.
const all = <T extends Reference['type']>(c: Ctx, type: T) => refs(c, type) as R<T>[];
const circle = (c: Ctx) => held(c, 'ref.pool', all(c, 'circle'));
const edge = (c: Ctx) => held(c, 'ref.edge', all(c, 'offset'));
const ring = (c: Ctx) => held(c, 'ref.ring', all(c, 'ngon'));
const spokes = (c: Ctx) => held(c, 'ref.spokes', all(c, 'radial'));
const okCircle = (k: R<'circle'>) => near(k.radius, 108, 1e-6);
const okEdge = (c: Ctx) => (o: R<'offset'>) => o.sourceId === circle(c)?.id && near(o.distance, 36, 1e-6);
const okRing = (c: Ctx) => (n: R<'ngon'>) => n.sourceId === edge(c)?.id && n.sides === 12 && n.fit === 'corners';
/** The lines as actually drawn: twelve, each from the pool wall out to a corner of the ring. */
function spokesMeetCorners(c: Ctx, s: R<'radial'>): boolean {
  const k = circle(c), r = ring(c); if (!k || !r) return false;
  const g = resolveRef(c.project, s.id), poly = resolveRef(c.project, r.id), pool = resolveRef(c.project, k.id);
  if (g.kind !== 'segments' || poly.kind !== 'polygon' || pool.kind !== 'circle' || g.segments.length !== 12) return false;
  return g.segments.every(([a, b]) => near(Math.hypot(a[0] - pool.center[0], a[1] - pool.center[1]), pool.radius, 1e-6) && poly.points.some((p) => Math.hypot(p[0] - b[0], p[1] - b[1]) < 1e-6));
}
const okSpokes = (c: Ctx) => (s: R<'radial'>) => s.count === 12 && s.sourceId === circle(c)?.id && s.outerId === ring(c)?.id && spokesMeetCorners(c, s);
/** Left-overs from this step, said once the step is done. */
const stale = (c: Ctx, key: string, type: Reference['type'], what: string) => { const l = leftovers(c, key, all(c, type)); return l.length ? `${l.length === 1 ? 'An earlier attempt' : 'Earlier attempts'} (${quote(l.map((x) => x.name))}) ${l.length === 1 ? 'is' : 'are'} still in the layout. The lesson uses “${refName(c, c.memo[key] as string)}” as ${what} and ignores ${l.length === 1 ? 'it' : 'them'}. Reset Step clears ${l.length === 1 ? 'it' : 'them'} away.` : null; };
const last = <T,>(l: T[]): T | undefined => l[l.length - 1];
/** What the Radial lines form holds right now (null when it is not open). */
const radialForm = (c: Ctx) => (c.app.tool === 'ref-radial' && c.text('ref-count') !== null ? { source: c.text('ref-source') ?? '', outer: c.text('ref-outer') ?? '', count: (c.text('ref-count') ?? '').trim() } : null);
const radialFormOk = (c: Ctx) => { const f = radialForm(c), k = circle(c), r = ring(c); return !!f && !!k && !!r && f.source === k.id && f.outer === r.id && f.count === '12'; };
/** Twelve rims: the fitted one and eleven copies of it, swung a full turn around the pool centre. */
const okRimPattern = (c: Ctx) => (a: ReturnType<typeof arrays>[number]) => {
  const r = rim(c), k = circle(c), at = arrayCentre(c, a), pool = k ? resolveRef(c.project, k.id) : null;
  return !!r && a.count === 12 && a.sourceIds.includes(r.id) && near(a.sweepDeg ?? 360, 360, 1e-6) && !!at && pool?.kind === 'circle' && Math.hypot(at[0] - pool.center[0], at[1] - pool.center[1]) < 1e-6
    && c.pieces((p) => p.generatedBy?.arrayId === a.id && p.kind === 'rim').length === 11;
};
const rims = (c: Ctx) => c.pieces((p) => p.kind === 'rim' && !p.generatedBy);
const rim = (c: Ctx) => held(c, 'piece.rim', rims(c)) ?? c.project.components[c.memo.rim as string] ?? rims(c)[0];
const boards = (c: Ctx) => c.pieces((p) => p.kind === 'decking');
const okBoard = (p: Component) => p.kind === 'decking' && near(p.stock.length, 120, 1e-6) && near(p.placement.position[0], 96, 1e-6) && near(p.placement.position[1], -60, 1e-6) && near(p.placement.position[2], 7.25, 1e-6);
/** The deck board the learner placed (and was credited for); the row is copied from this one. */
const firstBoard = (c: Ctx) => held(c, 'piece.board', boards(c)) ?? boards(c).find(okBoard) ?? boards(c)[0];
// what these exercises go on needing after they open (see needs.ts)
const NEED_RIM: Need = { pieces: (c) => { const r = (c.memo['piece.rim'] ?? c.memo.rim ?? rim(c)?.id) as string | undefined; return r ? [r] : []; }, what: 'the rim joist you placed earlier in this lesson', noun: 'Rim Joist' };
const NEED_BOARDS: Need = { pieces: (c) => boards(c).map((p) => p.id), what: 'all of the deck boards', title: 'Select the deck boards first.', why: 'The trim is made on every board that is selected.', then: 'Press Select Boards, or use Parts → type deck → Select all found.', noun: 'Boards', extra: 'The others would be trimmed as well.' };
/**
 * From here on the lesson counts on the first rim following the layout. Moving, turning or re-sizing it by hand unties
 * it — which is quite right, but then a bigger pool cannot take it along. Said at once, not eleven steps later.
 */
function rimFollows(c: Ctx): Guidance | null {
  const r = rim(c), g = ring(c); if (!r || !g || corners(c).length < 2) return null;
  const own = new Set([g.id, edge(c)?.id, spokes(c)?.id]);
  if (r.between && own.has(r.between.a.refId) && own.has(r.between.b.refId)) return null;
  const last = c.app.history.past[c.app.history.past.length - 1], undoable = !!last?.components[r.id]?.between;
  const unlock: Fix[] = r.locked ? [{ do: 'unlock', ids: [r.id], label: 'Unlock it' }] : [];
  return {
    id: 'tut:loose', severity: 'block', title: `${quote([r.name])} no longer follows the layout.`, pieces: [r.id],
    text: `It was moved or changed by hand after you fitted it between the two corners, so it will stay as it is when the pool changes size. ${r.locked ? 'It is locked as well. Unlock it, then fit' : 'Fit'} it again to tie it back to the layout; its cuts are kept.`,
    fixes: [...(undoable ? [{ do: 'undo', label: 'Undo the last change' } as const] : []), ...(unlock.length ? unlock : [refit(c, r, g.id)])],
  };
}
const refit = (_c: Ctx, r: Component, ringId: string): Extract<Fix, { do: 'command' }> => ({ do: 'command', label: 'Fit It Again', cmd: { type: 'placeBetween', id: r.id, a: { refId: ringId, index: 0 }, b: { refId: ringId, index: 1 }, justify: 'center', lift: 0 } });
/** The same for the change of pool size itself, which also needs the rim to be there and free to change. */
function rimCanFollow(c: Ctx): Guidance | null {
  const r = rim(c), last = c.app.history.past[c.app.history.past.length - 1];
  if (!r) { const back = Object.values(last?.components ?? {}).some((p) => p.kind === 'rim' && !p.generatedBy); return { id: 'tut:deleted', severity: 'block', title: 'The rim joist is no longer in the project.', text: back ? 'This step shows how it follows the pool. The last change took it away, so Undo brings it back.' : 'This step shows how it follows the pool. Press Undo until it is back, or Skip Step to go on without it.', fixes: back ? [{ do: 'undo', label: 'Undo the last change' }] : [] }; }
  const loose = rimFollows(c); if (loose) return loose;
  return r.locked ? { id: 'tut:locked', severity: 'block', title: `${quote([r.name])} is locked.`, text: 'A locked piece stays as it is when the layout changes, and this step is about it following the pool. Unlock it first.', fixes: [{ do: 'unlock', ids: [r.id], label: 'Unlock it' }], pieces: [r.id] } : null;
}
/** Is the first rim exactly as long as its side of the ring is now? */
const rimFits = (c: Ctx) => { const r = rim(c), p = corners(c); return !!r && p.length === 2 && near(r.stock.length, Math.hypot(p[1]![0] - p[0]![0], p[1]![1] - p[0]![1]), 0.01); };
/** Closest any part of the finished piece comes to the pool centre (from the true cut solid). */
function innerRadius(p: Component): number {
  const g = kernelReady() ? evaluate(p.stock, p.ops) : null;
  const L = p.stock.length, W = p.stock.width, T = p.stock.thickness;
  const P = g?.mesh ? g.mesh.positions : [0, 0, 0, L, 0, 0, 0, W, 0, L, W, 0, 0, 0, T, L, 0, T, 0, W, T, L, W, T];
  let lo = Infinity;
  for (let i = 0; i < P.length; i += 3) { const w = toWorld(p.placement, [P[i]!, P[i + 1]!, P[i + 2]!]); lo = Math.min(lo, Math.hypot(w[0], w[1])); }
  return lo;
}
/** Names for the layout, looked up from what the learner has drawn (never fixed ids or coordinates). */
const some = (list: (StepLabel | null | undefined | false)[]): StepLabel[] => list.filter((x): x is StepLabel => !!x);
const L = {
  pool: (c: Ctx, more: Partial<StepLabel> = {}): StepLabel | null => { const k = circle(c); return k ? { geo: { ref: k.id }, note: 'Pool wall (outside face)', role: 'primary', bias: 0.62, ...more } : null; },
  centre: (c: Ctx): StepLabel | null => { const k = circle(c); return k ? { geo: { refCenter: k.id }, label: 'Pool centre', note: 'Everything is struck from here', role: 'guide', priority: 4 } : null; },
  edge: (c: Ctx, more: Partial<StepLabel> = {}): StepLabel | null => { const e = edge(c); return e ? { geo: { ref: e.id }, note: 'Outside edge of the walkway (round)', role: 'secondary', bias: 0.05, ...more } : null; },
  ring: (c: Ctx, more: Partial<StepLabel> = {}): StepLabel | null => { const r = ring(c); return r ? { geo: { ref: r.id }, note: '12 straight sections on the outside edge', role: 'secondary', bias: 0.3, ...more } : null; },
  spokes: (c: Ctx, more: Partial<StepLabel> = {}): StepLabel | null => { const s = spokes(c); return s ? { geo: { ref: s.id }, note: 'Section lines — where the rims meet', role: 'guide', bias: 0.8, ...more } : null; },
  line: (c: Ctx, index: number, more: Partial<StepLabel> = {}): StepLabel | null => { const s = spokes(c); return s ? { geo: { ref: s.id, index }, label: `Section line ${index + 1}`, role: 'guide', ...more } : null; },
};
const hasOp = (p: Component, refId?: string) => !!refId && p.ops.some((o) => o.enabled && 'ref' in o && o.ref?.refId === refId);
const corners = (c: Ctx) => { const r = ring(c); if (!r) return []; const a = refPoint(c, r.id, 0), b = refPoint(c, r.id, 1); return a && b ? [a, b] : []; };
const layoutOpen = (c: Ctx) => { panels(c); if (c.app.ribbon !== 'Layout') c.app.set({ ribbon: 'Layout' }); };
const layoutPage = () => { if (attr('left-tab-layout', 'aria-selected') !== 'true') void press('left-tab-layout'); };
const selRim = (c: Ctx) => { const r = rim(c); if (r && !(c.app.selection.length === 1 && c.app.selection[0] === r.id)) c.app.select([r.id]); };
const selBoards = (c: Ctx) => { const ids = boards(c).map((p) => p.id); if (ids.length && c.app.selection.length !== ids.length) c.app.select(ids); };

export const lesson8: Lesson = {
  id: 'pool-walkway', number: 8, title: 'A walkway around a round pool', minutes: '12–15 min',
  blurb: 'Lay out a pool circle and a 3 ft walkway, frame the curve with straight sections, repeat them around, and trim decking to the pool.',
  setup: emptyPractice('Practice — pool walkway'),
  limits: [
    'Lumber is straight. A curve is framed as a ring of straight sections; Timberwright does not bend boards or draw curved rims.',
    'This lesson frames the outside rim and decks one stretch of the walkway. A full walkway (inner rim, joists, beam, posts, all the decking) is built the same way, section by section — see the Kristen’s Deck example.',
    'Decking is laid as a straight row and trimmed. There is no tool that fans boards around the pool or fills a ring automatically.',
    'Boards trimmed by hand stop following their row pattern and are flagged as hand-edited.',
    'A trim is only recorded on boards the boundary actually crosses. If the boundary later grows to reach other boards, they are not trimmed automatically — trim again, as the last exercise shows.',
    'Curved trims are true to within 0.005". Nothing here checks spans, loads, footings or code — and nothing may bear on the pool wall.',
  ],
  steps: [
    info('intro', 'Straight lumber around a curve', 'A round pool, a 3 ft walkway around it. The method is the one used on site: strike the circles, divide the ring into equal sections, cut one section to fit, and repeat it.', undefined, { place: 'center' }),
    { id: 'overhead', kind: 'view', title: 'Look straight down', body: 'Layout is struck on the ground, so it is easiest to read as a plan. Start by looking straight down.', action: 'Click **View → Overhead**.', target: [U('view-overhead'), U('tab-view')], place: 'bottom', require: selectTool,
      done: (c) => viewIs(c, 'overhead'), showMe: async (c) => { if (c.app.ribbon !== 'View') await press('tab-view'); await press('view-overhead'); } },
    { id: 'circle', labels: (c) => some([L.pool(c)]), frame: 'keep', kind: 'build', title: 'Strike the pool circle', body: 'The pool is 18 ft across, measured to the **outside** of its wall.', action: "Click **Layout → Circle**. Type **18'** in **Diameter**, press **Enter**, then **Add to layout**.", target: [U('ref-add'), U('ref-diameter'), U('tool-ref-circle'), U('tab-layout')], place: 'left',
      done: (c) => !!accept(c, 'ref.pool', all(c, 'circle'), okCircle),
      wrong: (c) => { const k = last(attempts(c, all(c, 'circle'))); return k ? `“${k.name}” is ${Number((k.radius * 2 / 12).toFixed(2))} ft across, not 18 ft. Press Undo, type 18' in Diameter, press Enter and add it again.` : null; },
      coach: (c) => stale(c, 'ref.pool', 'circle', 'the pool circle'),
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-circle'); await typeIn('ref-diameter', "18'"); await press('ref-add'); } },
    { id: 'offset', labels: (c) => some([L.pool(c, { as: 'Offset from', choose: 'ref-source', note: 'Pool wall — the walkway is measured out from this' }), L.edge(c, { note: "New outside edge of the walkway, 3' out" })]), frame: 'keep', kind: 'build', title: 'The outside edge of the walkway', body: 'An **offset** is a second circle a set distance outside the first. It stays tied to the pool circle.', action: "Click **Offset**. Under **Offset from** choose your circle, type **3'** in **Distance**, then **Add to layout**.", target: [U('ref-add'), U('ref-source'), U('ref-distance'), U('tool-ref-offset')], place: 'left', require: layoutOpen,
      done: (c) => !!accept(c, 'ref.edge', all(c, 'offset'), okEdge(c)),
      wrong: (c) => { const o = last(attempts(c, all(c, 'offset'))); if (!o) return null; if (o.sourceId !== circle(c)?.id) return `“${o.name}” is offset from ${refName(c, o.sourceId)}, not from your pool circle. Press Undo and choose ${refName(c, circle(c)?.id)} under “Offset from”.`; return `“${o.name}” is offset from the right circle, but by ${Number((o.distance / 12).toFixed(3))} ft. This exercise needs 3 ft outward. Press Undo, type 3' in Distance and add it again.`; },
      coach: (c) => stale(c, 'ref.edge', 'offset', 'the walkway edge'),
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-offset'); const k = circle(c); if (k) await choose('ref-source', k.id); await typeIn('ref-distance', "3'"); await press('ref-add'); } },
    { id: 'ring', labels: (c) => some([L.edge(c, { as: 'Around circle', choose: 'ref-source', note: 'Outside edge of the walkway — the ring follows this' }), L.pool(c, { role: 'candidate', note: 'Pool wall — not this one' }), L.ring(c)]), frame: 'keep', kind: 'build', title: 'Divide it into 12 straight sections', body: 'Straight rims cannot follow a curve, so the outside edge becomes a ring of equal straight sides.', action: 'Click **Regular polygon**. Set **Around circle** to your offset, **Sides 12**, and **Fit** to **Corners touch the circle**. Then **Add to layout**.', target: [U('ref-add'), U('ref-source'), U('ref-sides'), U('ref-fit'), U('tool-ref-ngon')], place: 'left', require: layoutOpen,
      done: (c) => !!accept(c, 'ref.ring', all(c, 'ngon'), okRing(c)),
      wrong: (c) => { const n = last(attempts(c, all(c, 'ngon'))); if (!n) return null; if (n.sourceId !== edge(c)?.id) return `“${n.name}” ${n.sourceId ? `follows ${refName(c, n.sourceId)}` : 'has its own centre and radius'}, not the walkway edge. Press Undo and choose ${refName(c, edge(c)?.id)} under “Around circle”.`; const bad = [n.sides !== 12 ? `it has ${n.sides} sides, not 12` : '', n.fit !== 'corners' ? 'its flats (not its corners) touch the circle' : ''].filter(Boolean).join(' and '); return `“${n.name}” follows the right circle, but ${bad}. Press Undo, correct that and add it again.`; },
      coach: (c) => stale(c, 'ref.ring', 'ngon', 'the 12-sided ring'),
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-ngon'); const e = edge(c); if (e) await choose('ref-source', e.id); await typeIn('ref-sides', '12'); await choose('ref-fit', 'corners'); await press('ref-add'); } },
    { id: 'radial', labels: (c) => some([L.pool(c, { as: 'Inner circle', choose: 'ref-source', note: 'Pool wall — section lines start here' }), L.ring(c, { as: 'Outer circle', choose: 'ref-outer', note: '12-sided ring — section lines end at its corners' }), L.edge(c, { role: 'candidate', note: 'Round walkway edge — not used in this step' }), L.spokes(c)]), frame: 'keep', kind: 'build', title: 'Section lines', body: 'Lines from the pool wall out to each corner of the ring mark where the sections meet — and give the angle for the end cuts.', action: 'Click **Radial lines**. **Inner circle**: your pool circle. **Outer circle**: the 12-sided ring. **How many: 12**. Then **Add to layout**.', target: [U('ref-add'), U('ref-source'), U('ref-outer'), U('ref-count'), U('tool-ref-radial')], place: 'left', require: layoutOpen,
      done: (c) => !!accept(c, 'ref.spokes', all(c, 'radial'), okSpokes(c)),
      // judged on the most recent lines added in THIS step; each requirement is named separately
      wrong: (c) => {
        const s = last(attempts(c, all(c, 'radial'))); if (!s) return null;
        const k = circle(c), r = ring(c);
        const bad = [
          s.sourceId !== k?.id ? `its inner circle is ${refName(c, s.sourceId)} — it should be ${refName(c, k?.id)}` : '',
          s.outerId !== r?.id ? `its outer circle is ${s.outerId ? refName(c, s.outerId) : 'not set'} — it should be ${refName(c, r?.id)}` : '',
          s.count !== 12 ? `it has ${s.count} lines — this exercise needs 12` : '',
        ].filter(Boolean);
        if (!bad.length && !spokesMeetCorners(c, s)) bad.push('its lines do not land on the corners of the ring — set “First one at” to 0°');
        const good = [s.sourceId === k?.id ? 'inner circle' : '', s.outerId === r?.id ? 'outer circle' : '', s.count === 12 ? 'count' : ''].filter(Boolean);
        const fix = radialFormOk(c) ? 'The settings in the form are now correct: press Undo to take those lines away, then click Add to layout.' : 'Press Undo, correct that setting and click Add to layout.';
        return `“${s.name}” was added${good.length ? ` with the right ${good.join(' and ')}, but` : ', but'} ${bad.join('; and ')}. ${fix}`;
      },
      // correct settings are not yet section lines: say so, and say when left-overs remain
      coach: (c) => { if (spokes(c)) return stale(c, 'ref.spokes', 'radial', 'the section lines'); return radialFormOk(c) ? 'Your settings are correct. Click Add to layout to create the section lines.' : null; },
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-radial'); const k = circle(c), r = ring(c); if (k) await choose('ref-source', k.id); if (r) await choose('ref-outer', r.id); await typeIn('ref-count', '12'); await press('ref-add'); } },
    { id: 'rim', kind: 'build', title: 'One rim board', body: 'Now lumber. Put one rim joist on the bench — anywhere; it gets fitted next.', action: 'Click **Build → Rim joist**, then **Place rim joist**.', target: [U('add-place'), U('tool-add-rim'), U('tab-build')], place: 'left',
      done: (c) => !!accept(c, 'piece.rim', rims(c), () => true),
      showMe: async (c) => { await openTool(c, 'Build', 'add-rim'); await press('add-place'); } },
    { id: 'between', labels: (c) => { const p = corners(c); return some([p[0] && { geo: { point: p[0] }, label: 'Corner 1', note: 'Pick this as the First point', role: 'requested', pick: true, n: 1, priority: 10 }, p[1] && { geo: { point: p[1] }, label: 'Corner 2', note: 'Pick this as the Second point', role: 'requested', pick: true, n: 2, priority: 10 }, L.ring(c, { note: 'The rim runs along one side of this ring', role: 'candidate', quiet: true }), L.line(c, 0, { quiet: true }), L.line(c, 1, { quiet: true })]); }, frame: 'keep', kind: 'build', title: 'Fit it to one section', body: '**Fit between** turns the board and sets its length to run exactly between two layout points — and keeps it tied to them.', action: 'Click **Modify → Fit between**. Click **First point…** then corner **1**; **Second point…** then corner **2**. Then **Fit between**.', target: [PTS(corners), U('between-apply'), U('between-a'), U('between-b'), U('tool-between')], place: 'left',
      enter: (c) => { c.memo.rim = rim(c)?.id; },
      needs: { ...NEED_RIM, why: 'Fit between adjusts the one piece that is selected.', then: 'Click the highlighted rim joist, then choose Modify and Fit between.' },
      require: (c) => { panels(c); selRim(c); if (c.app.ribbon !== 'Modify') c.app.set({ ribbon: 'Modify' }); },
      done: (c) => { const r = rim(c), pts = corners(c); return !!r?.between && pts.length === 2 && near(r.stock.length, Math.hypot(pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]), 0.01); },
      wrong: (c) => { const r = rim(c); return r?.between ? 'The board was fitted, but not between the two marked corners. Press Undo and pick corner 1, then corner 2.' : null; },
      hint: 'Click the “First point…” button first, then click the marked corner in the drawing. The pointer snaps onto layout corners.',
      showMe: async (c) => { selRim(c); await openTool(c, 'Modify', 'between'); const r = ring(c); if (!r) return; await press('between-a'); await pickRefPoint(c, r.id, 0); await press('between-b'); await pickRefPoint(c, r.id, 1); await press('between-apply'); } },
    { id: 'cut1', relies: rimFollows, labels: (c) => some([L.line(c, 0, { choose: 'cutref-ref', as: 'Cut along', note: 'Cutting line for the first end' }), L.line(c, 1, { note: 'The other end is cut here next', role: 'candidate' })]), frame: 'keep', kind: 'machining', title: 'Cut the first end to the section line', body: 'The ends must meet the next section on the section line. **Cut to line** makes that angled cut — and it stays tied to the line.', action: 'Click **Cut → Cut to line**. **Cut along**: your radial lines. **Which line: 1**. Click **Cut**.', target: [U('cutref-apply'), U('cutref-ref'), U('cutref-index'), U('tool-cut-ref'), U('tab-cut')], place: 'left',
      needs: { ...NEED_RIM, why: 'Cut to line cuts whatever is selected.', then: 'Click the highlighted rim joist, then choose Cut and Cut to line.' },
      require: (c) => { panels(c); selRim(c); },
      done: (c) => { const r = rim(c), s = spokes(c); return !!r && !!s && r.ops.some((o) => o.type === 'plane' && o.enabled && o.ref?.refId === s.id && (o.ref.index ?? 0) === 0); },
      wrong: (c) => { const r = rim(c), s = spokes(c), was = r && c.base.project.components[r.id]; const o = r?.ops.find((x) => x.type === 'plane' && x.enabled && !was?.ops.some((b) => b.id === x.id)); if (!o || o.type !== 'plane' || !s) return null; if (o.ref?.refId !== s.id) return `That cut follows ${refName(c, o.ref?.refId)}, not your section lines. Press Undo and choose ${s.name} under “Cut along”.`; return `That cut is along section line ${(o.ref.index ?? 0) + 1}. This end needs line 1: press Undo and set “Which line” to 1.`; },
      showMe: async (c) => { selRim(c); await openTool(c, 'Cut', 'cut-ref'); const s = spokes(c); if (s) await choose('cutref-ref', s.id); await typeIn('cutref-index', '1'); await press('cutref-apply'); } },
    { id: 'cut2', relies: rimFollows, labels: (c) => some([L.line(c, 1, { choose: 'cutref-ref', as: 'Cut along', role: 'requested', note: 'Far end: set Which line to 2' }), L.line(c, 0, { note: 'Already cut to this line', role: 'candidate' })]), frame: 'keep', kind: 'machining', title: 'And the other end', body: 'The far end meets section line 2.', action: 'Change **Which line** to **2** and click **Cut** again.', target: [U('cutref-apply'), U('cutref-index'), U('cutref-ref'), U('tool-cut-ref')], place: 'left',
      needs: { ...NEED_RIM, why: 'Cut to line cuts whatever is selected.', then: 'Click the highlighted rim joist; the cut settings are kept.' },
      require: (c) => { panels(c); selRim(c); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); if (c.app.tool !== 'cut-ref') c.app.setTool('cut-ref'); },
      done: (c) => { const r = rim(c), s = spokes(c); if (!r || !s) return false; const ix = new Set(r.ops.filter((o) => o.type === 'plane' && o.enabled && o.ref?.refId === s.id).map((o) => (o.type === 'plane' ? o.ref?.index ?? 0 : -1))); const g = cut(r); return ix.has(0) && ix.has(1) && g.ok && g.volume < g.full - 0.01; },
      showMe: async (c) => { selRim(c); await openTool(c, 'Cut', 'cut-ref'); const s = spokes(c); if (s) await choose('cutref-ref', s.id); await typeIn('cutref-index', '2'); await press('cutref-apply'); } },
    { id: 'pattern', relies: rimFollows, labels: (c) => some([L.pool(c, { choose: 'array-center-ref', as: 'Around', note: 'Pool circle — the copies swing around its centre' })]), frame: 'keep', kind: 'pattern', title: 'Repeat it around the pool', body: 'One section is cut. A **radial pattern** makes the other eleven, each turned to its place.', action: 'Click **Modify → Radial pattern**. **Total count 12**, **Around**: your pool circle. Then **Create pattern**.', target: [U('array-apply'), U('array-count'), U('array-center-ref'), U('tool-radial-array'), U('tab-modify')], place: 'left',
      needs: { ...NEED_RIM, why: 'The radial pattern needs a piece to copy.', then: 'Click the highlighted rim joist, then choose Modify and Radial pattern.' },
      require: (c) => { panels(c); if (!held(c, 'array.rims', arrays(c, 'radial'))) selRim(c); },
      done: (c) => !!accept(c, 'array.rims', arrays(c, 'radial'), okRimPattern(c)),
      wrong: (c) => {
        const a = last(attempts(c, arrays(c, 'radial'))); if (!a) return null;
        const r = rim(c), k = circle(c), at = arrayCentre(c, a), pool = k ? resolveRef(c.project, k.id) : null;
        const bad = [
          !r || !a.sourceIds.includes(r.id) ? 'it does not repeat your fitted rim board — select that rim first' : '',
          a.count !== 12 ? `it has ${a.count} pieces — this exercise needs 12` : '',
          !(at && pool?.kind === 'circle' && Math.hypot(at[0] - pool.center[0], at[1] - pool.center[1]) < 1e-6) ? `it does not swing around the pool centre — set “Around” to ${refName(c, k?.id)}` : '',
          near(a.sweepDeg ?? 360, 360, 1e-6) ? '' : 'it does not go all the way round — set the sweep to 360°',
        ].filter(Boolean);
        return bad.length ? `“${a.name}” was created, but ${bad.join('; and ')}. Press Undo and create it again.` : null;
      },
      showMe: async (c) => { selRim(c); await openTool(c, 'Modify', 'radial-array'); await typeIn('array-count', '12'); const k = circle(c); if (k) await choose('array-center-ref', k.id); await press('array-apply'); } },
    info('look', 'A twelve-sided rim', 'Twelve identical rims, each cut to the section lines at both ends. Turn the view to look at the joints.', undefined, { place: 'center', require: selectTool, camera: (c) => c.vp?.framingFor(c.pieces((p) => p.kind === 'rim').map((p) => p.id), [-0.5, -1, 0.9]) ?? null }),
    { id: 'board', relies: rimFollows, kind: 'build', title: 'A first deck board', body: 'Decking is laid as a straight row and then trimmed. Start with one board across the right-hand side, sitting on top of the 7-1/4" rims.', action: "Click **Build → Decking**. Length **10'**, Turned **90**, Start corner: right **8'**, back **-5'**, height **7 1/4**. Then **Place decking**.", target: [U('add-place'), U('add-length'), U('add-heading'), U('add-pos-x'), U('add-pos-y'), U('add-pos-z'), U('tool-add-decking'), U('tab-build')], place: 'left',
      done: (c) => !!accept(c, 'piece.board', boards(c), okBoard),
      wrong: (c) => (boards(c).length ? 'That board is not where the lesson needs it. Press Undo and check each box: Length 10\', Turned 90, right 8\', back -5\', height 7 1/4.' : null),
      hint: 'Press Enter after typing in each box. “Back -5\'” has a minus sign: 5 ft toward the front.',
      showMe: async (c) => { await openTool(c, 'Build', 'add-decking'); await typeIn('add-length', "10'"); await typeIn('add-heading', '90'); await typeIn('add-pos-x', "8'"); await typeIn('add-pos-y', "-5'"); await typeIn('add-pos-z', '7 1/4'); await press('add-place'); } },
    { id: 'row', relies: rimFollows, labels: (c) => { const b = firstBoard(c); return some([b && { geo: { piece: b.id }, note: 'First board — the row is copied from this one', role: 'subject' }, L.pool(c, { role: 'candidate', quiet: true })]); }, frame: 'keep', kind: 'pattern', title: 'A row of boards', body: 'Nine boards, 5-5/8" centre to centre (a 5-1/2" board and a 1/8" gap).', action: 'Click **Modify → Row pattern**. **Total count 9**, spacing **5 5/8** right and **0** back. Then **Create pattern**.', target: [U('array-apply'), U('array-count'), U('array-step-x'), U('array-step-y'), U('tool-linear-array'), U('tab-modify')], place: 'left',
      require: (c) => { panels(c); const b = firstBoard(c); if (b && !held(c, 'array.boards', arrays(c, 'linear')) && !(c.app.selection.length === 1 && c.app.selection[0] === b.id)) c.app.select([b.id]); },
      needs: { pieces: (c) => { const id = (c.memo['piece.board'] ?? firstBoard(c)?.id) as string | undefined; return id ? [id] : []; }, title: 'Select the decking board first.', what: 'the decking board you placed in the previous exercise', why: 'The row pattern needs a board to copy.', then: 'Click the highlighted decking board, then choose Modify and Row pattern.', noun: 'Board', extra: 'The row pattern would repeat all of them, not just the deck board.' },
      done: (c) => !!accept(c, 'array.boards', arrays(c, 'linear'), (a) => a.count === 9 && !!a.step && near(a.step[0], 5.625, 1e-6) && near(a.step[1], 0, 1e-6) && near(a.step[2], 0, 1e-6) && a.sourceIds.some((id) => c.project.components[id]?.kind === 'decking') && c.pieces((p) => p.generatedBy?.arrayId === a.id).length === 8),
      wrong: (c) => {
        const a = last(attempts(c, arrays(c, 'linear'))); if (!a) return null;
        const bad = [
          a.sourceIds.some((id) => c.project.components[id]?.kind === 'decking') ? '' : 'it does not repeat the deck board — select the board first',
          a.count !== 9 ? `it has ${a.count} boards — this exercise needs 9` : '',
          a.step && near(a.step[0], 5.625, 1e-6) && near(a.step[1], 0, 1e-6) && near(a.step[2], 0, 1e-6) ? '' : `its spacing is ${a.step?.[0] ?? 0}" right, ${a.step?.[1] ?? 0}" back, ${a.step?.[2] ?? 0}" up — it should be 5 5/8 right and 0 for the other two`,
        ].filter(Boolean);
        return bad.length ? `“${a.name}” was created, but ${bad.join('; and ')}. Press Undo and create it again.` : null;
      },
      showMe: async (c) => { const b = firstBoard(c); if (b) c.app.select([b.id]); await openTool(c, 'Modify', 'linear-array'); await typeIn('array-count', '9'); await typeIn('array-step-x', '5 5/8'); await typeIn('array-step-y', '0'); await typeIn('array-step-z', '0'); await press('array-apply'); } },
    { id: 'select-boards', relies: rimFollows, kind: 'select', title: 'Select all the deck boards', body: 'The Parts list can select by name.', action: 'Open **Parts**, type **deck** in the search box, then click **Select all found**.', target: [U('parts-select-found'), U('parts-filter'), U('left-tab-parts')], place: 'right', require: (c) => { panels(c); selectTool(c); },
      done: (c) => { const b = boards(c); return b.length >= 9 && c.app.selection.length === b.length && b.every((p) => c.app.selection.includes(p.id)); },
      showMe: (c) => { c.app.select(boards(c).map((p) => p.id)); } },
    { id: 'trim-pool', relies: rimFollows, labels: (c) => some([L.pool(c, { choose: 'bound-ref', as: 'Boundary', note: 'Pool wall — boards are cut back to this' }), L.ring(c, { role: 'candidate', note: 'Outside edge — trimmed in the next step' })]), frame: 'keep', kind: 'machining', title: 'Trim to the pool', body: 'The boards run over the water. **Trim to boundary** cuts every board where it crosses the circle.', action: 'Click **Cut → Trim to boundary**. **Boundary**: your pool circle. **Keep what is**: **Outside the boundary**. Click **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary'), U('tab-cut')], place: 'left',
      needs: NEED_BOARDS,
      require: (c) => { panels(c); selBoards(c); },
      done: (c) => { const k = circle(c), b = boards(c); return b.length > 0 && b.some((p) => hasOp(p, k?.id) && cut(p).volume < cut(p).full - 0.01); },
      wrong: (c) => (c.clicked('bound-apply') && !boards(c).some((p) => hasOp(p, circle(c)?.id)) ? 'Nothing was trimmed to the pool circle. Check that Boundary is your circle and Keep is “Outside the boundary”, then Trim again (Undo first if the boards changed).' : null),
      showMe: async (c) => { selBoards(c); await openTool(c, 'Cut', 'cut-boundary'); const k = circle(c); if (k) await choose('bound-ref', k.id); await choose('bound-keep', 'outside'); await press('bound-apply'); } },
    { id: 'trim-edge', relies: rimFollows, labels: (c) => some([L.ring(c, { choose: 'bound-ref', as: 'Boundary', note: 'Outside edge of the walkway — overhang is cut off here' }), L.pool(c, { role: 'candidate', note: 'Pool wall — already trimmed' })]), frame: 'keep', kind: 'machining', title: 'Trim to the outside edge', body: 'Now the outer ends, which overhang the rim.', action: 'Change **Boundary** to the 12-sided ring and **Keep what is** to **Inside the boundary**. Click **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary')], place: 'left',
      needs: NEED_BOARDS,
      require: (c) => { panels(c); selBoards(c); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); if (c.app.tool !== 'cut-boundary') c.app.setTool('cut-boundary'); },
      done: (c) => { const r = ring(c), b = boards(c); return b.length > 0 && b.some((p) => hasOp(p, r?.id)) && b.every((p) => { const g = cut(p); return g.ok; }); },
      showMe: async (c) => { selBoards(c); await openTool(c, 'Cut', 'cut-boundary'); const r = ring(c); if (r) await choose('bound-ref', r.id); await choose('bound-keep', 'inside'); await press('bound-apply'); } },
    info('inspect', 'Inspect a trimmed board', 'Click any deck board: Details lists its two trims and gives the **finished length** from the true cut shape. The curved end is cut to the pool circle.', PM('boards'), { place: 'left', require: selectTool, enter: (c) => { c.memo.boards = boards(c).map((p) => p.id); c.memo.boardCount = boards(c).length; }, camera: (c) => c.vp?.framingFor(boards(c).map((p) => p.id), [-0.2, -0.6, 1]) ?? null }),
    { id: 'resize', relies: rimCanFollow, labels: (c) => some([L.pool(c, { role: 'requested', note: 'Pool wall — the one circle everything was struck from' }), L.centre(c)]), kind: 'property', title: 'The pool is bigger than you thought', body: 'The tape says the pool is 20 ft, not 18. Change the one circle everything was struck from.', action: "On the **Layout** page click your circle. In Details type **20'** in **Diameter** and press **Enter**.", target: [U('refedit-diameter'), U((c) => `ref-row-${circle(c)?.name ?? ''}`), U('left-tab-layout')], place: 'left', require: (c) => { panels(c); selectTool(c); layoutPage(); },
      done: (c) => { const k = circle(c); return !!k && near(k.radius, 120, 1e-6) && !c.app.pending && !rimCanFollow(c) && rimFits(c); },
      wrong: (c) => { const k = circle(c); return k && !near(k.radius, 108, 1e-6) && !near(k.radius, 120, 1e-6) ? "That is not 20 ft. Type 20' in the Diameter box." : null; },
      showMe: async (c) => { 
        const k = circle(c); if (!k) return;
        // a rim that was moved by hand is first fitted again, as the card's own button would do it
        const r = rim(c), g = ring(c);
        if (r && g && !r.locked && rimFollows(c)) { useApp.getState().dispatch(refit(c, r, g.id).cmd, 'Fit between points'); useApp.getState().toast('info', `${quote([r.name])} had been changed by hand, so it was fitted between its corners again first.`); }
        c.app.setTool('select'); c.app.selectRef(k.id); await typeIn('refedit-diameter', "20'"); await acceptReview(); } },
    info('followed', 'What followed — and what did not', 'The walkway edge, the ring, the section lines, all twelve rims and their end cuts were redone, and so were the trims already on the decking. But the boards that did **not** reach the old pool wall were never trimmed, so nothing ties them to it. They now overhang the water.', PM('boards'), { place: 'left', enter: (c) => { c.memo.boards = boards(c).map((p) => p.id); }, camera: (c) => c.vp?.framingFor(boards(c).map((p) => p.id), [-0.2, -0.6, 1]) ?? null }),
    { id: 'retrim', needs: { ...NEED_BOARDS, when: (c) => c.app.tool === 'cut-boundary' }, labels: (c) => some([L.pool(c, { choose: 'bound-ref', as: 'Boundary', note: 'Pool wall, now 20 ft across' })]), kind: 'machining', title: 'Trim again', body: 'After a change like this, trim the decking to the pool once more. Boards that are already trimmed are not cut twice.', action: 'Select the deck boards again (**Parts → deck → Select all found**), then **Cut → Trim to boundary**: your pool circle, **Outside the boundary**, **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary'), U('tab-cut'), U('parts-select-found')], place: 'left', require: panels,
      done: (c) => { const b = boards(c); return b.length > 0 && b.every((p) => innerRadius(p) >= 120 - 0.01); },
      wrong: (c) => (c.clicked('bound-apply') && boards(c).some((p) => innerRadius(p) < 120 - 0.01) ? 'Some boards still overhang the pool. Make sure every deck board is selected, the Boundary is your pool circle and Keep is “Outside the boundary”.' : null),
      showMe: async (c) => { c.app.select(boards(c).map((p) => p.id)); await openTool(c, 'Cut', 'cut-boundary'); const k = circle(c); if (k) await choose('bound-ref', k.id); await choose('bound-keep', 'outside'); await press('bound-apply'); } },
    info('done', 'Layout first', 'One circle drove the whole walkway. Strike the layout first, tie the lumber to it, and check the result after every change — the drawing does a great deal for you, but not everything.', undefined, { place: 'center', require: selectTool, camera: (c) => c.vp?.framingFor(c.pieces().map((p) => p.id), [-0.4, -1, 1.1]) ?? null, frame: 'keep', labels: (c) => some([L.pool(c, { note: 'Pool wall — the one circle everything follows' }), L.ring(c, { note: 'Outside edge: 12 rims cut to the section lines' }), boards(c).length ? { geo: { pieces: boards(c).map((p) => p.id) }, label: 'Decking', note: 'Trimmed to the pool and to the outside edge', role: 'subject' } : null]) }),
  ],
};

