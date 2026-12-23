import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initKernel } from '../src/core/geometry/solid';
import { MIN_PIECES, execute, type Command } from '../src/core/commands/commands';
import { emptyProject, type Project } from '../src/core/model/types';
import { parseAngle, parseLength } from '../src/core/units/length';
import { OPS, opOfTool, opSpec, type OpId } from '../src/assist/ops';
import { badEntry, blocker, cautions, crosscutProblem, draftProblem, hiddenBy, notDrawn, patternCopy, refNeeded, ripProblem, rules, splitProblem } from '../src/assist/rules';
import { attempt, countTry, dismiss, forgetTries, stuckAfter, triesHeld, useAssist } from '../src/assist/store';
import { changesProject, type Guidance, type World } from '../src/assist/types';
import { formOf, inDetails, inProjectPanel, isPieceField, ribbonOf } from '../src/assist/places';
import { useApp } from '../src/state/store';

beforeAll(async () => { await initKernel(); });

const world = (project: Project, selection: string[], more: Partial<World> = {}): World => ({ project, selection, selectedRef: null, tool: 'select', pick: null, isolate: null, displayMode: 'shaded', leftOpen: true, rightOpen: true, ribbon: 'Modify', last: [], ...more } as World);
const run = (p: Project, c: Command) => { const r = execute(p, c); if (!r.report.ok) throw new Error(r.report.errors.join('; ')); return r.project; };
function bench(n = 4): { p: Project; ids: string[]; ref: string; circle: string } {
  let p = emptyProject();
  for (let i = 0; i < n; i++) p = run(p, { type: 'addComponent', kind: 'lumber', name: `Board ${i + 1}`, stock: { length: 96, width: 5.5, thickness: 1.5 }, position: [0, i * (16 + i), 0] });
  p = run(p, { type: 'addReference', ref: { type: 'line', a: [48, -50, 0], b: [48, 200, 0] } });
  const ref = Object.keys(p.references)[0]!;
  p = run(p, { type: 'addReference', ref: { type: 'circle', center: [96, 20, 0], radius: 40 } });
  return { p, ids: Object.keys(p.components), ref, circle: Object.keys(p.references).find((k) => k !== ref)! };
}

/** What each button really does, so that the table can be held against it. Null: a view-only action that cannot fail. */
const REAL: Record<OpId, ((p: Project, sel: string[], b: ReturnType<typeof bench>) => Command | null) | null> = {
  move: (_, ids) => ({ type: 'move', ids, delta: [1, 0, 0] }),
  rotate: (_, ids) => ({ type: 'rotate', ids, axis: 'z', angleDeg: 10 }),
  duplicate: (_, ids) => ({ type: 'duplicate', ids, offset: [0, 16, 0] }),
  align: (_, ids) => ({ type: 'align', ids, anchorId: ids[ids.length - 1] ?? '', axis: 0, mode: 'min' }),
  'space-oc': (_, ids) => ({ type: 'spaceOnCenter', ids, axis: 1, spacing: 16 }),
  distribute: (_, ids) => ({ type: 'distribute', ids, axis: 1 }),
  between: (_, ids) => ({ type: 'placeBetween', id: ids[0] ?? '', a: [0, 0, 0], b: [60, 0, 0] }),
  'linear-array': (_, sourceIds) => ({ type: 'createArray', array: { type: 'linear', sourceIds, count: 3, step: [0, 0, 12] } }) as unknown as Command,
  'radial-array': (_, sourceIds, b) => ({ type: 'createArray', array: { type: 'radial', sourceIds, count: 3, sweepDeg: 360, centerRef: b.circle } }) as unknown as Command,
  'cut-cross': (_, ids) => ({ type: 'addOp', ids, op: { type: 'crosscut', end: 'end', at: 40, miter: 0, bevel: 0, measuredAt: 'long' } }) as unknown as Command,
  'cut-rip': (_, ids) => ({ type: 'addOp', ids, op: { type: 'rip', axis: 'width', keep: 3, from: 'near', bevel: 0 } }) as unknown as Command,
  'cut-notch': (_, ids) => ({ type: 'addOp', ids, op: { type: 'notch', face: 'top', at: 20, length: 4, depth: 0.5 } }) as unknown as Command,
  'cut-hole': (_, ids) => ({ type: 'addOp', ids, op: { type: 'hole', face: 'top', at: 20, offset: 2.75, diameter: 0.75 } }) as unknown as Command,
  'cut-ref': (_, ids, b) => ({ type: 'cutToReference', ids, refId: b.ref }),
  'cut-boundary': (_, ids, b) => ({ type: 'trimToBoundary', ids, refId: b.circle, keep: 'outside' }),
  'cut-split': (_, ids) => ({ type: 'split', id: ids[0] ?? '', at: 40 }),
  props: (_, ids) => ({ type: 'updateComponent', ids, patch: { material: 'steel' } }) as unknown as Command,
  'act-group': (_, ids) => ({ type: 'group', ids }),
  'act-ungroup': (p, ids) => ({ type: 'ungroup', assemblyId: ids.map((i) => p.components[i]?.assemblyId).find(Boolean) ?? '' }),
  'act-lock': (_, ids) => ({ type: 'setLocked', ids, locked: true }),
  'act-hide': (_, ids) => ({ type: 'setHidden', ids, hidden: true }),
  'act-isolate': null, 'view-focus': null, 'view-orbit': null,
  'act-delete': (_, ids) => ({ type: 'delete', ids }),
};

