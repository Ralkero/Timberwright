import { layoutPractice } from '../practice';
import type { Ctx, Lesson } from '../types';
import { P, U, accept, all, arrayCentre, arrays, attempts, attr, box, choose, held, info, near, onlySel, openTool, panels, press, refs, selectByName, selectTool, tab, typeIn } from './kit';
import type { Component } from '../../core/model/types';

// The things this lesson makes are looked up as the ones the learner was credited for (see `accept` in kit.ts),
// never as "the first line / pattern in the project": an abandoned attempt must not be judged in their place.
type Ln = Extract<ReturnType<typeof refs>[number], { type: 'line' }>;
const lines = (c: Ctx) => refs(c, 'line') as Ln[];
const len = (l: Ln) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
const line = (c: Ctx) => held(c, 'ref.line', lines(c));
const row = (c: Ctx) => held(c, 'array.row', arrays(c, 'linear'));
const last = <T,>(l: T[]): T | undefined => l[l.length - 1];
const hubAt = (c: Ctx) => { const h = refs(c, 'point').find((r) => r.name === 'Hub'); return h && h.type === 'point' ? h.at : null; };
const okRow = (c: Ctx) => (a: ReturnType<typeof arrays>[number]) => a.count === 9 && !!a.step && near(a.step[0], 16, 1e-6) && near(a.step[1], 0, 1e-6) && near(a.step[2], 0, 1e-6) && a.sourceIds.includes(c.named('Joist')?.id ?? '') && copies(c, a.id).length === 8;
const okRing = (c: Ctx) => (a: ReturnType<typeof arrays>[number]) => { const at = arrayCentre(c, a), hub = hubAt(c); return a.count === 8 && a.sourceIds.includes(c.named('Spoke')?.id ?? '') && !!at && !!hub && Math.hypot(at[0] - hub[0], at[1] - hub[1]) < 1e-6 && copies(c, a.id).length === 7; };
const copies = (c: Ctx, arrayId?: string) => c.pieces((p) => !!arrayId && p.generatedBy?.arrayId === arrayId);
const blocks = (c: Ctx) => ['Block 1', 'Block 2', 'Block 3'].map((n) => c.named(n)).filter((p): p is Component => !!p);
const cx = (p: Component) => (box(p).min[0] + box(p).max[0]) / 2;
const layoutPage = () => { if (attr('left-tab-layout', 'aria-selected') !== 'true') void press('left-tab-layout'); };
const selBlocks = (c: Ctx) => c.app.select(blocks(c).map((p) => p.id));

