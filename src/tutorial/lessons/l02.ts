import { practiceDeck } from '../practice';
import { reducedMotion } from '../engine';
import type { Ctx, Lesson } from '../types';
import { U, VIEW, all, info, press, selectTool, tab, turnCamera, viewIs } from './kit';

const POST = 'Yard-side rail post 2';
const viewStep = (v: 'overhead' | 'front' | 'underneath' | 'isometric' | 'overall', label: string, body: string) => ({
  id: `view-${v}`, kind: 'view' as const, title: label, body, action: `Click **${label}**.`, target: U(`view-${v}`), place: 'bottom' as const, require: tab('View'),
  done: (c: Ctx) => viewIs(c, v), showMe: async () => { await press(`view-${v}`); },
});
const focusedOn = (c: Ctx) => {
  const id = c.app.selection[0]; const now = c.vp?.cameraState(); const f = id && c.vp?.framingFor([id]);
  return !!(now && f && Math.hypot(now.target[0] - f.target[0], now.target[1] - f.target[1], now.target[2] - f.target[2]) < 2);
};

export const lesson2: Lesson = {
  id: 'moving-around', number: 2, title: 'Moving around your project', minutes: '3–5 min',
  blurb: 'Turn, slide and zoom the drawing with a mouse or a laptop touchpad, and jump to set views.',
  setup: practiceDeck,
  steps: [
    info('intro', 'Walk around the job', 'You look at the drawing the way you would walk around a job: turn to see another side, step sideways, step closer. Nothing you do here moves any lumber — only your viewpoint.', VIEW, { figure: 'mouse', place: 'center' }),
    { id: 'rotate', kind: 'camera', title: 'Turn the view', body: '**Mouse:** hold the left button over an empty part of the drawing and move the mouse. **Touchpad:** press and hold the left pad button (or press the pad down) and slide a finger.', action: 'Turn the view until you can see another side of the deck.', target: VIEW, place: 'left', require: selectTool,
      done: (c) => c.cam.turnedDeg >= 20, hint: 'Start the drag on the ground or sky, not on a button. Keep the button held while you move.', showMe: (c) => turnCamera(c, 40) },
    { id: 'pan', kind: 'camera', title: 'Slide the view', body: '**Mouse:** hold the right button and drag. **Touchpad:** hold **Ctrl**, press the left pad button and slide. The job slides sideways without turning.', action: 'Slide the deck a little to one side.', target: VIEW, place: 'left',
      done: (c) => c.cam.panned >= 20, hint: 'On a touchpad with no right button, hold the Ctrl key and drag with the left button.',
      showMe: (c) => { const s = c.vp?.cameraState(); if (s && c.vp) c.vp.moveCamera([s.position[0] + 60, s.position[1], s.position[2]], [s.target[0] + 60, s.target[1], s.target[2]], reducedMotion()); } },
    { id: 'zoom', kind: 'camera', title: 'Step closer or back', body: '**Mouse:** roll the wheel. **Touchpad:** slide two fingers up or down. The **+** and **−** buttons at the top left of the drawing do the same.', action: 'Zoom in or out.', target: [U('vp-zoom-in'), VIEW], place: 'left',
      done: (c) => c.cam.zoom >= 1.25 || c.cam.zoom <= 0.8, showMe: async () => { await press('vp-zoom-in'); await press('vp-zoom-in'); } },
    { id: 'select', kind: 'select', title: 'Pick up a piece', body: 'A single click on a piece selects it. It gets an orange outline and its sizes appear in Details.', action: 'Click any one piece of the deck.', target: VIEW, place: 'left',
      require: all(selectTool, (c) => { if (c.app.selection.length) c.app.select([]); }),
      done: (c) => c.app.selection.length === 1, showMe: (c) => { const p = c.named(POST); if (p) c.app.select([p.id]); } },
    { id: 'focus', kind: 'camera', title: 'Zoom to one piece', body: 'To look closely at one piece, **double-click** it. The key **F** does the same for whatever is selected.', action: 'Double-click the piece you selected (or press F).', target: VIEW, place: 'left',
      require: (c) => { if (!c.app.selection.length) { const p = c.named(POST); if (p) c.app.select([p.id]); } },
      done: focusedOn, hint: 'Two quick clicks on the same piece. Or click it once and press the F key.', showMe: (c) => { const id = c.app.selection[0]; const f = id && c.vp?.framingFor([id]); if (f && c.vp) c.vp.fit([id!]); } },
    { id: 'fit', kind: 'button', title: 'Fit all — the way home', body: '**Fit all** brings the whole job back into view. If you ever lose the drawing, this is the button.', action: 'Click **Fit all**.', target: U('view-fit'), place: 'bottom', require: tab('View'),
      done: (c) => c.clicked(/^(view-fit|vp-fit)$/) || (c.clicked('key:f') && c.app.selection.length === 0), showMe: async () => { await press('view-fit'); } },
    viewStep('overhead', 'Overhead', 'Straight down, like a plan drawing.'),
    viewStep('front', 'Front', 'Level, looking at the job from the yard side — an elevation.'),
    viewStep('underneath', 'Underneath', 'From below, to see posts, beams and joists.'),
    viewStep('isometric', 'Isometric', 'A corner view that shows three sides at once.'),
    viewStep('overall', 'Overall', 'The general view you started with.'),
    { id: 'ortho', kind: 'button', title: 'Perspective and parallel', body: 'Normally things farther away look smaller, as they do by eye. **Parallel** view removes that, so equal lengths look equal — best with Overhead or Front when you want a true plan.', action: 'Click **Perspective** to switch to the parallel view.', target: U('view-ortho'), place: 'bottom',
      require: all(tab('View'), (c) => { if (c.app.ortho) c.app.set({ ortho: false }); }), done: (c) => c.app.ortho, showMe: async () => { await press('view-ortho'); } },
    { id: 'persp', kind: 'button', title: 'Back to perspective', body: 'The button now reads **Parallel**.', action: 'Click it again to go back.', target: U('view-ortho'), place: 'bottom',
      require: all(tab('View'), (c) => { if (!c.app.ortho) c.app.set({ ortho: true }); }), done: (c) => !c.app.ortho, showMe: async () => { await press('view-ortho'); } },
    info('lost', 'If you get lost', 'Three ways back: **Fit all** (or the **F** key with nothing selected), the **Overall** view, or **Reset** here — which also puts the display back to normal. None of them changes the job.', U('view-reset'), { place: 'bottom', require: tab('View') }),
  ],
};
