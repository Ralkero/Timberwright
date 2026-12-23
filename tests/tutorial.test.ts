import { beforeAll, describe, expect, it } from 'vitest';
import { initKernel } from '../src/core/geometry/solid';
import { lessons, registerLessons, summary } from '../src/tutorial/engine';
import { helpFor, helpIds } from '../src/tutorial/help';
import { LESSONS } from '../src/tutorial/lessons';
import { placeCard } from '../src/tutorial/Overlay';
import { accept, attempts, held, leftovers } from '../src/tutorial/lessons/kit';
import type { Ctx } from '../src/tutorial/types';

beforeAll(async () => { await initKernel(); registerLessons(LESSONS); });

describe('lesson definitions', () => {
  it('there are ten lessons, numbered 1–10, with unique ids and the required fields', () => {
    const all = lessons();
    expect(all.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(all.map((l) => l.id)).size).toBe(10);
    for (const l of all) {
      expect(l.title.length, l.id).toBeGreaterThan(5);
      expect(l.blurb.length, l.id).toBeGreaterThan(20);
      expect(l.minutes, l.id).toMatch(/min/);
      expect(l.steps.length, l.id).toBeGreaterThanOrEqual(10);
    }
  });

  it('every step has a unique id, short text, and a way forward', () => {
    for (const l of lessons()) {
      expect(new Set(l.steps.map((s) => s.id)).size, `${l.id}: duplicate step id`).toBe(l.steps.length);
      for (const s of l.steps) {
        const where = `${l.id}/${s.id}`;
        expect(s.title.length, where).toBeLessThanOrEqual(48);
        expect(s.body.length, `${where}: body too long for a card`).toBeLessThanOrEqual(330);
        if (s.action) expect(s.action.length, `${where}: action too long`).toBeLessThanOrEqual(240);
        if (s.done) {
          expect(s.action, `${where}: a practical step must say what to do`).toBeTruthy();
          expect(s.kind, where).not.toBe('info');
          // every exercise can be demonstrated, except Save, which needs the computer's own file window
          if (where !== 'saving/save') expect(s.showMe, `${where}: no Show Me`).toBeTypeOf('function');
        } else {
          expect(s.kind, where).toBe('info');
          expect(s.showMe, where).toBeUndefined();
        }
      }
    }
  });

  it('every lesson builds its practice project with ordinary commands, and none shares pieces with another build', () => {
    for (const l of lessons()) {
      const a = l.setup(), b = l.setup();
      expect(Object.keys(a.project.components).length, l.id).toBe(Object.keys(b.project.components).length);
      expect(a.project.name, l.id).toMatch(/practice/i);
    }
    const deck = lessons()[0]!.setup().project;
    expect(Object.keys(deck.components).length).toBe(709);
  });

  it('the lessons that cannot do everything say so', () => {
    const limits = Object.fromEntries(lessons().map((l) => [l.id, (l.limits ?? []).join(' ')]));
    expect(limits['pool-walkway']).toMatch(/does not bend boards/);
    expect(limits['pool-walkway']).toMatch(/not trimmed automatically/);
    expect(limits['layout-patterns']).toMatch(/single straight line cannot be offset/);
    expect(limits['cutting']).toMatch(/kerf/);
    expect(limits['saving']).toMatch(/not a structural/);
    expect(limits['measuring']).toMatch(/metric/);
  });

  it('progress summary separates done, shown and skipped', () => {
    const l = lessons()[0]!;
    const practical = l.steps.filter((s) => s.done);
    const results = Object.fromEntries(practical.map((s, i) => [s.id, i === 0 ? 'shown' : i === 1 ? 'skipped' : 'done'])) as Record<string, 'done' | 'shown' | 'skipped'>;
    expect(summary(l, { step: 0, completed: true, results })).toEqual({ total: l.steps.length, practical: practical.length, done: practical.length - 2, shown: 1, skipped: 1 });
    expect(summary(l, undefined)).toMatchObject({ done: 0, shown: 0, skipped: 0 });
  });
});

describe('context help', () => {
  it('every entry is short and points at a real lesson', () => {
    const ids = new Set(lessons().map((l) => l.id));
    expect(helpIds().length).toBeGreaterThan(80);
    for (const id of helpIds()) {
      const h = helpFor(id)!;
      expect(h.what.length, id).toBeLessThanOrEqual(190);
      if (h.lesson) expect(ids.has(h.lesson), `${id} → ${h.lesson}`).toBe(true);
    }
    expect(helpFor('layer-decking-state')?.name).toMatch(/Layer/);
    expect(helpFor('no-such-control')).toBeNull();
  });
});

