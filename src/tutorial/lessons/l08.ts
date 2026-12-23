import { emptyPractice } from '../practice';
import { evaluate, kernelReady } from '../../core/geometry/solid';
import { toWorld } from '../../core/math';
import type { Component, Reference } from '../../core/model/types';
import type { Ctx, Lesson } from '../types';
import { PM, PTS, U, arrays, attr, choose, cut, info, near, openTool, panels, pickRefPoint, press, refPoint, refs, selectTool, typeIn, viewIs, wait } from './kit';

type R<T extends Reference['type']> = Extract<Reference, { type: T }>;
const circle = (c: Ctx) => refs(c, 'circle')[0] as R<'circle'> | undefined;
const edge = (c: Ctx) => { const k = circle(c); return refs(c, 'offset').find((o) => o.type === 'offset' && o.sourceId === k?.id) as R<'offset'> | undefined; };
const ring = (c: Ctx) => { const e = edge(c); return refs(c, 'ngon').find((n) => n.type === 'ngon' && n.sourceId === e?.id) as R<'ngon'> | undefined; };
const spokes = (c: Ctx) => refs(c, 'radial')[0] as R<'radial'> | undefined;
const rim = (c: Ctx) => c.project.components[c.memo.rim as string] ?? c.pieces((p) => p.kind === 'rim' && !p.generatedBy)[0];
const boards = (c: Ctx) => c.pieces((p) => p.kind === 'decking');
/** Closest any part of the finished piece comes to the pool centre (from the true cut solid). */
function innerRadius(p: Component): number {
  const g = kernelReady() ? evaluate(p.stock, p.ops) : null;
  const L = p.stock.length, W = p.stock.width, T = p.stock.thickness;
  const P = g?.mesh ? g.mesh.positions : [0, 0, 0, L, 0, 0, 0, W, 0, L, W, 0, 0, 0, T, L, 0, T, 0, W, T, L, W, T];
  let lo = Infinity;
  for (let i = 0; i < P.length; i += 3) { const w = toWorld(p.placement, [P[i]!, P[i + 1]!, P[i + 2]!]); lo = Math.min(lo, Math.hypot(w[0], w[1])); }
  return lo;
}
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
    { id: 'circle', kind: 'build', title: 'Strike the pool circle', body: 'The pool is 18 ft across, measured to the **outside** of its wall.', action: "Click **Layout → Circle**. Type **18'** in **Diameter**, press **Enter**, then **Add to layout**.", target: [U('ref-add'), U('ref-diameter'), U('tool-ref-circle'), U('tab-layout')], place: 'left',
      done: (c) => { const k = circle(c); return !!k && near(k.radius, 108, 1e-6); },
      wrong: (c) => { const k = circle(c); return k ? `That circle is ${(k.radius * 2 / 12).toFixed(2)} ft across. Press Undo and add it again with Diameter 18'.` : null; },
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-circle'); await typeIn('ref-diameter', "18'"); await press('ref-add'); } },
    { id: 'offset', kind: 'build', title: 'The outside edge of the walkway', body: 'An **offset** is a second circle a set distance outside the first. It stays tied to the pool circle.', action: "Click **Offset**. Under **Offset from** choose your circle, type **3'** in **Distance**, then **Add to layout**.", target: [U('ref-add'), U('ref-source'), U('ref-distance'), U('tool-ref-offset')], place: 'left', require: layoutOpen,
      done: (c) => { const e = edge(c); return !!e && near(e.distance, 36, 1e-6); },
      wrong: (c) => { const o = refs(c, 'offset')[0] as R<'offset'> | undefined; return o && !near(o.distance, 36, 1e-6) ? "That offset is not 3 ft outside the pool. Press Undo and add it again with Distance 3'." : null; },
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-offset'); const k = circle(c); if (k) await choose('ref-source', k.id); await typeIn('ref-distance', "3'"); await press('ref-add'); } },
    { id: 'ring', kind: 'build', title: 'Divide it into 12 straight sections', body: 'Straight rims cannot follow a curve, so the outside edge becomes a ring of equal straight sides.', action: 'Click **Regular polygon**. Set **Around circle** to your offset, **Sides 12**, and **Fit** to **Corners touch the circle**. Then **Add to layout**.', target: [U('ref-add'), U('ref-source'), U('ref-sides'), U('ref-fit'), U('tool-ref-ngon')], place: 'left', require: layoutOpen,
      done: (c) => { const r = ring(c); return !!r && r.sides === 12 && r.fit === 'corners'; },
      wrong: (c) => { const n = refs(c, 'ngon')[0] as R<'ngon'> | undefined; if (!n) return null; if (n.sourceId !== edge(c)?.id) return 'That ring is not tied to the walkway edge. Press Undo and choose your offset under “Around circle”.'; return n.sides !== 12 || n.fit !== 'corners' ? `That ring has ${n.sides} sides${n.fit !== 'corners' ? ' and its flats (not its corners) touch the circle' : ''}. Press Undo and try again.` : null; },
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-ngon'); const e = edge(c); if (e) await choose('ref-source', e.id); await typeIn('ref-sides', '12'); await choose('ref-fit', 'corners'); await press('ref-add'); } },
    { id: 'radial', kind: 'build', title: 'Section lines', body: 'Lines from the pool wall out to each corner of the ring mark where the sections meet — and give the angle for the end cuts.', action: 'Click **Radial lines**. **Inner circle**: your pool circle. **Outer circle**: the 12-sided ring. **How many: 12**. Then **Add to layout**.', target: [U('ref-add'), U('ref-source'), U('ref-outer'), U('ref-count'), U('tool-ref-radial')], place: 'left', require: layoutOpen,
      done: (c) => { const s = spokes(c); return !!s && s.count === 12 && s.sourceId === circle(c)?.id && s.outerId === ring(c)?.id; },
      wrong: (c) => (spokes(c) ? 'Those lines are not 12, from the pool circle to the 12-sided ring. Press Undo and check the three settings.' : null),
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-radial'); const k = circle(c), r = ring(c); if (k) await choose('ref-source', k.id); if (r) await choose('ref-outer', r.id); await typeIn('ref-count', '12'); await press('ref-add'); } },
    { id: 'overhead', kind: 'view', title: 'Look straight down', body: 'Layout is easiest to read as a plan.', action: 'Click **View → Overhead**.', target: [U('view-overhead'), U('tab-view')], place: 'bottom', require: selectTool,
      done: (c) => viewIs(c, 'overhead'), showMe: async (c) => { if (c.app.ribbon !== 'View') await press('tab-view'); await press('view-overhead'); } },
    { id: 'rim', kind: 'build', title: 'One rim board', body: 'Now lumber. Put one rim joist on the bench — anywhere; it gets fitted next.', action: 'Click **Build → Rim joist**, then **Place rim joist**.', target: [U('add-place'), U('tool-add-rim'), U('tab-build')], place: 'left',
      done: (c) => c.pieces((p) => p.kind === 'rim').length >= 1,
      showMe: async (c) => { await openTool(c, 'Build', 'add-rim'); await press('add-place'); } },
    { id: 'between', kind: 'build', title: 'Fit it to one section', body: '**Fit between** turns the board and sets its length to run exactly between two layout points — and keeps it tied to them.', action: 'Click **Modify → Fit between**. Click **First point…** then corner **1**; **Second point…** then corner **2**. Then **Fit between**.', target: [PTS(corners), U('between-apply'), U('between-a'), U('between-b'), U('tool-between')], place: 'left',
      enter: (c) => { c.memo.rim = c.pieces((p) => p.kind === 'rim')[0]?.id; },
      require: (c) => { panels(c); selRim(c); if (c.app.ribbon !== 'Modify') c.app.set({ ribbon: 'Modify' }); },
      done: (c) => { const r = rim(c), pts = corners(c); return !!r?.between && pts.length === 2 && near(r.stock.length, Math.hypot(pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1]), 0.01); },
      wrong: (c) => { const r = rim(c); return r?.between ? 'The board was fitted, but not between the two marked corners. Press Undo and pick corner 1, then corner 2.' : null; },
      hint: 'Click the “First point…” button first, then click the marked corner in the drawing. The pointer snaps onto layout corners.',
      showMe: async (c) => { selRim(c); await openTool(c, 'Modify', 'between'); const r = ring(c); if (!r) return; await press('between-a'); await pickRefPoint(c, r.id, 0); await press('between-b'); await pickRefPoint(c, r.id, 1); await press('between-apply'); } },
    { id: 'cut1', kind: 'machining', title: 'Cut the first end to the section line', body: 'The ends must meet the next section on the section line. **Cut to line** makes that angled cut — and it stays tied to the line.', action: 'Click **Cut → Cut to line**. **Cut along**: your radial lines. **Which line: 1**. Click **Cut**.', target: [U('cutref-apply'), U('cutref-ref'), U('cutref-index'), U('tool-cut-ref'), U('tab-cut')], place: 'left',
      require: (c) => { panels(c); selRim(c); },
      done: (c) => { const r = rim(c), s = spokes(c); return !!r && !!s && r.ops.some((o) => o.type === 'plane' && o.enabled && o.ref?.refId === s.id && (o.ref.index ?? 0) === 0); },
      showMe: async (c) => { selRim(c); await openTool(c, 'Cut', 'cut-ref'); const s = spokes(c); if (s) await choose('cutref-ref', s.id); await typeIn('cutref-index', '1'); await press('cutref-apply'); } },
    { id: 'cut2', kind: 'machining', title: 'And the other end', body: 'The far end meets section line 2.', action: 'Change **Which line** to **2** and click **Cut** again.', target: [U('cutref-apply'), U('cutref-index'), U('cutref-ref'), U('tool-cut-ref')], place: 'left',
      require: (c) => { panels(c); selRim(c); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); if (c.app.tool !== 'cut-ref') c.app.setTool('cut-ref'); },
      done: (c) => { const r = rim(c), s = spokes(c); if (!r || !s) return false; const ix = new Set(r.ops.filter((o) => o.type === 'plane' && o.enabled && o.ref?.refId === s.id).map((o) => (o.type === 'plane' ? o.ref?.index ?? 0 : -1))); const g = cut(r); return ix.has(0) && ix.has(1) && g.ok && g.volume < g.full - 0.01; },
      showMe: async (c) => { selRim(c); await openTool(c, 'Cut', 'cut-ref'); const s = spokes(c); if (s) await choose('cutref-ref', s.id); await typeIn('cutref-index', '2'); await press('cutref-apply'); } },
    { id: 'pattern', kind: 'pattern', title: 'Repeat it around the pool', body: 'One section is cut. A **radial pattern** makes the other eleven, each turned to its place.', action: 'Click **Modify → Radial pattern**. **Total count 12**, **Around**: your pool circle. Then **Create pattern**.', target: [U('array-apply'), U('array-count'), U('array-center-ref'), U('tool-radial-array'), U('tab-modify')], place: 'left',
      require: (c) => { panels(c); if (!arrays(c, 'radial').length) selRim(c); },
      done: (c) => { const a = arrays(c, 'radial')[0]; return !!a && a.count === 12 && c.pieces((p) => p.kind === 'rim').length === 12; },
      wrong: (c) => { const a = arrays(c, 'radial')[0]; return a ? 'That pattern is not 12 pieces around the pool circle. Press Undo and check Total count and Around.' : null; },
      showMe: async (c) => { selRim(c); await openTool(c, 'Modify', 'radial-array'); await typeIn('array-count', '12'); const k = circle(c); if (k) await choose('array-center-ref', k.id); await press('array-apply'); } },
    info('look', 'A twelve-sided rim', 'Twelve identical rims, each cut to the section lines at both ends. Turn the view to look at the joints.', undefined, { place: 'center', require: selectTool, camera: (c) => c.vp?.framingFor(c.pieces((p) => p.kind === 'rim').map((p) => p.id), [-0.5, -1, 0.9]) ?? null }),
    { id: 'board', kind: 'build', title: 'A first deck board', body: 'Decking is laid as a straight row and then trimmed. Start with one board across the right-hand side, sitting on top of the 7-1/4" rims.', action: "Click **Build → Decking**. Length **10'**, Turned **90**, Start corner: right **8'**, back **-5'**, height **7 1/4**. Then **Place decking**.", target: [U('add-place'), U('add-length'), U('add-heading'), U('add-pos-x'), U('add-pos-y'), U('add-pos-z'), U('tool-add-decking'), U('tab-build')], place: 'left',
      done: (c) => boards(c).some((p) => near(p.stock.length, 120, 1e-6) && near(p.placement.position[0], 96, 1e-6) && near(p.placement.position[1], -60, 1e-6) && near(p.placement.position[2], 7.25, 1e-6)),
      wrong: (c) => (boards(c).length ? 'That board is not where the lesson needs it. Press Undo and check each box: Length 10\', Turned 90, right 8\', back -5\', height 7 1/4.' : null),
      hint: 'Press Enter after typing in each box. “Back -5\'” has a minus sign: 5 ft toward the front.',
      showMe: async (c) => { await openTool(c, 'Build', 'add-decking'); await typeIn('add-length', "10'"); await typeIn('add-heading', '90'); await typeIn('add-pos-x', "8'"); await typeIn('add-pos-y', "-5'"); await typeIn('add-pos-z', '7 1/4'); await press('add-place'); } },
    { id: 'row', kind: 'pattern', title: 'A row of boards', body: 'Nine boards, 5-5/8" centre to centre (a 5-1/2" board and a 1/8" gap).', action: 'Click **Modify → Row pattern**. **Total count 9**, spacing **5 5/8** right and **0** back. Then **Create pattern**.', target: [U('array-apply'), U('array-count'), U('array-step-x'), U('array-step-y'), U('tool-linear-array'), U('tab-modify')], place: 'left',
      require: (c) => { panels(c); if (boards(c).length === 1 && c.app.selection[0] !== boards(c)[0]!.id) c.app.select([boards(c)[0]!.id]); },
      done: (c) => { const a = arrays(c, 'linear')[0]; return !!a && a.count === 9 && !!a.step && near(a.step[0], 5.625, 1e-6) && near(a.step[1], 0, 1e-6) && boards(c).length >= 9; },
      wrong: (c) => (arrays(c, 'linear').length ? 'That row is not 9 boards stepping 5-5/8" to the right. Press Undo and try again.' : null),
      showMe: async (c) => { const b = boards(c)[0]; if (b) c.app.select([b.id]); await openTool(c, 'Modify', 'linear-array'); await typeIn('array-count', '9'); await typeIn('array-step-x', '5 5/8'); await typeIn('array-step-y', '0'); await typeIn('array-step-z', '0'); await press('array-apply'); } },
    { id: 'select-boards', kind: 'select', title: 'Select all the deck boards', body: 'The Parts list can select by name.', action: 'Open **Parts**, type **deck** in the search box, then click **Select all found**.', target: [U('parts-select-found'), U('parts-filter'), U('left-tab-parts')], place: 'right', require: (c) => { panels(c); selectTool(c); },
      done: (c) => { const b = boards(c); return b.length >= 9 && c.app.selection.length === b.length && b.every((p) => c.app.selection.includes(p.id)); },
      showMe: (c) => { c.app.select(boards(c).map((p) => p.id)); } },
    { id: 'trim-pool', kind: 'machining', title: 'Trim to the pool', body: 'The boards run over the water. **Trim to boundary** cuts every board where it crosses the circle.', action: 'Click **Cut → Trim to boundary**. **Boundary**: your pool circle. **Keep what is**: **Outside the boundary**. Click **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary'), U('tab-cut')], place: 'left',
      require: (c) => { panels(c); selBoards(c); },
      done: (c) => { const k = circle(c), b = boards(c); return b.length > 0 && b.some((p) => hasOp(p, k?.id) && cut(p).volume < cut(p).full - 0.01); },
      wrong: (c) => (c.clicked('bound-apply') && !boards(c).some((p) => hasOp(p, circle(c)?.id)) ? 'Nothing was trimmed to the pool circle. Check that Boundary is your circle and Keep is “Outside the boundary”, then Trim again (Undo first if the boards changed).' : null),
      showMe: async (c) => { selBoards(c); await openTool(c, 'Cut', 'cut-boundary'); const k = circle(c); if (k) await choose('bound-ref', k.id); await choose('bound-keep', 'outside'); await press('bound-apply'); } },
    { id: 'trim-edge', kind: 'machining', title: 'Trim to the outside edge', body: 'Now the outer ends, which overhang the rim.', action: 'Change **Boundary** to the 12-sided ring and **Keep what is** to **Inside the boundary**. Click **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary')], place: 'left',
      require: (c) => { panels(c); selBoards(c); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); if (c.app.tool !== 'cut-boundary') c.app.setTool('cut-boundary'); },
      done: (c) => { const r = ring(c), b = boards(c); return b.length > 0 && b.some((p) => hasOp(p, r?.id)) && b.every((p) => { const g = cut(p); return g.ok; }); },
      showMe: async (c) => { selBoards(c); await openTool(c, 'Cut', 'cut-boundary'); const r = ring(c); if (r) await choose('bound-ref', r.id); await choose('bound-keep', 'inside'); await press('bound-apply'); } },
    info('inspect', 'Inspect a trimmed board', 'Click any deck board: Details lists its two trims and gives the **finished length** from the true cut shape. The curved end is cut to the pool circle.', PM('boards'), { place: 'left', require: selectTool, enter: (c) => { c.memo.boards = boards(c).map((p) => p.id); c.memo.rimLen = rim(c)?.stock.length; c.memo.boardCount = boards(c).length; }, camera: (c) => c.vp?.framingFor(boards(c).map((p) => p.id), [-0.2, -0.6, 1]) ?? null }),
    { id: 'resize', kind: 'property', title: 'The pool is bigger than you thought', body: 'The tape says the pool is 20 ft, not 18. Change the one circle everything was struck from.', action: "On the **Layout** page click your circle. In Details type **20'** in **Diameter** and press **Enter**.", target: [U('refedit-diameter'), U((c) => `ref-row-${circle(c)?.name ?? ''}`), U('left-tab-layout')], place: 'left', require: (c) => { panels(c); selectTool(c); layoutPage(); },
      done: (c) => { const k = circle(c), r = rim(c); return !!k && near(k.radius, 120, 1e-6) && !!r && !near(r.stock.length, c.memo.rimLen as number, 0.01) && !c.app.pending; },
      wrong: (c) => { const k = circle(c); return k && !near(k.radius, 108, 1e-6) && !near(k.radius, 120, 1e-6) ? "That is not 20 ft. Type 20' in the Diameter box." : null; },
      showMe: async (c) => { const k = circle(c); if (!k) return; c.app.setTool('select'); c.app.selectRef(k.id); await wait(80); await typeIn('refedit-diameter', "20'"); await wait(80); if (c.app.pending) await press('pending-apply'); } },
    info('followed', 'What followed — and what did not', 'The walkway edge, the ring, the section lines, all twelve rims and their end cuts were redone, and so were the trims already on the decking. But the boards that did **not** reach the old pool wall were never trimmed, so nothing ties them to it. They now overhang the water.', PM('boards'), { place: 'left', enter: (c) => { c.memo.boards = boards(c).map((p) => p.id); }, camera: (c) => c.vp?.framingFor(boards(c).map((p) => p.id), [-0.2, -0.6, 1]) ?? null }),
    { id: 'retrim', kind: 'machining', title: 'Trim again', body: 'After a change like this, trim the decking to the pool once more. Boards that are already trimmed are not cut twice.', action: 'Select the deck boards again (**Parts → deck → Select all found**), then **Cut → Trim to boundary**: your pool circle, **Outside the boundary**, **Trim**.', target: [U('bound-apply'), U('bound-ref'), U('bound-keep'), U('tool-cut-boundary'), U('tab-cut'), U('parts-select-found')], place: 'left', require: panels,
      done: (c) => { const b = boards(c); return b.length > 0 && b.every((p) => innerRadius(p) >= 120 - 0.01); },
      wrong: (c) => (c.clicked('bound-apply') && boards(c).some((p) => innerRadius(p) < 120 - 0.01) ? 'Some boards still overhang the pool. Make sure every deck board is selected, the Boundary is your pool circle and Keep is “Outside the boundary”.' : null),
      showMe: async (c) => { c.app.select(boards(c).map((p) => p.id)); await openTool(c, 'Cut', 'cut-boundary'); const k = circle(c); if (k) await choose('bound-ref', k.id); await choose('bound-keep', 'outside'); await press('bound-apply'); } },
    info('done', 'Layout first', 'One circle drove the whole walkway. Strike the layout first, tie the lumber to it, and check the result after every change — the drawing does a great deal for you, but not everything.', undefined, { place: 'center', require: selectTool, camera: (c) => c.vp?.framingFor(c.pieces().map((p) => p.id), [-0.4, -1, 1.1]) ?? null }),
  ],
};

