import { emptyPractice } from '../practice';
import type { Component } from '../../core/model/types';
import { parseLength } from '../../core/units/length';
import type { Ctx, Lesson } from '../types';
import { PM, U, all, box, choose, info, lengthIn, near, openTool, panels, press, selectTool, tab, typeIn } from './kit';

const is210 = (p: Component) => p.nominal === '2x10';
const joists = (c: Ctx) => c.pieces(is210).sort((a, b) => a.placement.position[1] - b.placement.position[1]);
const first = (c: Ctx) => c.project.components[c.memo.first as string];
const others = (c: Ctx) => c.pieces((p) => p.id !== c.memo.first);
const needAdd = async (c: Ctx) => { await openTool(c, 'Build', 'add-lumber'); };
const addOpen = (c: Ctx) => { if (c.app.ribbon !== 'Build') c.app.set({ ribbon: 'Build' }); if (c.app.tool !== 'add-lumber') c.app.setTool('add-lumber'); c.app.set({ rightOpen: true }); };
const ycs = (c: Ctx) => c.pieces().map((p) => (box(p).min[1] + box(p).max[1]) / 2).sort((a, b) => a - b);

export const lesson5: Lesson = {
  id: 'first-assembly', number: 5, title: 'Building your first assembly', minutes: '6–8 min',
  blurb: 'Start from an empty bench: add 2×10s, set lengths, copy, move, line up, group, and undo.',
  setup: emptyPractice('Practice — first assembly'),
  steps: [
    info('intro', 'An empty bench', 'This practice project is empty. You will set out three 2×10s the way you would lay out the start of a floor frame.', undefined, { place: 'center' }),
    { id: 'lumber', kind: 'button', title: 'Choose lumber', body: 'Plain boards are under **Build**.', action: 'Click **Build**, then **Lumber (any)**.', target: [U('tool-add-lumber'), U('tab-build')], place: 'bottom',
      done: (c) => c.app.tool === 'add-lumber', showMe: needAdd },
    { id: 'size', kind: 'entry', title: 'Pick the size', body: 'Sizes are listed by their lumber-yard names. The true size shows beside the list.', action: 'Set **Size** to **2x10**.', target: U('add-size'), place: 'left', require: addOpen,
      done: (c) => c.text('add-size') === '2x10', wrong: (c) => { const t = c.text('add-size'); return t && t !== '2x10' && t !== c.memo.size0 ? `That is a ${t}. Choose 2x10 from the list.` : null; },
      enter: (c) => { c.memo.size0 = c.text('add-size'); }, showMe: async () => { await choose('add-size', '2x10'); } },
    { id: 'length', kind: 'entry', title: 'Set the length', body: 'Type the length the way you would say it.', action: "Type **8'** in **Length** and press **Enter**.", target: U('add-length'), place: 'left', require: addOpen,
      done: (c) => { const t = c.typed('add-length'); const r = t ? parseLength(t.trim()) : null; return !!r && r.ok && near(r.inches, 96, 1e-6) && near(lengthIn(c, 'add-length') ?? 0, 96, 1e-6); },
      wrong: (c) => { const l = lengthIn(c, 'add-length'); return c.typed('add-length') !== null && l !== null && !near(l, 96, 1e-6) ? `That reads ${c.text('add-length')}. Type 8' (or 96) and press Enter.` : null; },
      showMe: async () => { await typeIn('add-length', "8'"); } },
    { id: 'orient', kind: 'entry', title: 'Stand it on edge', body: 'A board can lie flat, stand on edge like a joist, or stand upright like a post.', action: 'Set **Set** to **On edge (like a joist)**.', target: U('add-orient'), place: 'left', require: addOpen,
      done: (c) => c.text('add-orient') === 'edge', showMe: async () => { await choose('add-orient', 'edge'); } },
    { id: 'place', kind: 'build', title: 'Put it on the bench', body: 'The piece goes where the position boxes say — the job’s zero point, to start.', action: 'Click **Place lumber**.', target: U('add-place'), place: 'left', require: addOpen,
      done: (c) => c.pieces((p) => is210(p) && near(p.stock.length, 96, 1e-6)).length >= 1,
      wrong: (c) => { const n = c.pieces().find((p) => !c.base.project.components[p.id]); return n ? `That is a ${n.nominal ?? 'custom piece'}, ${c.text('prop-length') ?? ''} — not an 8 ft 2x10. Press Undo, set Size to 2x10 and Length to 8', and place it again.` : null; },
      showMe: async () => { await choose('add-size', '2x10'); await typeIn('add-length', "8'"); await choose('add-orient', 'edge'); await press('add-place'); } },
    { id: 'done-tool', kind: 'button', title: 'Put the tool down', body: 'Your 2×10 is on the bench and selected (orange outline). Finish with the tool to see the piece’s own details.', action: 'Click **Done** (or press **Esc**).', target: U('tool-done'), place: 'left',
      enter: (c) => { c.memo.first = (c.pieces((p) => is210(p) && near(p.stock.length, 96, 1e-6))[0] ?? c.pieces(is210)[0])?.id; }, require: panels,
      done: (c) => c.app.tool === 'select', showMe: (c) => c.app.setTool('select') },
    { id: 'relength', kind: 'property', title: 'Change its length', body: 'A piece can be changed any time after it is placed.', action: "Type **10'** in **Stock length** and press **Enter**.", target: [U('prop-length'), PM('first')], place: 'left',
      require: all(panels, selectTool, (c) => { const f = first(c); if (f && !(c.app.selection.length === 1 && c.app.selection[0] === f.id)) c.app.select([f.id]); }),
      done: (c) => near(first(c)?.stock.length ?? 0, 120, 1e-6), wrong: (c) => (c.typed('prop-length') !== null && !near(first(c)?.stock.length ?? 0, 120, 1e-6) && first(c)?.stock.length !== 96 ? `That made it ${c.text('prop-length')}. Type 10' and press Enter.` : null),
      showMe: async () => { await typeIn('prop-length', "10'"); } },
    { id: 'copy', kind: 'build', title: 'Make a copy', body: '**Duplicate** places a duplicate a set distance away — 16" back, to start.', action: 'Click **Modify**, then **Duplicate**, then **Make a copy**.', target: [U('dup-apply'), U('tool-duplicate'), U('tab-modify')], place: 'left',
      require: (c) => { const f = first(c); if (f && !c.app.selection.length) c.app.select([f.id]); },
      done: (c) => joists(c).length >= 2, hint: 'The board must be selected first. Click it in the drawing if the Copy button is greyed out.',
      showMe: async (c) => { const f = first(c); if (f && !c.app.selection.length) c.app.select([f.id]); await openTool(c, 'Modify', 'duplicate'); await press('dup-apply'); } },
    { id: 'move', kind: 'build', title: 'Move the copy', body: 'The copy is selected. **Move** shifts it by an exact distance: right, back, up.', action: 'Click **Move**, type **8** in the middle box (back), press **Enter**, then click the **Move** button.', target: [U('move-y'), U('move-apply'), U('tool-move')], place: 'left',
      require: all(tab('Modify'), (c) => { if (!c.app.selection.length) { const o = others(c)[0]; if (o) c.app.select([o.id]); } }),
      done: (c) => others(c).some((p) => { const b = c.base.project.components[p.id]; return !!b && near(p.placement.position[1] - b.placement.position[1], 8, 1e-6) && near(p.placement.position[0], b.placement.position[0], 1e-6); }),
      wrong: (c) => { const m = c.pieces().find((p) => { const b = c.base.project.components[p.id]; return !!b && b.placement.position.some((x, i) => !near(x, p.placement.position[i]!, 1e-6)); }); return m ? 'That moved it, but not 8" straight back. Press Undo and try again: 8 goes in the middle box, with 0 in the other two.' : null; },
      showMe: async (c) => { if (!c.app.selection.length) { const o = others(c)[0]; if (o) c.app.select([o.id]); } await openTool(c, 'Modify', 'move'); await typeIn('move-x', '0'); await typeIn('move-y', '8'); await typeIn('move-z', '0'); await press('move-apply'); } },
    { id: 'third', kind: 'build', title: 'Add a third board', body: 'One more 2×10, shorter this time, set off to the right so you can see it.', action: "On **Build → Lumber (any)**: Size **2x10**, Length **6'**, on edge, Position right **24**. Then **Place lumber**.", target: [U('add-place'), U('add-pos-x'), U('tool-add-lumber'), U('tab-build')], place: 'left',
      done: (c) => c.pieces((p) => is210(p) && near(p.stock.length, 72, 1e-6)).length >= 1,
      wrong: (c) => { const n = c.pieces().find((p) => !c.base.project.components[p.id]); return n && !(is210(n) && near(n.stock.length, 72, 1e-6)) ? `That piece is a ${n.nominal ?? 'custom size'}, not a 6 ft 2x10. Press Undo and set Size 2x10 and Length 6'.` : null; },
      showMe: async (c) => { await needAdd(c); await choose('add-size', '2x10'); await typeIn('add-length', "6'"); await choose('add-orient', 'edge'); await typeIn('add-pos-x', '24'); await press('add-place'); await typeIn('add-pos-x', '0'); } },
    { id: 'align', kind: 'build', title: 'Line two boards up', body: 'The short board sits 24" to the right. **Align** moves it flush with another piece. The piece you select **last** stays put.', action: 'With the short board selected, hold **Shift** and click the first board. Then **Modify → Align / space → Align**.', target: [U('align-apply'), U('tool-align'), PM('first')], place: 'left',
      needs: { when: (c) => c.app.tool === 'align', pieces: (c) => [c.memo.third as string, c.memo.first as string].filter((id) => !!c.project.components[id]), what: 'the short board and then the first board', title: 'Select the short board, then the first board.', why: 'Align lines the pieces up with the one selected last.', then: 'Click the short board, hold Shift, and click the first board.', noun: 'Boards' },
      enter: (c) => { c.memo.third = c.pieces((p) => is210(p) && near(p.stock.length, 72, 1e-6))[0]?.id; },
      require: (c) => { if (c.app.tool.startsWith('add-')) c.app.setTool('select'); if (c.app.ribbon !== 'Modify') c.app.set({ ribbon: 'Modify' }); },
      done: (c) => { const t = c.project.components[c.memo.third as string], f = first(c); return !!t && !!f && near(box(t).min[0], box(f).min[0], 1e-6); },
      hint: 'Click the short board, hold Shift, click the first (front) board, then open Align / space. “Flush on the left faces” is already chosen.',
      showMe: async (c) => { const t = c.memo.third as string, f = first(c); if (!t || !f) return; c.app.select([t, f.id]); await openTool(c, 'Modify', 'align'); await choose('align-axis', '0'); await choose('align-mode', 'min'); await press('align-apply'); } },
    { id: 'space', kind: 'build', title: 'Space them 16" on centre', body: 'Select all three and set them at an even spacing, measured centre to centre.', action: 'Press **Ctrl+A** to select everything. In **Align / space** set Direction to **Front ↔ back**, then click **Space on centre**.', target: [U('space-apply'), U('align-axis'), U('tool-align')], place: 'left', require: tab('Modify'),
      needs: { when: (c) => c.app.tool === 'align', pieces: (c) => c.pieces().map((p) => p.id), what: 'all three boards', title: 'Select all three boards first.', why: 'The spacing is shared out between the pieces that are selected.', then: 'Press Ctrl+A, or click one and hold Shift for the others. The tool stays open.', noun: 'Boards' },
      done: (c) => { const y = ycs(c); return y.length >= 3 && y.slice(1).every((v, i) => near(v - y[i]!, 16, 1e-6)); },
      wrong: (c) => (c.clicked('space-apply') ? 'They were spaced in the wrong direction. Press Undo, set Direction to “Front ↔ back”, and click Space on centre again.' : null),
      showMe: async (c) => { c.app.select(c.pieces().map((p) => p.id)); await openTool(c, 'Modify', 'align'); await choose('align-axis', '1'); await typeIn('space-oc', '16'); await press('space-apply'); } },
    { id: 'group', kind: 'build', title: 'Group them', body: 'A group (an assembly) lets you select the pieces together and find them by name in **Parts**.', action: 'With all three selected, click **Group**, type a name and press **OK**.', target: U('act-group'), place: 'bottom', require: all(tab('Modify'), (c) => { if (c.app.selection.length < 2) c.app.select(c.pieces().map((p) => p.id)); }),
      needs: { pieces: (c) => c.pieces().map((p) => p.id), what: 'all three boards', title: 'Select all three boards first.', why: 'Group puts the selected pieces together.', then: 'Press Ctrl+A, or click one and hold Shift for the others.', noun: 'Boards' },
      done: (c) => { const ids = new Set(c.pieces().map((p) => p.assemblyId)); return c.pieces().length >= 3 && ids.size === 1 && !ids.has(undefined) && !ids.has(null as never); },
      showMe: (c) => { c.app.dispatch({ type: 'group', ids: c.pieces().map((p) => p.id), name: 'Practice frame' }, 'Group'); } },
    { id: 'undo', kind: 'undo', title: 'Undo', body: 'Every change can be taken back, one step at a time.', action: 'Click **Undo** (or press **Ctrl+Z**).', target: U('undo'), place: 'bottom',
      done: (c) => c.app.history.future.length > c.base.future, showMe: async () => { await press('undo'); } },
    { id: 'redo', kind: 'undo', title: 'Redo', body: 'And put back again.', action: 'Click **Redo** (or press **Ctrl+Y**).', target: U('redo'), place: 'bottom',
      require: (c) => { if (!c.app.history.future.length && c.app.history.past.length) c.app.undo(); },
      done: (c) => c.app.history.future.length < c.base.future, showMe: async () => { await press('redo'); } },
    info('done', 'Your first assembly', 'Three 2×10s, set out 16" on centre and grouped — placed by typing real sizes, not by eye.', undefined, { place: 'center' }),
  ],
};