describe('the requirements table and the real commands agree', () => {
  for (const op of Object.keys(OPS) as OpId[]) {
    const real = REAL[op]; if (!real) continue;
    it(`${op}: whatever is allowed works, and a locked piece is refused exactly when the command refuses it`, () => {
      const b = bench(), s = opSpec(op);
      let p = b.p; if (s.assembly) p = run(p, { type: 'group', ids: b.ids });
      const enough = b.ids.slice(0, Math.max(s.min, 1));
      expect(blocker(op, world(p, enough)), 'enough pieces').toBeNull();
      expect(execute(p, real(p, enough, b)!).report.errors).toEqual([]);
      // one of them locked: the first (never the one Align only measures from)
      const locked = run(p, { type: 'setLocked', ids: [enough[0]!], locked: true });
      const g = blocker(op, world(locked, enough)), r = execute(locked, real(locked, enough, b)!);
      expect(!!g, `${op} with a locked piece: ${r.report.errors.join('; ')}`).toBe(!r.report.ok);
      if (g) { expect(g.id).toBe(`${op}:locked`); expect(g.text).toMatch(/unlock/i); expect(g.fixes[0]!.do).toBe('unlock'); }
    });
  }
  it('Align may be measured from a locked piece, as the command allows', () => {
    const b = bench(), p = run(b.p, { type: 'setLocked', ids: [b.ids[1]!], locked: true }), ids = b.ids.slice(0, 2);
    expect(blocker('align', world(p, ids))).toBeNull();
    expect(execute(p, REAL.align!(p, ids, b)!).report.ok).toBe(true);
  });
  it('the numbers of pieces are the commands’ own', () => {
    const b = bench();
    expect(OPS.distribute.min).toBe(MIN_PIECES.distribute); expect(OPS['space-oc'].min).toBe(MIN_PIECES.spaceOnCenter);
    expect(execute(b.p, { type: 'distribute', ids: b.ids.slice(0, 2), axis: 1 }).report.ok).toBe(false);
    expect(execute(b.p, { type: 'spaceOnCenter', ids: b.ids.slice(0, 1), axis: 1, spacing: 16 }).report.ok).toBe(false);
  });
});

