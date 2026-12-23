import { cutPractice } from '../practice';
import type { Ctx, Lesson } from '../types';
import { P, U, all, cut, info, lengthIn, near, onlySel, openTool, ops, panels, press, selectByName, selectTool, typeIn } from './kit';

const pick = (name: string) => ({
  id: `select-${name.slice(-1).toLowerCase()}`, kind: 'select' as const, title: `Select ${name}`, body: 'Cuts are made on the selected board.', action: `Click **${name}** (outlined).`, target: P(name), place: 'top' as const,
  done: (c: Ctx) => onlySel(c, name), wrong: (c: Ctx) => { const s = c.selected()[0]; return s && s.name !== name ? `That is ${s.name}. Click ${name} — the one with the bright outline.` : null; },
  showMe: (c: Ctx) => selectByName(c, name),
});
const crossOpen = (name: string) => async (c: Ctx) => { if (!onlySel(c, name)) selectByName(c, name); await openTool(c, 'Cut', 'cut-cross'); };
const needCross = (name: string) => (c: Ctx) => { panels(c); if (!onlySel(c, name)) selectByName(c, name); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); if (c.app.tool !== 'cut-cross') c.app.setTool('cut-cross'); };
const cross = (c: Ctx, name: string) => ops(c.named(name), 'crosscut');
/** The crosscut made on this board during the current step (not one that was already there). */
const madeCut = (c: Ctx, name: string) => { const p = c.named(name), was = p && c.base.project.components[p.id]; const l = cross(c, name).filter((x) => !was?.ops.some((b) => b.id === x.id)); return l[l.length - 1]; };
const angled = (name: string, miter: number, bevel: number) => (c: Ctx) => {
  const p = c.named(name); if (!p) return false;
  const o = cross(c, name).find((x) => near(Math.abs(x.miter), miter, 0.01) && near(Math.abs(x.bevel), bevel, 0.01));
  if (!o) return false;
  const g = cut(p); return g.ok && g.volume < g.full - 0.5; // the solid really lost material
};
const wrongAngle = (name: string, miter: number, bevel: number) => (c: Ctx) => {
  const o = madeCut(c, name);
  return o ? `That cut is ${Math.abs(o.miter)}° miter, ${Math.abs(o.bevel)}° bevel. Press Undo, set Miter ${miter}° and Bevel ${bevel}°, and cut again.` : null;
};

