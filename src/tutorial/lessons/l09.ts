import { makeCtx } from '../engine';
import { practiceDeck } from '../practice';
import type { Ctx, Lesson } from '../types';
import { P, U, all, attr, info, layerState, near, onlySel, openTool, panels, press, selectByName, selectTool, tab, typeIn, viewIs, wait } from './kit';

const POST = 'Main beam post 2';
const REG = 'Main beam line — distance out from house wall';
const post = (c: Ctx) => c.named(POST);
const x0 = (c: Ctx) => c.memo.x0 as number;
const reg = (c: Ctx) => Object.values(c.project.measurements).find((m) => m.name === REG);
const partsPage = async () => { if (attr('left-tab-parts', 'aria-selected') !== 'true') await press('left-tab-parts'); };
const needPost = (c: Ctx) => { panels(c); if (!onlySel(c, POST)) selectByName(c, POST); };

export const lesson9: Lesson = {
  id: 'modifying-deck', number: 9, title: "Changing Kristen's Deck", minutes: '7–9 min',
  blurb: 'Move a post, lock it, look under the decking, and see what happens when a site measurement disagrees with a piece you have fixed.',
  setup: practiceDeck,
  limits: ['Timberwright flags pieces that disagree with a changed measurement. It does not decide which is right, and it does not check that a moved post still carries its beam.', 'Statuses such as “field-verified” are your own record. Timberwright cannot confirm a measurement was taken.'],
  steps: [
    info('intro', 'A preliminary drawing', "Kristen's Deck was drawn from a sketch and a few stated sizes. Every figure in it is an assumption until someone puts a tape on it. This lesson changes a few things the way you would after a site visit.", undefined, { place: 'center' }),
    { id: 'find', kind: 'select', title: 'Find a post', body: 'The main beam, out by the pool, sits on a row of posts.', action: 'Open **Parts**, type **Main beam post 2** in the search box and click its name.', target: [U(`part-row-${POST}`), U('parts-filter'), U('left-tab-parts')], place: 'right', require: all(panels, selectTool),
      enter: (c) => { c.memo.x0 = post(c)?.placement.position[0]; },
      done: (c) => onlySel(c, POST), wrong: (c) => { const s = c.selected()[0]; return s && s.name !== POST ? `That is “${s.name}”. Find “Main beam post 2”.` : null; },
      camera: (c) => c.vp?.framingFor([post(c)?.id ?? ''].filter(Boolean), [-0.6, -1, 0.5]) ?? null,
      showMe: async (c) => { await partsPage(); selectByName(c, POST); } },
    { id: 'move', kind: 'build', title: 'Move it 6" toward the house', body: 'The house is to the **right** in this drawing, so toward the house is a positive “right” distance.', action: 'Click **Modify → Move**. Type **6** in the first box (right), press **Enter**, and click **Move**.', target: [U('move-apply'), U('move-x'), U('tool-move'), U('tab-modify'), P(POST)], place: 'left', require: needPost,
      done: (c) => { const p = post(c); return !!p && near(p.placement.position[0], x0(c) + 6, 1e-6); },
      wrong: (c) => { const p = post(c); return p && !near(p.placement.position[0], x0(c), 1e-6) ? 'The post moved, but not 6" toward the house. Press Undo, then type 6 in the first box and 0 in the other two.' : null; },
      showMe: async (c) => { selectByName(c, POST); await openTool(c, 'Modify', 'move'); await typeIn('move-x', '6'); await typeIn('move-y', '0'); await typeIn('move-z', '0'); await press('move-apply'); } },
    { id: 'lock', kind: 'button', title: 'Lock it there', body: 'Say this post position has been settled on site. Locking it stops anything else from moving it.', action: 'Click **Lock**.', target: U('act-lock'), place: 'bottom', require: all(needPost, tab('Modify')),
      done: (c) => !!post(c)?.locked, showMe: async () => { await press('act-lock'); } },
    { id: 'hide-decking', kind: 'layer', title: 'Lift the decking', body: 'To check a joist you need to see it.', action: 'On **Layers**, click the **Decking** button until it reads **Hidden**.', target: U('layer-decking-state'), place: 'right', require: all(panels, selectTool, () => { if (attr('left-tab-layers', 'aria-selected') !== 'true') void press('left-tab-layers'); }),
      done: (c) => layerState(c, 'decking') === 'hidden', showMe: (c) => { c.app.dispatch({ type: 'setLayerState', layerId: 'decking', state: 'hidden' }, 'Layer'); } },
    { id: 'joist', kind: 'select', title: 'Check a joist', body: 'With the decking off, the joists can be clicked directly.', action: 'Click the outlined joist and read its **Stock length** in Details.', target: [P('Joist A #5'), U('prop-length')], place: 'left', require: all(panels, selectTool),
      camera: (c) => c.vp?.framingFor([c.named('Joist A #5')?.id ?? ''].filter(Boolean), [-0.4, -1, 1.1]) ?? null,
      done: (c) => c.selected().length === 1 && c.selected()[0]!.kind === 'joist',
      wrong: (c) => { const s = c.selected()[0]; return s && s.kind !== 'joist' ? `That is “${s.name}”. Click one of the long joists under where the decking was.` : null; },
      showMe: (c) => selectByName(c, 'Joist A #5') },
    { id: 'register', kind: 'panel', title: 'The measurement register', body: 'The sizes the whole drawing hangs on are kept in one list.', action: 'Click **Measure → Measurement register**.', target: [U('open-register'), U('tab-measure')], place: 'bottom',
      done: (c) => c.app.bottomTab === 'register', showMe: async (c) => { if (c.app.ribbon !== 'Measure') await press('tab-measure'); await press('open-register'); } },
    info('statuses', 'How sure is each figure?', 'Each entry carries a status: **estimated**, **owner-specified**, **proposed**, **conflicting** (two sources disagree) or **field-verified**. Only you can mark one verified — after taping it.', U('register-table'), { place: 'top', require: (c) => { if (c.app.bottomTab !== 'register') c.app.set({ bottomTab: 'register' }); } }),
    { id: 'conflict', kind: 'entry', title: 'A measurement changes', body: 'The main beam line is drawn 20\' 3" from the house, but the owner said 20\' 9". Change it and see what Timberwright does about the post you locked.', action: "Find **Main beam line — distance out from house wall** and type **20' 9\"** in its Value box. Press **Enter**.", target: U(`reg-value-${REG}`), place: 'top', require: (c) => { if (c.app.bottomTab !== 'register') c.app.set({ bottomTab: 'register' }); },
      done: (c) => !!c.app.pending,
      wrong: (c) => { const m = reg(c); return m && m.value !== 243 && !c.app.pending ? 'The value changed without a review, which means the post is not locked. Press Undo and go Back two steps.' : null; },
      hint: 'Scroll the list if you need to. The entry is marked “conflicting”.',
      showMe: async () => { document.querySelector(`[data-testid="reg-value-${REG}"]`)?.scrollIntoView({ block: 'center' }); await typeIn(`reg-value-${REG}`, "20' 9\""); } },
    { id: 'review', kind: 'project', title: 'Review before anything changes', body: 'Timberwright stops and lists what it would **not** change: your locked post. Nothing has moved yet. Here you would decide on site which is right — for now, back out.', action: 'Read the list, then click **Cancel — change nothing**.', target: [U('pending-box'), U('pending-cancel')], place: 'left', cardWidth: 326,
      done: (c) => !c.app.pending && reg(c)?.value === 243 && (c.clicked('pending-cancel') || c.app.history.future.length > c.base.future),
      wrong: (c) => (!c.app.pending && reg(c)?.value !== 243 ? 'That applied the change. Press Undo once to put the beam line back.' : null),
      showMe: async () => { await press('pending-cancel'); } },
    { id: 'undo', kind: 'undo', title: 'Undo the lock and the move', body: 'Put the post back where the drawing had it.', action: 'Click **Undo** until the post is back and unlocked (three times).', target: [U('undo'), P(POST)], place: 'bottom',
      done: (c) => { const p = post(c); return !!p && near(p.placement.position[0], x0(c), 1e-6) && !p.locked; },
      hint: 'Undo steps back one change at a time: the hidden decking, the lock, then the move.',
      showMe: async (c) => { for (let i = 0; i < 8; i++) { const p = makeCtx().named(POST); if (p && near(p.placement.position[0], x0(c), 1e-6) && !p.locked) break; await press('undo'); await wait(30); } } },
    { id: 'restore', kind: 'view', title: 'Put the view back', body: 'Leave the job the way you found it.', action: 'Click **View → Reset**, and make sure every layer is shown (**Layers → Show everything**).', target: [U('view-reset'), U('tab-view'), U('layers-show-all')], place: 'bottom', require: (c) => { panels(c); if (c.app.bottomTab !== 'none') c.app.set({ bottomTab: 'none' }); },
      done: (c) => c.project.layers.every((l) => l.state === 'visible') && !c.app.isolate && viewIs(c, 'overall', 15),
      showMe: async (c) => { if (c.app.ribbon !== 'View') await press('tab-view'); await press('view-reset'); if (attr('left-tab-layers', 'aria-selected') !== 'true') await press('left-tab-layers'); await press('layers-show-all'); } },
    info('done', 'Assumptions, written down', 'A drawing is only as good as its measurements. Keep the register honest: change a status to field-verified only when the tape says so, and let Timberwright show you what each change touches.', undefined, { place: 'center' }),
  ],
};
