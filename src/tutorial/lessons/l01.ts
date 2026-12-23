import { practiceDeck } from '../practice';
import type { Lesson } from '../types';
import { P, U, VIEW, all, attr, info, onlySel, panels, press, selectTool, tab } from './kit';

const POST = 'Yard-side rail post 2';
const tabStep = (name: string, body: string) => ({
  id: `tab-${name.toLowerCase()}`, kind: 'tab' as const, title: `The ${name} tab`, body, action: `Click **${name}** in the top bar.`, target: U(`tab-${name.toLowerCase()}`),
  done: (c: Parameters<NonNullable<Lesson['steps'][number]['done']>>[0]) => c.app.ribbon === name, showMe: async () => { await press(`tab-${name.toLowerCase()}`); },
});

export const lesson1: Lesson = {
  id: 'getting-started', number: 1, title: 'Getting to know Timberwright', minutes: '3–5 min',
  blurb: 'A walk around the workshop: the drawing, the tool tabs, the side panels and the status line.',
  setup: practiceDeck,
  steps: [
    info('welcome', 'A practice copy of a real job', "This is **Kristen's Deck**, opened as a practice copy. Nothing you do in a lesson touches your own projects. The drawing is a first sketch — every size in it still needs a tape put on it.", undefined, { place: 'center' }),
    info('drawing', 'The drawing', 'The middle of the screen is the job itself, drawn in three dimensions with real lumber sizes. You will turn it, zoom it and click pieces in it.', VIEW),
    info('topbar', 'The top bar', '**New**, **Open** and **Save** handle project files. **Undo** steps back through anything you do. The words to the right are tool tabs — each opens a row of tools, like drawers in a tool chest.', U('topbar'), { place: 'bottom' }),
    info('build', 'Build — add lumber', 'This row is the **Build** tab: posts, beams, joists, decking and plain lumber. Pick one to add a new piece to the job.', U('ribbon-build'), { place: 'bottom', require: tab('Build') }),
    tabStep('Layout', 'Layout lines are your chalk lines and string lines: points, lines, circles and offsets that lumber can be set to and cut to.'),
    tabStep('Modify', 'Move, turn, copy and line up pieces, and repeat them in rows or around a circle.'),
    tabStep('Cut', 'The saws: crosscut, miter, bevel, rip, notch and drill — plus cutting boards to a layout line.'),
    tabStep('Measure', 'The tape: distances and angles, and the lists of measurements and materials.'),
    tabStep('View', 'Look at the job from set directions — overhead, front, underneath — and choose how it is shown.'),
    tabStep('Export', 'Save a copy of the project, the materials list as a spreadsheet file, or a picture of the view.'),
    tabStep('Settings', 'How sizes are shown (nearest 1/16", for example), the grid, snapping, graphics speed and lumber sizes.'),
    info('examples', 'Examples', 'Three finished examples live here: this deck, a set of basic cuts and a circular walkway. Each was built with the same tools you are about to learn.', U('examples'), { place: 'bottom' }),
    info('left', 'The project panel', 'The left side lists what is in the job. It has three pages: **Layers**, **Parts** and **Layout**.', U('left-panel'), { place: 'right', require: panels }),
    info('layers', 'Layers', 'Layers sort the job by trade: footings, posts, beams, joists, decking, railings. Each one can be shown, made see-through or hidden — like lifting the decking to look at the frame.', U('left-tab-layers'), { place: 'right', require: all(panels, () => { if (attr('left-tab-layers', 'aria-selected') !== 'true') void press('left-tab-layers'); }) }),
    { id: 'parts', kind: 'panel', title: 'Parts', body: 'Parts lists every piece by name, grouped by assembly. Clicking a name selects that piece in the drawing.', action: 'Click **Parts**.', target: U('left-tab-parts'), place: 'right', require: panels,
      done: () => attr('left-tab-parts', 'aria-selected') === 'true', showMe: async () => { await press('left-tab-parts'); } },
    { id: 'layout-refs', kind: 'panel', title: 'Layout', body: 'Layout lists the chalk lines and the repeating patterns in this job — the pool circle and the walkway outline are here.', action: 'Click **Layout**.', target: U('left-tab-layout'), place: 'right', require: panels,
      done: () => attr('left-tab-layout', 'aria-selected') === 'true', showMe: async () => { await press('left-tab-layout'); } },
    { id: 'details', kind: 'select', title: 'The Details panel', body: 'The right side shows the sizes, position and cuts of whatever is selected — and lets you change them.', action: 'Click the outlined rail post in the drawing.', target: [P(POST), U('right-panel')], place: 'left',
      require: all(panels, selectTool, (c) => { if (c.app.selection.length) c.app.select([]); }),
      done: (c) => onlySel(c, POST),
      wrong: (c) => { const s = c.selected()[0]; return s && s.name !== POST ? `That is “${s.name}”. Click the post with the bright outline.` : null; },
      hint: 'The post has a bright blue outline at the near edge of the new deck. Click right on it.',
      showMe: (c) => { const p = c.named(POST); if (p) c.app.select([p.id]); } },
    info('details-read', 'Reading a piece', 'A 6×6 post: the true size is 5-1/2" square. **Stock length** is the piece as bought; **Finished length** is what is left after cuts.', U('prop-length'), { place: 'left', require: (c) => { panels(c); const p = c.named(POST); if (p && !onlySel(c, POST)) c.app.select([p.id]); } }),
    info('status', 'The status line', 'The bottom line tells you what is selected, how finely sizes are shown, whether **Snap** is on, and whether your work is saved. **Lists** opens the materials and measurement lists.', U('statusbar'), { place: 'top' }),
    info('compass', 'Which way is up', 'This dial always shows the directions: **Up**, **Right** and **Back**. In this job the house is to the right and the pool to the left.', U('compass'), { place: 'left' }),
    { id: 'collapse', kind: 'panel', title: 'More room for the drawing', body: 'Either side panel folds away when you want a bigger drawing.', action: 'Click the **«** mark to fold the left panel away.', target: U('left-collapse'), place: 'right', require: panels,
      done: (c) => !c.app.leftOpen, showMe: async () => { await press('left-collapse'); } },
    { id: 'expand', kind: 'panel', title: 'Bring it back', body: 'A folded panel leaves a thin strip with a mark on it.', action: 'Click the **»** mark to bring the panel back.', target: U('left-expand'), place: 'right',
      require: (c) => { if (c.app.leftOpen) c.app.set({ leftOpen: false }); },
      done: (c) => c.app.leftOpen, showMe: async () => { await press('left-expand'); } },
    { id: 'reset', kind: 'button', title: 'Reset the workspace', body: 'If the screen ever gets in a muddle — panels closed, odd view — this puts it back the way it started. It never changes the project.', action: 'Click **Reset workspace**.', target: U('reset-workspace'), place: 'bottom', require: tab('Settings'),
      done: (c) => c.clicked('reset-workspace'), showMe: async () => { await press('reset-workspace'); } },
    { id: 'find-cut', kind: 'tab', title: 'Your turn: find the saws', body: 'No highlight this time.', action: 'Open the tab that holds the saws.', place: 'center', require: tab('Build'),
      done: (c) => c.app.ribbon === 'Cut', wrong: (c) => (c.app.ribbon !== 'Build' && c.app.ribbon !== 'Cut' ? `That is ${c.app.ribbon}. The saws are under Cut.` : null), hint: 'It is the tab named Cut, in the top bar.', showMe: async () => { await press('tab-cut'); } },
    { id: 'find-parts', kind: 'panel', title: 'Your turn: the list of pieces', body: 'Now the list that names every piece in the job.', action: 'Open that page in the left panel.', place: 'center',
      require: all(panels, () => { if (attr('left-tab-parts', 'aria-selected') === 'true') void press('left-tab-layers'); }),
      done: () => attr('left-tab-parts', 'aria-selected') === 'true', hint: 'It is the page named Parts at the top of the left panel.', showMe: async () => { await press('left-tab-parts'); } },
    { id: 'find-piece', kind: 'select', title: 'Your turn: pick up a piece', body: 'Last one.', action: 'Click any piece of the deck in the drawing so its sizes show in Details.', place: 'center',
      require: all(panels, selectTool, (c) => { if (c.app.selection.length) c.app.select([]); }),
      done: (c) => c.app.selection.length === 1, hint: 'Click directly on a board, post or rail in the drawing.', showMe: (c) => { const p = c.named(POST); if (p) c.app.select([p.id]); } },
  ],
};