export const lesson6: Lesson = {
  id: 'cutting', number: 6, title: 'Cutting and shaping lumber', minutes: '7–9 min',
  blurb: 'Crosscut, miter, bevel and compound cuts, a notch and a hole — with a preview before every cut.',
  setup: cutPractice,
  limits: ['No saw-kerf allowance is taken: a cut removes no width of its own.', 'Cuts are straight planes, rectangular notches and round holes. Curved cuts are only made by trimming to a layout circle.', 'Angles are saw settings from square (0° is a square cut). Timberwright does not work out compound angles for you from a roof pitch.'],
  steps: [
    info('intro', 'Every cut is written on the board', 'Timberwright keeps the full stock length and a list of cuts made to it. Any cut can be changed, switched off or removed later — the board is never “used up”.', undefined, { place: 'center' }),
    pick('Board A'),
    { id: 'crosscut', kind: 'button', title: 'The crosscut saw', body: 'One tool makes square cuts, miters and bevels.', action: 'Click **Cut**, then **Crosscut / miter / bevel**.', target: [U('tool-cut-cross'), U('tab-cut')], place: 'bottom', require: (c) => { if (!onlySel(c, 'Board A')) selectByName(c, 'Board A'); },
      done: (c) => c.app.tool === 'cut-cross', showMe: crossOpen('Board A') },
    { id: 'cut-at', kind: 'entry', title: 'Where to cut', body: 'Distances are measured along the board from its **start end**. Board A is 8 ft long.', action: "Type **7'** in **Cut at** and press **Enter**.", target: U('cut-at'), place: 'left', require: needCross('Board A'),
      done: (c) => near(lengthIn(c, 'cut-at') ?? 0, 84, 1e-6) && c.typed('cut-at') !== null, showMe: async () => { await typeIn('cut-at', "7'"); } },
    info('preview', 'Look before you cut', 'The **red** part in the drawing is the waste that will come off. Everything else is kept. The figures here give the kept length.', U('cut-readout'), { place: 'left', require: needCross('Board A') }),
    { id: 'make', kind: 'machining', title: 'Make the cut', body: 'Nothing changes until you press the button.', action: 'Click **Make the cut**.', target: U('cut-apply'), place: 'left', require: needCross('Board A'),
      done: (c) => { const p = c.named('Board A'); return !!p && cross(c, 'Board A').some((o) => near(o.at, 84, 1e-6) && o.miter === 0 && o.bevel === 0) && near(cut(p).length, 84, 0.01); },
      wrong: (c) => { const o = madeCut(c, 'Board A'); return o ? `That cut is ${Number((o.at / 12).toFixed(3))} ft from the start end${o.miter || o.bevel ? `, at ${Math.abs(o.miter)}° miter and ${Math.abs(o.bevel)}° bevel` : ''}. This exercise needs a square cut at 7 ft. Press Undo, type 7' in Cut at, and cut again.` : null; },
      showMe: async () => { await typeIn('cut-at', "7'"); await typeIn('cut-miter', '0'); await typeIn('cut-bevel', '0'); await press('cut-apply'); } },
    { ...pick('Board B'), require: selectTool },
    { id: 'miter', kind: 'machining', title: 'A 45° miter', body: 'A **miter** angles the cut across the wide face — the saw swings on its table.', figure: 'miter', action: 'Open **Crosscut / miter / bevel**, set **Miter** to **45**, press **Enter**, then **Make the cut**.', target: [U('cut-miter'), U('cut-apply'), U('tool-cut-cross')], place: 'left',
      require: (c) => { panels(c); if (!onlySel(c, 'Board B')) selectByName(c, 'Board B'); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); },
      done: angled('Board B', 45, 0), wrong: wrongAngle('Board B', 45, 0),
      showMe: async (c) => { await crossOpen('Board B')(c); await typeIn('cut-miter', '45'); await typeIn('cut-bevel', '0'); await press('cut-apply'); } },
    { ...pick('Board D'), require: selectTool },
    { id: 'bevel', kind: 'machining', title: 'A 30° bevel', body: 'A **bevel** tilts the blade through the thickness.', figure: 'bevel', action: 'Set **Miter** to **0** and **Bevel** to **30**, then **Make the cut**.', target: [U('cut-bevel'), U('cut-apply'), U('tool-cut-cross')], place: 'left',
      require: (c) => { panels(c); if (!onlySel(c, 'Board D')) selectByName(c, 'Board D'); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); },
      done: angled('Board D', 0, 30), wrong: wrongAngle('Board D', 0, 30),
      showMe: async (c) => { await crossOpen('Board D')(c); await typeIn('cut-miter', '0'); await typeIn('cut-bevel', '30'); await press('cut-apply'); } },
    { ...pick('Board C'), require: selectTool },
    { id: 'compound', kind: 'machining', title: 'A compound cut', body: 'Miter and bevel together make a **compound** cut. The figures show the long and short points.', action: 'Set **Miter** to **30** and **Bevel** to **20**, then **Make the cut**.', target: [U('cut-miter'), U('cut-bevel'), U('cut-apply'), U('tool-cut-cross')], place: 'left',
      require: (c) => { panels(c); if (!onlySel(c, 'Board C')) selectByName(c, 'Board C'); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); },
      done: angled('Board C', 30, 20), wrong: wrongAngle('Board C', 30, 20),
      showMe: async (c) => { await crossOpen('Board C')(c); await typeIn('cut-miter', '30'); await typeIn('cut-bevel', '20'); await press('cut-apply'); } },
    { ...pick('Practice post'), id: 'select-post', require: selectTool },
    { id: 'notch', kind: 'machining', title: 'Notch the post', body: 'A notch is a rectangular cut-out — a beam seat, here: 5-1/2" long and 1-1/2" deep at the start end.', action: 'Click **Notch**, check the red preview, then **Cut the notch**.', target: [U('notch-apply'), U('tool-cut-notch')], place: 'left',
      require: (c) => { panels(c); if (!onlySel(c, 'Practice post')) selectByName(c, 'Practice post'); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); },
      done: (c) => { const p = c.named('Practice post'); return !!p && ops(p, 'notch').length >= 1 && cut(p).volume < cut(p).full - 1; },
      showMe: async (c) => { selectByName(c, 'Practice post'); await openTool(c, 'Cut', 'cut-notch'); await press('notch-apply'); } },
    { id: 'hole', kind: 'machining', title: 'Drill a bolt hole', body: 'A round hole: 1/2" across, 6" from the start end, through the top face.', action: 'Click **Drill**, then the **Drill** button.', target: [U('hole-apply'), U('tool-cut-hole')], place: 'left',
      require: (c) => { panels(c); if (!onlySel(c, 'Practice post')) selectByName(c, 'Practice post'); if (c.app.ribbon !== 'Cut') c.app.set({ ribbon: 'Cut' }); },
      done: (c) => ops(c.named('Practice post'), 'hole').length >= 1,
      showMe: async (c) => { selectByName(c, 'Practice post'); await openTool(c, 'Cut', 'cut-hole'); await press('hole-apply'); } },
    { id: 'edit', kind: 'property', title: 'Change a cut afterwards', body: 'The cuts on a board are listed in Details, in the order they were made. Board A was cut at 7 ft.', action: "Click **Done**, select **Board A**, and change its cut’s **Cut at** to **6'**.", target: [U('op-0-at'), P('Board A'), U('tool-done')], place: 'left',
      done: (c) => { const p = c.named('Board A'); return !!p && cross(c, 'Board A').some((o) => near(o.at, 72, 1e-6)) && near(cut(p).length, 72, 0.01); },
      wrong: (c) => { const was = c.base.project.components[c.named('Board A')?.id ?? '']; const o = cross(c, 'Board A').find((x) => { const b = was?.ops.find((y) => y.id === x.id); return !!b && b.type === 'crosscut' && !near(b.at, x.at, 1e-6) && !near(x.at, 72, 1e-6); }); return o ? `That moved the cut to ${Number((o.at / 12).toFixed(3))} ft, not 6 ft. Type 6' in the Cut at box of the listed cut.` : null; },
      hint: 'The list of cuts only shows when the Select tool is in use — click Done on the tool first, then click Board A.',
      showMe: async (c) => { c.app.setTool('select'); selectByName(c, 'Board A'); await new Promise((r) => setTimeout(r, 60)); await typeIn('op-0-at', "6'"); } },
    { id: 'off', kind: 'property', title: 'Switch a cut off', body: 'A cut can be switched off without losing it — the board goes back to full length, and the cut is still on the list.', action: 'Click **In use** on Board A’s cut to switch it off.', target: U('op-0-enabled'), place: 'left', require: all(panels, selectTool, (c) => { if (!onlySel(c, 'Board A')) selectByName(c, 'Board A'); }),
      done: (c) => { const p = c.named('Board A'); return !!p && p.ops.length >= 1 && p.ops.every((o) => !o.enabled) && near(cut(p).length, 96, 0.01); },
      showMe: async () => { await press('op-0-enabled'); } },
    { id: 'remove', kind: 'property', title: 'Remove a cut', body: '**Remove** takes the cut off the list altogether.', action: 'Click **Remove** on the cut.', target: U('op-0-remove'), place: 'left', require: all(panels, selectTool, (c) => { if (!onlySel(c, 'Board A')) selectByName(c, 'Board A'); }),
      done: (c) => c.named('Board A')?.ops.length === 0, showMe: async () => { await press('op-0-remove'); } },
    { id: 'undo', kind: 'undo', title: 'And Undo brings it back', body: 'Removing a cut is a change like any other.', action: 'Click **Undo**.', target: U('undo'), place: 'bottom',
      done: (c) => (c.named('Board A')?.ops.length ?? 0) >= 1 && c.app.history.future.length > 0, showMe: async () => { await press('undo'); } },
    info('done', 'Cut list, not sawdust', 'You made six kinds of cut and changed one afterwards. **Finished length** in Details always comes from the true cut shape.', undefined, { place: 'center' }),
  ],
};