export const lesson7: Lesson = {
  id: 'layout-patterns', number: 7, title: 'Layout, spacing and patterns', minutes: '7–9 min',
  blurb: 'Snap chalk lines, set joists 16" on centre as a pattern, and see copies follow the original.',
  setup: () => { const b = layoutPractice(); return b; },
  limits: ['Offsets work on closed shapes (circles, rectangles, outlines). A single straight line cannot be offset — draw the second line by typing its ends, as in this lesson.', 'A row pattern repeats at one fixed spacing. It does not work out a layout that starts 15-1/4" from the end, or doubles a joist — place those by hand.', 'A copy you move or cut by hand stops following its pattern and is flagged, until you choose “follow the pattern again”.'],
  steps: [
    info('intro', 'Chalk lines first', 'Layout lines are not lumber. They are the chalk lines and string lines of the drawing: lumber can be set to them, measured from them and cut to them.', undefined, { place: 'center' }),
    { id: 'line-tool', kind: 'button', title: 'Snap a line', body: 'A practice ledger and one joist are on the bench.', action: 'Click **Layout**, then **Line**.', target: [U('tool-ref-line'), U('tab-layout')], place: 'bottom',
      done: (c) => c.app.tool === 'ref-line', showMe: async (c) => { await openTool(c, 'Layout', 'ref-line'); } },
    { id: 'line', kind: 'build', title: 'A 12 ft line along the ledger', body: 'A line runs between two ends. The first end is at the zero point already.', action: "Under **Second end**, type **12'** in the first box (right) and press **Enter**. Then click **Add to layout**.", target: [U('ref-b-x'), U('ref-add')], place: 'left',
      require: (c) => { panels(c); if (c.app.ribbon !== 'Layout') c.app.set({ ribbon: 'Layout' }); if (c.app.tool !== 'ref-line' && !line(c)) c.app.setTool('ref-line'); },
      done: (c) => !!accept(c, 'ref.line', lines(c), (l) => near(len(l), 144, 1e-6)),
      wrong: (c) => { const l = last(attempts(c, lines(c))); return l ? `“${l.name}” is ${Number((len(l) / 12).toFixed(3))} ft long, not 12 ft. Press Undo, type 12' in the first box under Second end, and add it again.` : null; },
      showMe: async () => { await typeIn('ref-b-x', "12'"); await press('ref-add'); } },
    { id: 'second-line', kind: 'build', title: 'A second line, 8 ft out', body: 'The far end of the joists: the same line, 8 ft back from the ledger. Type the position of both ends.', action: "With **Line** still open: under **First end** type **8'** in the middle box (back). Under **Second end** type **12'** right and **8'** back. Then **Add to layout**.", target: [U('ref-add'), U('ref-a-y'), U('ref-b-x'), U('ref-b-y'), U('tool-ref-line')], place: 'left',
      require: (c) => { panels(c); if (c.app.ribbon !== 'Layout') c.app.set({ ribbon: 'Layout' }); },
      done: (c) => !!accept(c, 'ref.line2', lines(c), (l) => near(l.a[1], 96, 1e-6) && near(l.b[1], 96, 1e-6) && near(Math.abs(l.b[0] - l.a[0]), 144, 1e-6)),
      wrong: (c) => { const l = last(attempts(c, lines(c))); if (!l) return null; const bad = [near(l.a[1], 96, 1e-6) ? '' : `its first end is ${Number((l.a[1] / 12).toFixed(3))} ft back, not 8 ft`, near(l.b[1], 96, 1e-6) ? '' : `its second end is ${Number((l.b[1] / 12).toFixed(3))} ft back, not 8 ft`, near(Math.abs(l.b[0] - l.a[0]), 144, 1e-6) ? '' : `it runs ${Number((Math.abs(l.b[0] - l.a[0]) / 12).toFixed(3))} ft left to right, not 12 ft`].filter(Boolean); return `“${l.name}” was added, but ${bad.join('; and ')}. Press Undo, correct that box and add it again.`; },
      hint: 'Each end has three boxes: right, back, up. “Back” is the middle one.',
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-line'); await typeIn('ref-a-x', '0'); await typeIn('ref-a-y', "8'"); await typeIn('ref-b-x', "12'"); await typeIn('ref-b-y', "8'"); await press('ref-add'); } },
    { id: 'point', kind: 'build', title: 'A layout point', body: 'A single mark — a post centre, say.', action: "Click **Point**, type **6'** in the first Position box, press **Enter**, then **Add to layout**.", target: [U('ref-add'), U('ref-at-x'), U('tool-ref-point')], place: 'left', require: tab('Layout'),
      done: (c) => !!accept(c, 'ref.point', refs(c, 'point'), (p) => p.type === 'point' && near(p.at[0], 72, 1e-6) && near(p.at[1], 0, 1e-6)),
      wrong: (c) => { const p = last(attempts(c, refs(c, 'point'))); return p && p.type === 'point' ? `“${p.name}” is ${Number((p.at[0] / 12).toFixed(3))} ft right and ${Number((p.at[1] / 12).toFixed(3))} ft back. It should be 6 ft right and 0 back. Press Undo and add it again.` : null; },
      showMe: async (c) => { await openTool(c, 'Layout', 'ref-point'); await typeIn('ref-at-x', "6'"); await press('ref-add'); } },
    info('layout-list', 'Your layout lines', 'Everything you snapped is listed here. Click one to change it; anything tied to it follows.', U('left-tab-layout'), { place: 'right', require: all(panels, selectTool, layoutPage) }),
    { id: 'pick-joist', kind: 'select', title: 'Now the joists', body: 'One joist is in place. A **pattern** repeats it.', action: 'Click the **Joist** (outlined).', target: P('Joist'), place: 'top', require: all(panels, selectTool),
      done: (c) => onlySel(c, 'Joist'), wrong: (c) => { const s = c.selected()[0]; return s && s.name !== 'Joist' ? `That is the ${s.name}. Click the joist — it runs away from the ledger.` : null; }, showMe: (c) => selectByName(c, 'Joist') },
    { id: 'row', kind: 'pattern', title: 'Joists at 16" on centre', body: 'The count includes the original. Spacing is typed as right, back, up — these joists step to the **right**, along the ledger.', action: 'Click **Modify → Row pattern**. Set **Total count 9**, spacing **16** right and **0** back. Then **Create pattern**.', target: [U('array-apply'), U('array-count'), U('array-step-x'), U('array-step-y'), U('tool-linear-array')], place: 'left',
      require: (c) => { panels(c); if (!row(c) && !onlySel(c, 'Joist')) selectByName(c, 'Joist'); if (c.app.ribbon !== 'Modify') c.app.set({ ribbon: 'Modify' }); },
      done: (c) => !!accept(c, 'array.row', arrays(c, 'linear'), okRow(c)),
      wrong: (c) => { const a = last(attempts(c, arrays(c, 'linear'))); if (!a) return null; const bad = [a.sourceIds.includes(c.named('Joist')?.id ?? '') ? '' : 'it does not repeat the Joist — select the Joist first', a.count !== 9 ? `its total count is ${a.count}, not 9` : '', a.step && near(a.step[0], 16, 1e-6) && near(a.step[1], 0, 1e-6) && near(a.step[2], 0, 1e-6) ? '' : `it steps ${a.step?.[0] ?? 0}" right, ${a.step?.[1] ?? 0}" back and ${a.step?.[2] ?? 0}" up, not 16 right and 0 for the others`].filter(Boolean); return bad.length ? `“${a.name}” was created, but ${bad.join('; and ')}. Press Undo and create it again.` : null; },
      showMe: async (c) => { selectByName(c, 'Joist'); await openTool(c, 'Modify', 'linear-array'); await typeIn('array-count', '9'); await typeIn('array-step-x', '16'); await typeIn('array-step-y', '0'); await typeIn('array-step-z', '0'); await press('array-apply'); } },
    { id: 'edit-count', kind: 'pattern', title: 'Change the pattern', body: 'A pattern is remembered. Change its count or spacing and the copies are redone.', action: 'On the **Layout** page click your pattern, then set **Total count** to **10** in Details.', target: [U('arrayedit-count'), U('left-tab-layout')], place: 'left', require: all(panels, selectTool, layoutPage),
      done: (c) => { const a = row(c); return !!a && a.count === 10 && copies(c, a.id).length === 9; },
      hint: 'Patterns are listed under PATTERNS on the Layout page of the left panel. Click the row, then look in Details on the right.',
      showMe: async (c) => { const a = row(c); if (!a) return; c.app.setTool('select'); c.app.selectRef(a.id); await new Promise((r) => setTimeout(r, 60)); await typeIn('arrayedit-count', '10'); } },
    { id: 'follow', kind: 'property', title: 'Copies follow the original', body: 'Change the original joist and every copy changes with it.', action: "Click the original **Joist**, then set **Stock length** to **10'**.", target: [P('Joist'), U('prop-length')], place: 'left', require: all(panels, selectTool),
      done: (c) => { const a = row(c); const all2 = copies(c, a?.id); return near(c.named('Joist')?.stock.length ?? 0, 120, 1e-6) && all2.length > 0 && all2.every((p) => near(p.stock.length, 120, 1e-6)); },
      wrong: (c) => { const s = c.selected()[0]; return s && s.generatedBy ? 'That is one of the copies. Click the first joist — the original, at the left end.' : null; },
      showMe: async (c) => { selectByName(c, 'Joist'); await new Promise((r) => setTimeout(r, 60)); await typeIn('prop-length', "10'"); } },
    { id: 'override', kind: 'build', title: 'Move one copy by hand', body: 'Sometimes one joist has to shift for a pipe. A copy you move yourself is kept where you put it and **flagged**.', action: 'Click **Joist #4**, then **Modify → Move**: type **2** in the first box (right) and click **Move**.', target: [P('Joist #4'), U('move-apply'), U('move-x'), U('tool-move')], place: 'left', require: all(panels, tab('Modify')),
      done: (c) => !!c.named('Joist #4')?.manualOverride,
      wrong: (c) => (c.pieces((p) => !!p.manualOverride && p.name !== 'Joist #4').length ? 'A different copy was moved. That is fine for the lesson — press Undo, then move Joist #4.' : null),
      showMe: async (c) => { selectByName(c, 'Joist #4'); await openTool(c, 'Modify', 'move'); await typeIn('move-x', '2'); await typeIn('move-y', '0'); await typeIn('move-z', '0'); await press('move-apply'); } },
    { id: 'return', kind: 'button', title: 'Back in line', body: 'Details shows that this joist no longer follows its pattern — and offers to put it back.', action: 'Click **Done**, then **Discard my changes and follow the pattern again**.', target: [U('return-pattern'), U('tool-done')], place: 'left', require: (c) => { panels(c); if (!onlySel(c, 'Joist #4')) selectByName(c, 'Joist #4'); },
      done: (c) => !c.pieces((p) => !!p.manualOverride).length, showMe: async (c) => { c.app.setTool('select'); selectByName(c, 'Joist #4'); await new Promise((r) => setTimeout(r, 60)); await press('return-pattern'); } },
    { id: 'lock', kind: 'button', title: 'Lock a piece', body: 'A **locked** piece cannot be moved or cut by accident. Patterns and layout changes leave it alone and tell you so.', action: 'Click the **Ledger**, then **Modify → Lock**.', target: [P('Ledger'), U('act-lock')], place: 'bottom', require: all(selectTool, tab('Modify')),
      done: (c) => !!c.named('Ledger')?.locked, showMe: async (c) => { selectByName(c, 'Ledger'); await new Promise((r) => setTimeout(r, 60)); await press('act-lock'); } },
    { id: 'distribute', kind: 'build', title: 'Spread pieces evenly', body: 'Three blocks sit unevenly at the back. **Spread evenly** keeps the two end ones and evens out the rest.', action: 'Click **Block 1**, then hold **Shift** and click **Block 2** and **Block 3**. Open **Align / space** and click **Spread evenly**.', target: [P('Block 1', 'Block 2', 'Block 3'), U('space-distribute'), U('tool-align')], place: 'left', require: all(selectTool, tab('Modify')),
      camera: (c) => c.vp?.framingFor(blocks(c).map((p) => p.id), [-0.2, -1, 1.1]) ?? null,
      done: (c) => { const b = blocks(c); return b.length === 3 && near(cx(b[1]!) - cx(b[0]!), cx(b[2]!) - cx(b[1]!), 1e-6) && near(cx(b[2]!) - cx(b[0]!), 120, 1e-6); },
      showMe: async (c) => { selBlocks(c); await openTool(c, 'Modify', 'align'); await choose('align-axis', '0'); await press('space-distribute'); } },
    { id: 'oc', kind: 'build', title: 'Or set an exact spacing', body: '**Space on centre** keeps the first piece and sets the rest at the spacing you type.', action: 'With the three blocks selected, type **16** in **On centre** and click **Space on centre**.', target: [U('space-apply'), U('space-oc')], place: 'left', require: (c) => { panels(c); if (c.app.selection.length !== 3) selBlocks(c); if (c.app.tool !== 'align') c.app.setTool('align'); },
      done: (c) => { const b = blocks(c).sort((p, q) => cx(p) - cx(q)); return b.length === 3 && near(cx(b[1]!) - cx(b[0]!), 16, 1e-6) && near(cx(b[2]!) - cx(b[1]!), 16, 1e-6); },
      showMe: async (c) => { selBlocks(c); await openTool(c, 'Modify', 'align'); await choose('align-axis', '0'); await typeIn('space-oc', '16'); await press('space-apply'); } },
    { id: 'radial', labels: (c) => { const hub = refs(c, 'point').find((r) => r.name === 'Hub'), sp = c.named('Spoke'); return [...(hub ? [{ geo: { ref: hub.id }, choose: 'array-center-ref', as: 'Around', note: 'Layout point — the copies swing around it' }] : []), ...(sp ? [{ geo: { piece: sp.id }, note: 'The piece to repeat', role: 'subject' as const }] : [])]; }, kind: 'pattern', title: 'A pattern around a point', body: 'A **radial pattern** repeats a piece around a centre. The short spoke at the right sits beside a layout point named **Hub**.', action: 'Click the **Spoke**, then **Modify → Radial pattern**. Set **Total count 8** and **Around: Hub**. Then **Create pattern**.', target: [P('Spoke'), U('array-apply'), U('array-count'), U('array-center-ref'), U('tool-radial-array')], place: 'left', require: all(selectTool, tab('Modify')),
      camera: (c) => c.vp?.framingFor([c.named('Spoke')?.id ?? ''].filter(Boolean), [-0.2, -1, 1.6]) ?? null,
      done: (c) => !!accept(c, 'array.ring', arrays(c, 'radial'), okRing(c)),
      wrong: (c) => { const a = last(attempts(c, arrays(c, 'radial'))); if (!a) return null; const at = arrayCentre(c, a), hub = hubAt(c); const bad = [a.sourceIds.includes(c.named('Spoke')?.id ?? '') ? '' : 'it does not repeat the Spoke — select the Spoke first', a.count !== 8 ? `it has ${a.count} pieces, not 8` : '', at && hub && Math.hypot(at[0] - hub[0], at[1] - hub[1]) < 1e-6 ? '' : 'it does not swing around the Hub — set “Around” to Hub'].filter(Boolean); return bad.length ? `“${a.name}” was created, but ${bad.join('; and ')}. Press Undo and create it again.` : null; },
      showMe: async (c) => { selectByName(c, 'Spoke'); await openTool(c, 'Modify', 'radial-array'); await typeIn('array-count', '8'); const hub = refs(c, 'point').find((r) => r.name === 'Hub'); if (hub) await choose('array-center-ref', hub.id); await press('array-apply'); } },
    info('done', 'Laid out, not eyeballed', 'Two lines, a point, joists at 16" on centre and a ring — all tied together, so a change in one place carries through.', undefined, { place: 'center', require: selectTool }),
  ],
};
