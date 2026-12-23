import { expect, test, type Page } from '@playwright/test';

/**
 * Coming back to a lesson part-way (Resume), skipping, and Lesson 8 step 19 ("The pool is bigger than you thought"),
 * which could be finished neither by hand nor with Show Me when the rim joist did not follow the layout.
 * Everything is judged by the lesson's own check; no completion flag is set here.
 */
const T = (page: Page, id: string) => page.getByTestId(id);
const idle = (page: Page) => page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy, null, { timeout: 40_000 });
const step = (page: Page) => T(page, 'tut-card').getAttribute('data-step');
async function boot(page: Page) {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?fresh'); await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
  return errors;
}
/** Resume through the lesson list, as someone does who stopped there last time. `at` counts from 0. */
async function resume(page: Page, lesson: string, at: number) {
  await page.evaluate(({ lesson, at }) => (window as any).__timberwright.useTutor.setState({ screen: 'browser', last: lesson, progress: { [lesson]: { step: at, completed: false, results: {} } } }), { lesson, at });
  await T(page, `lesson-${lesson}-resume`).click(); await T(page, 'tut-card').waitFor(); await page.waitForTimeout(150); await idle(page);
}
const steps = (page: Page, lesson: string) => page.evaluate((id) => (window as any).__timberwright.lessons.find((l: any) => l.id === id).steps.map((s: any) => s.id) as string[], lesson);
const rim = (page: Page) => page.evaluate(() => { const c: any = Object.values((window as any).__timberwright.useApp.getState().project.components).find((x: any) => x.kind === 'rim' && !x.generatedBy); return { id: c.id as string, length: c.stock.length as number, tied: !!c.between, cuts: c.ops.length as number }; });
const run = (page: Page, cmd: unknown) => page.evaluate((cmd) => { (window as any).__timberwright.useApp.getState().dispatch(cmd, 'Change by hand'); }, cmd);
/** Show Me and Next until the given step. */
async function onTo(page: Page, id: string) {
  for (let n = 0; n < 40 && (await step(page)) !== id; n++) {
    const now = await step(page);
    if (await T(page, 'tut-show').count()) { await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor(); }
    await T(page, (await T(page, 'tut-next').count()) ? 'tut-next' : 'tut-skip').click(); // (saving a file has no demonstration)
    await expect(T(page, 'tut-card')).not.toHaveAttribute('data-step', now!); await idle(page);
  }
  expect(await step(page)).toBe(id);
}
async function setPool(page: Page, size = "20'") {
  await T(page, 'left-tab-layout').click(); await page.locator('[data-testid^="ref-row-Circle"]').first().click();
  await T(page, 'refedit-diameter').fill(size); await T(page, 'refedit-diameter').press('Enter');
}
const isDone = (page: Page) => expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'done');
const NEW = 2 * 156 * Math.sin(Math.PI / 12); // one side of the twelve-sided ring round a 20 ft pool with a 3 ft walkway

test.describe('resuming a lesson', () => {
  for (const group of [['getting-started', 'moving-around'], ['inspecting', 'saving'], ['measuring', 'first-assembly', 'cutting'], ['layout-patterns', 'modifying-deck'], ['pool-walkway']]) {
    test(`at its last step gives the same project as working through it: ${group.join(', ')}`, async ({ page }) => {
      test.setTimeout(150_000);
      const errors = await boot(page);
      const shape = () => page.evaluate(() => { const p = (window as any).__timberwright.useApp.getState().project; return { pieces: Object.values(p.components).map((c: any) => [c.kind, c.stock.length.toFixed(2), c.ops.length, !!c.between].join()).sort(), layout: Object.values(p.references).map((r: any) => r.type).sort(), patterns: Object.keys(p.arrays).length }; });
      for (const lesson of group) {
        await page.evaluate(() => (window as any).__timberwright.useTutor.setState({ screen: 'browser' })); await T(page, `lesson-${lesson}-start`).click(); await T(page, 'tut-card').waitFor(); await page.waitForTimeout(150); await idle(page);
        const ids = await steps(page, lesson), last = ids[ids.length - 1]!;
        await onTo(page, last); const worked = await shape();
        await resume(page, lesson, ids.length - 1);
        expect(await step(page), lesson).toBe(last);
        expect(await shape(), lesson).toEqual(worked);
      }
      expect(errors).toEqual([]);
    });
  }

  test('Lesson 8 at every step from the rim on: the rim is fitted, tied to the layout and cut', async ({ page }) => {
    await boot(page); await page.evaluate(() => (window as any).__timberwright.useTutor.setState({ screen: 'browser' }));
    await T(page, 'lesson-pool-walkway-start').click(); await idle(page); const ids = await steps(page, 'pool-walkway');
    for (const id of ['cut1', 'pattern', 'inspect']) {
      await resume(page, 'pool-walkway', ids.indexOf(id)); expect(await step(page)).toBe(id);
      const r = await rim(page); expect(r.tied).toBe(true); expect(r.length).toBeCloseTo(2 * 144 * Math.sin(Math.PI / 12), 3); expect(r.cuts).toBe(id === 'cut1' ? 0 : 2);
    }
  });
});