describe('what is said', () => {
  const plain = (g: Guidance) => { for (const s of [g.title, g.text, ...g.fixes.map((f) => f.label ?? '')]) { expect(s).not.toMatch(/undefined|NaN|\[object|null|refId|component|entity|invalid|error/i); } expect(g.title).toMatch(/[.?!]$/); expect(g.text).toMatch(/[.?!]$/); };
  it('every operation has a plain-language reason, and something to do about it, for nothing / too few / too many selected', () => {
    const b = bench();
    for (const op of Object.keys(OPS) as OpId[]) {
      const none = blocker(op, world(b.p, []))!; plain(none); expect(none.id).toBe(`${op}:none`); expect(none.fixes.length, op).toBeGreaterThan(0);
      const empty = blocker(op, world(emptyProject(), []))!; plain(empty); expect(empty.title).toBe('There are no pieces yet.');
      const s = opSpec(op);
      if (s.min > 1) { const few = blocker(op, world(b.p, b.ids.slice(0, 1)))!; plain(few); expect(few.text).toMatch(/You have 1 piece selected\. Hold Shift/); }
      if (s.max) { const many = blocker(op, world(b.p, b.ids.slice(0, s.max + 1)))!; plain(many); expect(many.fixes.map((f) => f.do)).toEqual(['select', 'clear']); }
    }
  });
  it('offers the last selection back, but only if it would do', () => {
    const b = bench(), at = (op: OpId, last: string[], p = b.p) => blocker(op, world(p, [], { last }))!.fixes[0]!;
    expect(at('linear-array', [b.ids[0]!])).toMatchObject({ do: 'select', ids: [b.ids[0]], label: 'Select “Board 1” again' });
    expect(at('distribute', [b.ids[0]!]).do).toBe('openProject'); // one piece would not be enough
    expect(at('between', b.ids).do).toBe('openProject'); // several would be too many
    expect(at('move', [b.ids[0]!], run(b.p, { type: 'setHidden', ids: [b.ids[0]!], hidden: true })).do).toBe('openProject'); // it cannot be seen
    expect(at('move', ['gone']).do).toBe('openProject');
  });
  it('says why a piece is not in the drawing, for each way of hiding it', () => {
    const b = bench(), id = b.ids[0]!, c = b.p.components[id]!;
    const hidden = run(b.p, { type: 'setHidden', ids: [id], hidden: true });
    const layer = run(b.p, { type: 'setLayerState', layerId: c.layer, state: 'hidden' });
    const cases: [World, string, string][] = [
      [world(hidden, []), 'seen:hidden', 'showPieces'], [world(layer, []), 'seen:layer', 'showLayer'],
      [world(b.p, [], { isolate: { ids: [b.ids[1]!] } } as Partial<World>), 'seen:isolated', 'showAll'],
    ];
    for (const [w, rule, fix] of cases) { const g = notDrawn(w, [id])!; plain(g); expect([g.id, g.fixes[0]!.do]).toEqual([rule, fix]); }
    expect(notDrawn(cases[1]![0], [id])!.title).toMatch(/hidden .+ layer/);
    expect(notDrawn(world(b.p, []), [id])).toBeNull(); expect(hiddenBy(world(b.p, []), c)).toBeNull();
    // one of several still visible: there is something to click, so nothing is said
    expect(notDrawn(world(hidden, []), b.ids)).toBeNull();
  });
  it('explains pattern copies and what cutting them in place does, before it happens', () => {
    const b = bench(); let p = run(b.p, { type: 'createArray', array: { type: 'linear', sourceIds: [b.ids[0]!], count: 3, step: [0, 0, 12] } });
    const copy = Object.values(p.components).find((c) => c.generatedBy)!;
    const g = patternCopy(world(p, [copy.id]), copy.id)!; plain(g); expect(g.fixes[0]).toMatchObject({ do: 'select', ids: [b.ids[0]] });
    expect(cautions('cut-ref', world(p, [b.ids[0]!, copy.id])).map((x) => x.id)).toContain('cut-ref:breaks-pattern');
    expect(Object.keys(execute(p, { type: 'cutToReference', ids: [b.ids[0]!, copy.id], refId: b.ref }).project.arrays)).toHaveLength(0); // it really does
    expect(cautions('cut-ref', world(p, [b.ids[1]!]))).toEqual([]);
    p = run(p, { type: 'setLocked', ids: [b.ids[1]!], locked: true });
    expect(cautions('cut-boundary', world(p, [b.ids[1]!, b.ids[2]!])).map((x) => x.id)).toContain('cut-boundary:skips-locked');
  });
  it('asks for a missing layout line, then for a choice between several, then keeps quiet', () => {
    const b = bench(), need = { types: ['circle', 'rect', 'polyline'] as never, field: 'Offset from', control: 'ref-source', why: 'The offset tool needs an existing circle or closed outline to measure from.', make: ['circle', 'rect'] as ('circle' | 'rect')[], tool: 'ref-offset' as const };
    const none = refNeeded(emptyProject(), '', need)!; plain(none); expect(none.title).toBe('Create a circle first.'); expect(none.fixes[0]).toMatchObject({ do: 'tool', tool: 'ref-circle', from: 'ref-offset' });
    const some = refNeeded(b.p, '', need)!; plain(some); expect(some.id).toBe('ref-offset:choose-ref'); expect(some.text).toContain(b.p.references[b.circle]!.name);
    expect(refNeeded(b.p, b.circle, need)).toBeNull();
    expect(draftProblem(b.p, { type: 'offset', sourceId: b.circle, distance: -400 })).toBeTruthy();
  });
  it('checks cut positions against the board', () => {
    const b = bench(), c = b.p.components[b.ids[0]!]!, fmt = (x: number) => `${x}"`, o = { end: 'end' as const, miter: 0, bevel: 0, measuredAt: 'long' as const };
    expect(crosscutProblem(c, { ...o, at: 40 }, fmt)).toBeNull();
    const all = crosscutProblem(c, { ...o, at: 0 }, fmt)!; plain(all); expect(all.severity).toBe('block');
    const miss = crosscutProblem(c, { ...o, at: 200 }, fmt)!; plain(miss); expect(miss.severity).toBe('warn');
    expect(splitProblem(c, 40, fmt)).toBeNull(); plain(splitProblem(c, 96, fmt)!);
    expect(ripProblem(c, 'width', 3, fmt)).toBeNull(); plain(ripProblem(c, 'width', 9, fmt)!);
    plain(rules.zeroStep([0, 0, 0], 'array-step-x')!); expect(rules.zeroStep([1, 0, 0], 'x')).toBeNull();
    plain(rules.zeroMove([0, 0, 0], 'move-x')!); plain(rules.bothPoints(null, null)!); plain(rules.measurePoints(1, 2)!);
    expect(badEntry('Total count', 'This box needs a whole number', 'array-count').fixes[0]).toMatchObject({ do: 'field', id: 'array-count' });
  });
  it('unreadable sizes are answered with what to type', () => {
    for (const t of ['', 'abc', "8' x", '-']) { const r = parseLength(t) as { ok: boolean; error?: string }; expect(r.ok, t).toBe(false); expect(r.error ?? '', t).toMatch(/[a-z]{3}/); }
    expect((parseAngle('north') as { ok: boolean }).ok).toBe(false);
  });
});

describe('levels and repeated tries', () => {
  const g: Guidance = { id: 'x:none', severity: 'block', title: 'Select a piece.', text: 'Click one.', fixes: [] };
  beforeEach(() => { forgetTries(); dismiss(); useAssist.getState().setLevel('guided'); });
  it('new users get Guided; the choice can be changed at any time', () => {
    expect(useAssist.getInitialState().level).toBe('guided');
    useAssist.getState().setLevel('minimal'); expect(useAssist.getState().level).toBe('minimal');
  });
  it('one press explains; a hand is offered only after repeated tries of the same thing, sooner when Guided', () => {
    attempt(g, 'bar'); expect(useAssist.getState().active).toMatchObject({ stuck: false, n: 1 });
    attempt({ ...g, id: 'y:none' }, 'bar'); expect(useAssist.getState().active!.stuck).toBe(false); // looking around is not being stuck
    attempt(g, 'bar'); expect(useAssist.getState().active).toMatchObject({ stuck: true, n: 2 });
    forgetTries(); useAssist.getState().setLevel('minimal');
    for (let i = 0; i < 9; i++) attempt(g, 'bar');
    expect(useAssist.getState().active!.stuck).toBe(false); expect(stuckAfter('standard')).toBe(3);
  });
  it('the memory of tries is short and bounded', () => {
    for (let i = 0; i < 200; i++) countTry(`k${i % 3}`); expect(triesHeld()).toBeLessThanOrEqual(12);
    forgetTries(); countTry('a', 0); expect(countTry('a', 10 * 60_000)).toBe(1); // ten minutes later it is a new question
  });
  it('only deliberate actions change the drawing, and they are all known', () => {
    const kinds = ['unlock', 'undo', 'redo', 'resetStep'];
    for (const k of ['select', 'clear', 'highlight', 'openDetails', 'showLayer', 'focus', ...kinds]) expect(changesProject({ do: k } as never)).toBe(kinds.includes(k));
  });
});

describe('where controls live', () => {
  it('finds the ribbon tab, the tool form and the panel of a control', () => {
    expect(ribbonOf('tool-linear-array')).toBe('Modify'); expect(ribbonOf('tool-cut-cross')).toBe('Cut'); expect(ribbonOf('act-lock')).toBe('Modify');
    expect(formOf('array-count')!('linear-array')).toBe(true); expect(formOf('array-count')!('move')).toBe(false);
    expect(isPieceField('prop-length')).toBe(true); expect(inDetails('prop-length')).toBe(true); expect(inProjectPanel('left-tab-parts')).toBe(true);
    expect(opOfTool('linear-array')).toBe('linear-array'); expect(opOfTool('select')).toBeNull();
  });
  it('the application store starts with nothing blocked', () => { expect(useApp.getState().pending ?? null).toBeNull(); });
});
