import { measurePractice } from '../practice';
import type { Ctx, Lesson } from '../types';
import { P, PTS, U, all, info, pickLabels, lengthIn, near, onlySel, openTool, panels, pickAt, selectByName, selectTool, tab, typeIn } from './kit';
import { parseLength } from '../../core/units/length';

const B = 'Practice board', SHIM = 'Steel shim plate';
const len = (c: Ctx) => c.named(B)?.stock.length ?? 0;
const typedIs = (c: Ctx, id: string, inches: number, form: RegExp) => { const t = c.typed(id); if (!t) return false; const r = parseLength(t.trim()); return r.ok && near(r.inches, inches, 1e-6) && form.test(t.trim()); };
const needBoard = all(panels, selectTool, (c: Ctx) => { if (!onlySel(c, B)) selectByName(c, B); });
const lengthStep = (id: string, text: string, inches: number, title: string, body: string) => ({
  id, kind: 'entry' as const, title, body, action: `Click the **Stock length** box, type **${text}** and press **Enter**.`, target: U('prop-length'), place: 'left' as const, require: needBoard,
  done: (c: Ctx) => near(len(c), inches, 1e-6),
  wrong: (c: Ctx) => (c.typed('prop-length') !== null && len(c) !== c.base.project.components[c.named(B)!.id]?.stock.length ? `That made the board ${c.text('prop-length')}. Type ${text} exactly and press Enter.` : null),
  hint: 'The foot mark is the apostrophe key, the inch mark is the double-quote key. A space between feet and inches is fine.',
  showMe: async () => { await typeIn('prop-length', text); },
});
const ENDS = (c: Ctx) => { const b = c.named(B); return b ? [[0, 0, 0], [b.stock.length, 0, 0]] as [number, number, number][] : []; };