test.describe('Lesson 8, step 19 of 22 — the pool is bigger than you thought', () => {
  const at19 = async (page: Page) => { const e = await boot(page); await resume(page, 'pool-walkway', 18); expect(await step(page)).toBe('resize'); await expect(T(page, 'tut-card')).toContainText('19 of 22'); return e; };

  test('after resuming: finished by hand', async ({ page }) => {
    const errors = await at19(page);
    await setPool(page); await isDone(page); expect((await rim(page)).length).toBeCloseTo(NEW, 3); expect(errors).toEqual([]);
  });
  test('after resuming: finished with Show Me, and the lesson goes on to its end', async ({ page }) => {
    await at19(page);
    await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor(); await isDone(page); expect((await rim(page)).length).toBeCloseTo(NEW, 3);
    await onTo(page, 'done');
  });

  test('a rim moved by hand: said at once, in the step where it happens; Fit It Again puts it right', async ({ page }) => {
    await boot(page); await resume(page, 'pool-walkway', 12); expect(await step(page)).toBe('board');
    await expect(T(page, 'tut-assist')).toHaveCount(0);
    const r = await rim(page); await run(page, { type: 'move', ids: [r.id], delta: [0, 0, 2] });
    await expect(T(page, 'tut-assist')).toContainText('no longer follows the layout'); await expect(T(page, 'tut-assist-undo')).toBeVisible();
    await T(page, 'tut-assist-command').click(); await expect(T(page, 'tut-assist')).toHaveCount(0);
    expect(await rim(page)).toMatchObject({ tied: true, cuts: 2 });
    await expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'active'); // putting something right completes nothing
  });

  for (const how of ['by hand', 'with Show Me'] as const) test(`a rim that came loose earlier is explained at step 19, and the step can be finished ${how}`, async ({ page }) => {
    await boot(page); await resume(page, 'pool-walkway', 17); expect(await step(page)).toBe('inspect');
    await run(page, { type: 'move', ids: [(await rim(page)).id], delta: [0, 0, 2] }); await run(page, { type: 'createReference', reference: { type: 'point', name: 'Something else', at: [0, 0, 0] } });
    await T(page, 'tut-next').click(); await expect(T(page, 'tut-card')).toHaveAttribute('data-step', 'resize'); await idle(page);
    await expect(T(page, 'tut-assist')).toContainText('no longer follows the layout');
    if (how === 'by hand') {
      await setPool(page); if (await T(page, 'pending-apply').count()) await T(page, 'pending-apply').click();
      await expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'active'); // the check is not weakened: the rim did not follow
      await T(page, 'tut-assist-command').click();
    } else { await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor(); }
    await isDone(page); expect((await rim(page)).length).toBeCloseTo(NEW, 3);
  });

  test('a locked rim is explained, not unlocked by itself; unlocking lets the step be finished', async ({ page }) => {
    await at19(page); await run(page, { type: 'setLocked', ids: [(await rim(page)).id], locked: true });
    await expect(T(page, 'tut-assist')).toContainText('is locked'); await expect(T(page, 'tut-assist-unlock')).toBeVisible();
    await setPool(page); await T(page, 'pending-apply').click(); await expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'active');
    await T(page, 'tut-assist-unlock').click(); await isDone(page); expect((await rim(page)).length).toBeCloseTo(NEW, 3);
  });

  test('one rim copy changed by hand: Show Me gets past the review question', async ({ page }) => {
    await boot(page); await resume(page, 'pool-walkway', 17);
    const copy = await page.evaluate(() => (Object.values((window as any).__timberwright.useApp.getState().project.components).filter((x: any) => x.kind === 'rim' && x.generatedBy)[3] as any).id);
    await run(page, { type: 'move', ids: [copy], delta: [0, 0, 1] });
    await T(page, 'tut-next').click(); await expect(T(page, 'tut-card')).toHaveAttribute('data-step', 'resize'); await idle(page);
    await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor(); await isDone(page); await expect(T(page, 'pending-dialog')).toHaveCount(0);
  });

  test('every exercise skipped, straight through to the end', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page); await page.evaluate(() => (window as any).__timberwright.useTutor.setState({ screen: 'browser' })); await T(page, 'lesson-pool-walkway-start').click(); await T(page, 'tut-card').waitFor(); await page.waitForTimeout(150); await idle(page);
    for (let n = 0; n < 24 && !(await T(page, 'tut-complete').count()); n++) {
      const now = await step(page); if (now === 'followed') expect((await rim(page)).length).toBeCloseTo(NEW, 3);
      await T(page, (await T(page, 'tut-skip').count()) ? 'tut-skip' : 'tut-next').click();
      await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s, now, { timeout: 15_000 }); await idle(page);
    }
    await expect(T(page, 'tut-complete')).toBeVisible();
  });
});
