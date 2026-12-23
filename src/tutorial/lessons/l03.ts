import { practiceDeck } from '../practice';
import type { Ctx, Lesson } from '../types';
import { P, PM, U, VIEW, all, attr, info, layerState, lookAt, onlySel, panels, press, selectByName, selectTool, tab, typeIn } from './kit';

const BOARD = 'Deck board (straight) #5';
const JOIST = 'Joist A';
const partsPage = async () => { if (attr('left-tab-parts', 'aria-selected') !== 'true') await press('left-tab-parts'); };
const layersPage = () => { if (attr('left-tab-layers', 'aria-selected') !== 'true') void press('left-tab-layers'); };
const walkway = (c: Ctx) => { const a = Object.values(c.project.assemblies).find((x) => x.name === 'Pool walkway — framing'); return a ? c.pieces((p) => p.assemblyId === a.id).map((p) => p.id) : []; };

export const lesson3: Lesson = {
  id: 'inspecting', number: 3, title: 'Inspecting the deck', minutes: '4–6 min',
  blurb: 'Read the size of any piece, lift the decking off, find a joist by name, and put everything back.',
  setup: practiceDeck,
  steps: [
    { id: 'select-board', kind: 'select', title: 'Pick a deck board', body: 'Every piece in the drawing is a real piece of lumber with its own sizes.', action: 'Click the outlined deck board.', target: P(BOARD), place: 'left', require: all(panels, selectTool, (c) => { if (c.app.selection.length) c.app.select([]); }),
      camera: lookAt([BOARD], [-0.5, -1, 0.9]),
      done: (c) => c.selected().length === 1 && c.selected()[0]!.kind === 'decking',
      wrong: (c) => { const s = c.selected()[0]; return s && s.kind !== 'decking' ? `That is “${s.name}”, not a deck board. Click the outlined board on the deck surface.` : null; },
      enter: (c) => { c.memo.board = c.named(BOARD)?.id; }, showMe: (c) => selectByName(c, BOARD) },
    info('nominal', 'Nominal and actual size', 'This is a **5/4 × 6** deck board. That is the name at the lumber yard; the true size is **1" × 5-1/2"**, and that is what Timberwright draws and measures with.', U('prop-thickness'), { place: 'left', require: (c) => { panels(c); if (c.selected()[0]?.kind !== 'decking') selectByName(c, BOARD); } }),
    info('position', 'Where it sits', 'The start corner is measured from the job’s zero point: left/right, front/back, and height above the ground. These boxes can be typed in to move the piece exactly.', U('prop-pos-x'), { place: 'left' }),
    { id: 'hide-one', kind: 'button', title: 'Lift one board out', body: 'Hiding a piece takes it out of view without removing it from the job.', action: 'Open **Modify** and click **Hide** (or press the **H** key).', target: U('act-hide'), place: 'bottom',
      require: all(tab('Modify'), (c) => { const id = c.memo.board as string | undefined; if (id && !c.app.selection.includes(id) && !c.project.components[id]?.hidden) c.app.select([id]); }),
      done: (c) => c.pieces((p) => p.kind === 'decking' && !!p.hidden).length > 0, showMe: async () => { await press('act-hide'); } },
    { id: 'see-through', kind: 'layer', title: 'See through the decking', body: 'A whole layer can be changed at once. One click on its button makes it see-through.', action: 'Click the **Decking** button once.', target: U('layer-decking-state'), place: 'right', require: all(panels, layersPage),
      done: (c) => layerState(c, 'decking') === 'transparent', wrong: (c) => (layerState(c, 'decking') === 'hidden' ? 'That is hidden — one click too many. Click again until it reads “See-thru”.' : null),
      showMe: (c) => { c.app.dispatch({ type: 'setLayerState', layerId: 'decking', state: 'transparent' }, 'Layer'); } },
    { id: 'hide-layer', kind: 'layer', title: 'Take the decking off', body: 'Click the same button again and the layer is hidden altogether.', action: 'Click the **Decking** button again so it reads **Hidden**.', target: U('layer-decking-state'), place: 'right', require: all(panels, layersPage),
      done: (c) => layerState(c, 'decking') === 'hidden', showMe: (c) => { c.app.dispatch({ type: 'setLayerState', layerId: 'decking', state: 'hidden' }, 'Layer'); } },
    info('framing', 'The frame underneath', 'With the decking off you can see the joists, rims and beams. Turn the view if you like — it works during lessons too.', VIEW, { place: 'left' }),
    { id: 'parts', kind: 'panel', title: 'Find a piece by name', body: 'The Parts page lists every piece.', action: 'Click **Parts**.', target: U('left-tab-parts'), place: 'right', require: panels,
      done: () => attr('left-tab-parts', 'aria-selected') === 'true', showMe: partsPage },
    { id: 'search', kind: 'entry', title: 'Search the list', body: 'Type part of a name in the search box to narrow the list.', action: 'Type **Joist A** in the search box.', target: U('parts-filter'), place: 'right', require: all(panels, () => { void partsPage(); }),
      done: (c) => (c.text('parts-filter') ?? '').trim().toLowerCase() === 'joist a',
      showMe: async () => { await partsPage(); const i = document.querySelector<HTMLInputElement>('[data-testid="parts-filter"]'); if (i) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, 'Joist A'); i.dispatchEvent(new Event('input', { bubbles: true })); } } },
    { id: 'pick-joist', kind: 'select', title: 'Select the joist', body: 'Clicking a name selects that piece in the drawing — handy for pieces that are hard to click.', action: 'Click **Joist A** in the list.', target: [U(`part-row-${JOIST}`), P(JOIST)], place: 'right',
      done: (c) => onlySel(c, JOIST), wrong: (c) => { const s = c.selected()[0]; return s && s.name !== JOIST ? `That is “${s.name}”. Click the row that says exactly “Joist A”.` : null; },
      camera: lookAt([JOIST], [-0.4, -1, 1.1]), showMe: (c) => selectByName(c, JOIST) },
    info('joist-length', 'Read its length', 'Joist A is a **2 × 10**, true size 1-1/2" × 9-1/4". Its stock length is shown here: **18\' 5"**. Remember: this is a preliminary figure, not a field measurement.', U('prop-length'), { place: 'left', require: (c) => { panels(c); if (!onlySel(c, JOIST)) selectByName(c, JOIST); } }),
    { id: 'multi', kind: 'select', title: 'Select more than one', body: 'Hold **Shift** and click to add to the selection — in the list or in the drawing.', action: 'Hold **Shift** and click **Joist A #2** in the list.', target: U('part-row-Joist A #2'), place: 'right', require: (c) => { if (!c.app.selection.length) selectByName(c, JOIST); },
      done: (c) => c.app.selection.length >= 2, hint: 'Keep the Shift key held down while you click the second name.', showMe: (c) => selectByName(c, JOIST, 'Joist A #2') },
    { id: 'pick-group', kind: 'select', title: 'Select a whole assembly', body: 'Pieces are grouped into assemblies. Clicking an assembly name selects everything in it.', action: 'Clear the search box, then click **Pool walkway — framing**.', target: [U('asm-Pool walkway — framing'), U('parts-filter')], place: 'right',
      require: all(panels, () => { void partsPage(); }),
      done: (c) => { const w = walkway(c); return w.length > 0 && c.app.selection.length === w.length && w.every((id) => c.app.selection.includes(id)); },
      hint: 'The assembly names only show when the search box is empty.',
      showMe: async (c) => { await partsPage(); await typeIn('parts-filter', ''); c.app.select(walkway(c)); } },
    { id: 'isolate', kind: 'button', title: 'Show only that assembly', body: '**Isolate** hides everything except what is selected.', action: 'Open **Modify** and click **Isolate**.', target: U('act-isolate'), place: 'bottom', require: all(tab('Modify'), (c) => { if (!c.app.selection.length && !c.app.isolate) c.app.select(walkway(c)); }),
      done: (c) => !!c.app.isolate?.ids?.length, showMe: async () => { await press('act-isolate'); } },
    info('ring', 'The framing around the pool', 'Sixteen straight sections carry the walkway around the round pool: an inner and outer rim, short joists between them, and a beam on posts. Turn the view to look it over.', PM('ring'), { place: 'left', enter: (c) => { c.memo.ring = walkway(c); }, camera: (c) => c.vp?.framingFor(walkway(c), [-0.3, -1, 1.2]) ?? null }),
    { id: 'unisolate', kind: 'button', title: 'Bring the rest back', body: 'The same button now reads **Show all again**.', action: 'Click **Show all again**.', target: U('act-isolate'), place: 'bottom', require: tab('Modify'),
      done: (c) => !c.app.isolate, showMe: async () => { await press('act-isolate'); } },
    { id: 'only', kind: 'layer', title: 'One layer by itself', body: 'The **Only** button beside a layer shows that layer alone — all the posts, say.', action: 'Open **Layers** and click **Only** beside Posts.', target: U('layer-posts-only'), place: 'right', require: all(panels, layersPage),
      done: (c) => c.app.isolate?.layer === 'posts', showMe: async () => { await press('layer-posts-only'); } },
    { id: 'restore', kind: 'layer', title: 'Put the finished deck back', body: '**Show everything** turns every layer back on. **Unhide all** (Modify tab) brings back single pieces you hid.', action: 'Click **Show everything**, then **Modify → Unhide all**.', target: [U('layers-show-all'), U('act-unhide')], place: 'right', require: all(panels, layersPage, tab('Modify')),
      done: (c) => !c.app.isolate && c.project.layers.every((l) => l.state === 'visible') && c.pieces((p) => !!p.hidden).length === 0,
      wrong: (c) => (!c.app.isolate && c.project.layers.every((l) => l.state === 'visible') && c.pieces((p) => !!p.hidden).length > 0 ? 'Layers are back. One board is still hidden — click Unhide all on the Modify tab.' : null),
      showMe: async () => { await press('layers-show-all'); await press('act-unhide'); } },
    info('done', 'That is inspecting', 'You lifted the decking, found a joist by name, read its size and put the deck back — without changing a single piece.', undefined, { place: 'center' }),
  ],
};