export const lesson4: Lesson = {
  id: 'measuring', number: 4, title: 'Measuring and typing sizes', minutes: '5–7 min',
  blurb: 'Use the tape between two points, read rise and angle, and type feet, inches and fractions.',
  setup: measurePractice,
  limits: ['This lesson covers feet, inches and fractions. Metric sizes also work if you type the unit — 305mm, 30.5cm or 2.5m — but a plain number is always inches, and there is no list of metric lumber sizes.', 'The tape measures between points you click. It does not add dimension lines to a printed drawing.'],
  steps: [
    info('intro', 'A tape that never sags', 'Three practice pieces: a board, a short post and a steel plate. First the tape, then typing sizes.', undefined, { place: 'center' }),
    { id: 'tape', kind: 'button', title: 'Pick up the tape', body: 'The tape is the **Distance** tool on the **Measure** tab.', action: 'Click **Measure**, then **Distance**.', target: [U('tool-measure'), U('tab-measure')], place: 'bottom',
      done: (c) => c.app.tool === 'measure', showMe: async (c) => { await openTool(c, 'Measure', 'measure'); } },
    { id: 'measure-board', labels: pickLabels(ENDS, [['Corner at the start end', 'Click here first'], ['Corner at the far end', 'Then click here']]), kind: 'measure', title: 'Measure the board', body: 'Click one point, then another. As the pointer nears a corner it **snaps** to it and a marker shows what it found.', action: 'Click the two marked corners — one at each end of the board.', target: PTS(ENDS), place: 'top',
      require: (c) => { if (c.app.tool !== 'measure') c.app.setTool('measure'); },
      done: (c) => { const d = lengthIn(c, 'measure-distance'); return d !== null && near(d, len(c), 0.07); },
      wrong: (c) => { const d = lengthIn(c, 'measure-distance'); if (d === null) return null; return near(d, 5.5, 0.07) ? 'That is the width of the board, 5-1/2". Click one corner at each END of the board.' : `That reads ${c.text('measure-distance')}. Click the two marked corners, one at each end.`; },
      hint: 'Move the pointer close to a corner and wait for the marker to jump onto it, then click.',
      showMe: async (c) => { if (c.app.tool !== 'measure') c.app.setTool('measure'); const [a, b] = ENDS(c); if (a && b) { await pickAt(c, a); await pickAt(c, b); } } },
    info('read', 'Reading the tape', '**Straight distance** is point to point. **Level** is the distance along the ground, and **Rise** is the height difference — the two you need for stairs and slopes.', U('measure-readout'), { place: 'left' }),
    { id: 'measure-rise', labels: pickLabels(() => [[120, 0, 0], [120, 0, 36]], [['Bottom corner of the post', 'Click here first'], ['Top corner, directly above', 'Then click here']]), kind: 'measure', title: 'Measure a height', body: 'Heights are measured the same way.', action: 'Click the bottom corner of the post, then the top corner directly above it.', target: PTS(() => [[120, 0, 0], [120, 0, 36]]), place: 'left',
      require: (c) => { if (c.app.tool !== 'measure') c.app.setTool('measure'); },
      done: (c) => { const d = lengthIn(c, 'measure-distance'); return d !== null && near(d, 36, 0.07); },
      wrong: (c) => { const d = lengthIn(c, 'measure-distance'); return d === null || near(d, len(c), 0.07) ? null : `That reads ${c.text('measure-distance')}. The post is 3' 0" tall — click the two marked corners.`; },
      showMe: async (c) => { if (c.app.tool !== 'measure') c.app.setTool('measure'); await pickAt(c, [120, 0, 0]); await pickAt(c, [120, 0, 36]); } },
    { id: 'angle', labels: pickLabels(() => [[96, 0, 0], [0, 0, 0], [0, 5.5, 0]], [['Far end of the board', 'A point on one arm'], ['The corner', 'The angle is measured here'], ['Other edge', 'A point on the other arm']]), kind: 'measure', title: 'Measure an angle', body: 'The **Angle** tool takes three clicks: a point on one arm, the corner, then a point on the other arm.', action: 'Click **Angle**, then the three marked points in order: 1, 2, 3.', target: [PTS(() => [[96, 0, 0], [0, 0, 0], [0, 5.5, 0]]), U('tool-measure-angle')], place: 'top', require: tab('Measure'),
      done: (c) => c.app.tool === 'measure-angle' && /(^|\D)90\.00°/.test(c.text('measure-readout') ?? ''),
      wrong: (c) => { const t = c.text('measure-readout'); return c.app.tool === 'measure-angle' && t && /°/.test(t) ? 'A square corner reads 90.00°. Click the far end of the board, then the corner, then the other edge.' : null; },
      showMe: async (c) => { await openTool(c, 'Measure', 'measure-angle'); await pickAt(c, [96, 0, 0]); await pickAt(c, [0, 0, 0]); await pickAt(c, [0, 5.5, 0]); } },
    info('entry', 'Typing a size', 'Any box that holds a length reads it the way you would say it. A plain number means **inches**.', undefined, { figure: 'entry', place: 'center', require: selectTool }),
    { id: 'select', kind: 'select', title: 'Select the board', body: 'Its sizes appear in Details, where they can be changed.', action: 'Click the board.', target: P(B), place: 'top', require: all(panels, selectTool),
      done: (c) => onlySel(c, B), wrong: (c) => { const s = c.selected()[0]; return s && s.name !== B ? `That is the ${s.name.toLowerCase()}. Click the long board.` : null; }, showMe: (c) => selectByName(c, B) },
    lengthStep('feet', "12'", 144, 'Feet', 'The board is 8 ft long. Make it 12 ft.'),
    lengthStep('feet-inches', "12' 6\"", 150, 'Feet and inches', 'Now 12 ft 6 in.'),
    { id: 'bare', kind: 'entry', title: 'A plain number is inches', body: 'The same length written in inches is 150. Type it and the board does not change — 150 inches **is** 12\' 6".', action: 'Type **150** in the Stock length box and press **Enter**.', target: U('prop-length'), place: 'left', require: needBoard,
      done: (c) => near(len(c), 150, 1e-6) && typedIs(c, 'prop-length', 150, /^[\d. ]+"?$/),
      wrong: (c) => (c.typed('prop-length') !== null && !near(len(c), 150, 1e-6) ? `That made it ${c.text('prop-length')}. Type just 150.` : null), showMe: async () => { await typeIn('prop-length', '150'); } },
    lengthStep('fraction', "12' 6-3/8\"", 150.375, 'Feet, inches and a fraction', 'Fractions go after the inches, with a dash or a space.'),
    { id: 'inches-fraction', kind: 'entry', title: 'Inches and a fraction', body: 'The same length again, the way a tape reads it in inches.', action: 'Type **150 3/8** and press **Enter**. The length stays the same.', target: U('prop-length'), place: 'left', require: needBoard,
      done: (c) => near(len(c), 150.375, 1e-6) && typedIs(c, 'prop-length', 150.375, /^\d+[ -]\d+\/\d+"?$/),
      wrong: (c) => (c.typed('prop-length') !== null && !near(len(c), 150.375, 1e-6) ? `That made it ${c.text('prop-length')}. Type 150, a space, then 3/8.` : null), showMe: async () => { await typeIn('prop-length', '150 3/8'); } },
    { id: 'small', kind: 'entry', title: 'A fraction by itself', body: 'Small sizes are typed as a bare fraction. The steel plate is 1/4" thick.', action: 'Click the **steel plate**, then type **3/16** in its **Thickness** box and press **Enter**.', target: [P(SHIM), U('prop-thickness')], place: 'left', require: all(panels, selectTool),
      done: (c) => near(c.named(SHIM)?.stock.thickness ?? 0, 0.1875, 1e-6),
      wrong: (c) => { const s = c.selected()[0]; return s && s.name !== SHIM ? 'That is not the plate. Click the flat grey plate behind the board.' : null; },
      camera: (c) => c.vp?.framingFor([c.named(SHIM)?.id ?? '', c.named(B)?.id ?? ''].filter(Boolean), [-0.4, -1, 0.9]) ?? null,
      showMe: async (c) => { selectByName(c, SHIM); await new Promise((r) => requestAnimationFrame(() => r(null))); await typeIn('prop-thickness', '3/16'); } },
    info('precision', 'Shown size and stored size', 'Sizes are **shown** to the nearest 1/16" (you can choose 1/8" to 1/64" here). What Timberwright **stores** is exact — a size is never rounded off behind your back.', U('set-precision'), { place: 'bottom', require: tab('Settings') }),
    info('snap', 'Snapping', '**Snap** makes clicks land exactly on corners, ends, middles and layout lines. The status line says what the pointer has found. Leave it on unless you need a free click.', U('statusbar'), { place: 'top' }),
  ],
};