describe('card placement', () => {
  const W = 1366, H = 768, w = 372, h = 300;
  const inside = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x + w <= W && p.y + h <= H;
  const hits = (p: { x: number; y: number }, r: { left: number; top: number; right: number; bottom: number }) => Math.min(p.x + w, r.right) > Math.max(p.x, r.left) && Math.min(p.y + h, r.bottom) > Math.max(p.y, r.top);

  it('sits beside a small target on the preferred side and never covers it', () => {
    const t = { left: 600, top: 60, right: 680, bottom: 94 };
    const p = placeCard(w, h, W, H, t, [t], 'bottom');
    expect(p.side).toBe('bottom'); expect(inside(p)).toBe(true); expect(hits(p, t)).toBe(false);
  });
  it('falls back to another side when the preferred one has no room', () => {
    const t = { left: 1250, top: 300, right: 1360, bottom: 340 };
    const p = placeCard(w, h, W, H, t, [t], 'right');
    expect(p.side).toBe('left'); expect(inside(p)).toBe(true); expect(hits(p, t)).toBe(false);
  });
  it('stays on screen for targets in every corner and for every window size', () => {
    for (const [vw, vh] of [[1366, 768], [1920, 1080], [1024, 700]] as const) {
      for (const t of [{ left: 4, top: 4, right: 60, bottom: 40 }, { left: vw - 60, top: 4, right: vw - 4, bottom: 40 }, { left: 4, top: vh - 40, right: 60, bottom: vh - 4 }, { left: vw - 60, top: vh - 40, right: vw - 4, bottom: vh - 4 }, { left: -500, top: vh + 300, right: -400, bottom: vh + 340 }]) {
        const p = placeCard(w, h, vw, vh, t, [t], 'auto');
        expect(p.x >= 0 && p.y >= 0 && p.x + w <= vw && p.y + h <= vh, `${vw}x${vh} ${JSON.stringify(t)}`).toBe(true);
        expect(hits(p, t)).toBe(false);
      }
    }
  });
  it('moves away from every target when there are several', () => {
    const a = { left: 1100, top: 150, right: 1350, bottom: 190 }, b = { left: 500, top: 50, right: 620, bottom: 90 };
    const p = placeCard(w, h, W, H, a, [a, b], 'left');
    expect(hits(p, a)).toBe(false); expect(hits(p, b)).toBe(false);
  });
  it('centres an introduction that has no target', () => {
    const p = placeCard(w, h, W, H, null, [], 'center');
    expect(Math.abs(p.x - (W - w) / 2)).toBeLessThan(1); expect(p.side).toBeNull();
  });
});

describe('which object an exercise is about', () => {
  // a stand-in for the engine's view of the project: ids present when the step began, and the lesson memo
  const ctx = (before: string[], memo: Record<string, unknown> = {}) => ({ memo, isNew: (id: string) => !before.includes(id) }) as unknown as Ctx;
  const R = (id: string, count: number) => ({ id, name: `Radial lines ${id}`, count });

  it('judges what was made during the step, in any order, and remembers which one was accepted', () => {
    const c = ctx([]);
    const wrongThenRight = [R('r4', 8), R('r5', 12)];
    expect(accept(c, 'k', wrongThenRight, (r) => r.count === 12)?.id).toBe('r5');   // refs(...)[0] used to be judged here
    expect(c.memo.k).toBe('r5');
    expect(held(c, 'k', wrongThenRight)?.id).toBe('r5');
    expect(leftovers(c, 'k', wrongThenRight).map((r) => r.id)).toEqual(['r4']);
    const c2 = ctx([]);
    expect(accept(c2, 'k', [R('r4', 12), R('r5', 8)], (r) => r.count === 12)?.id).toBe('r4');
    expect(attempts(c2, [R('r4', 12), R('r5', 8)]).map((r) => r.id)).toEqual(['r4', 'r5']);
  });
  it('is not satisfied by something that was already there when the step began', () => {
    const c = ctx(['r1']);
    expect(accept(c, 'k', [R('r1', 12)], (r) => r.count === 12)).toBeUndefined();
    expect(c.memo.k).toBeUndefined();
  });
  it('keeps to the accepted object on later visits, and drops it when it no longer qualifies or is gone', () => {
    const c = ctx(['r5', 'r6'], { k: 'r5' });
    expect(accept(c, 'k', [R('r5', 12), R('r6', 12)], (r) => r.count === 12)?.id).toBe('r5');
    expect(accept(c, 'k', [R('r5', 9), R('r6', 12)], (r) => r.count === 12)).toBeUndefined();   // edited away from the requirement
    expect(accept(c, 'k', [R('r6', 12)], (r) => r.count === 12)).toBeUndefined();                // undone
    expect(held(c, 'k', [R('r5', 9)])?.count).toBe(9);                                           // later steps still mean that object
  });
  it('no lesson looks an object up by its position in the project any more', async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = new URL('../src/tutorial/lessons/', import.meta.url);
    for (const f of readdirSync(dir).filter((n) => /^l\d+\.ts$/.test(n))) {
      const text = readFileSync(new URL(f, dir), 'utf8');
      expect(text, f).not.toMatch(/\b(refs|arrays)\(c(, '[a-z]+')?\)\[0\]/);
    }
  });
});
