import { expect, test, type Page } from '@playwright/test';
import { boot, read, type TW } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Regression tests for the Lesson 8 "Section lines" report: a correct set of radial lines was refused because an
 * earlier, wrong set was still in the layout; and a demonstrated step could not be found again to try by hand.
 * Everything is done through the visible controls. No completion flag is ever set from here.
 */
const card = (page: Page) => page.getByTestId('tut-card');
const T = (page: Page, id: string) => page.getByTestId(id);
const idle = (page: Page) => page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy);
async function waitStep(page: Page, id: string) { await expect(card(page)).toHaveAttribute('data-step', id, { timeout: 15_000 }); await idle(page); await page.waitForTimeout(250); }
async function finished(page: Page, how: 'done' | 'shown' = 'done') {
  await expect(card(page)).toHaveAttribute('data-status', 'done', { timeout: 10_000 });
  await expect(card(page)).toHaveAttribute('data-result', how);
  const id = await card(page).getAttribute('data-step');
  await T(page, 'tut-next').click();
  await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s, id);
  await idle(page);
}
async function type(page: Page, id: string, text: string) { await T(page, id).fill(text); await T(page, id).press('Enter'); }
const refs = (page: Page) => read(page, (tw: TW) => Object.values(tw.useApp.getState().project.references) as any[]);
const radials = async (page: Page) => (await refs(page)).filter((r) => r.type === 'radial');
const results = (page: Page, lesson: string) => read(page, (tw: TW) => tw.useTutor.getState().progress).then((p: any) => p[lesson]?.results ?? {});
const snapshot = (page: Page) => read(page, (tw: TW) => { const s = tw.useApp.getState(); return { refs: Object.keys(s.project.references), pieces: Object.keys(s.project.components).length, arrays: Object.keys(s.project.arrays).length, past: s.history.past.length, future: s.history.future.length, tool: s.tool, ribbon: s.ribbon, selection: s.selection, selectedRef: s.selectedRef }; });
async function open(page: Page, lesson: string) {
  const errors = await boot(page);
  await T(page, 'help-menu').click(); await T(page, 'help-lessons').click(); await T(page, `lesson-${lesson}-start`).click();
  await expect(card(page)).toBeVisible({ timeout: 30_000 }); await idle(page);
  return errors;
}
/** Lesson 8 by hand up to "Section lines" (step 6 of 22). */
async function toRadial(page: Page) {
  const errors = await open(page, 'pool-walkway');
  await waitStep(page, 'intro'); await T(page, 'tut-next').click();
  await waitStep(page, 'overhead'); await T(page, 'tab-view').click(); await T(page, 'view-overhead').click(); await finished(page);
  await waitStep(page, 'circle'); await T(page, 'tab-layout').click(); await T(page, 'tool-ref-circle').click(); await type(page, 'ref-diameter', "18'"); await T(page, 'ref-add').click(); await finished(page);
  const circle = (await refs(page)).find((r) => r.type === 'circle').id as string;
  await waitStep(page, 'offset'); await T(page, 'tool-ref-offset').click(); await T(page, 'ref-source').selectOption(circle); await type(page, 'ref-distance', "3'"); await T(page, 'ref-add').click(); await finished(page);
  const edge = (await refs(page)).find((r) => r.type === 'offset').id as string;
  await waitStep(page, 'ring'); await T(page, 'tool-ref-ngon').click(); await T(page, 'ref-source').selectOption(edge); await type(page, 'ref-sides', '12'); await T(page, 'ref-fit').selectOption('corners'); await T(page, 'ref-add').click(); await finished(page);
  const ring = (await refs(page)).find((r) => r.type === 'ngon').id as string;
  await waitStep(page, 'radial');
  await expect(T(page, 'tut-count')).toHaveText('Step 6 of 22');
  return { errors, circle, edge, ring };
}
async function radialForm(page: Page, ids: { circle: string; ring: string }, o: { outer?: string; count?: string | null } = {}) {
  if ((await T(page, 'tool-ref-radial').getAttribute('aria-pressed')) !== 'true') await T(page, 'tool-ref-radial').click();
  await T(page, 'ref-source').selectOption(ids.circle); await T(page, 'ref-outer').selectOption(o.outer ?? ids.ring);
  if (o.count !== null) await type(page, 'ref-count', o.count ?? '12');
}
/** The demonstrations carry the rest of the lesson; every one must pass the step's own check. */
async function demoToEnd(page: Page) {
  for (let n = 0; n < 40; n++) {
    if (await T(page, 'tut-complete').count()) return;
    await idle(page); await page.waitForTimeout(200);
    if (await T(page, 'tut-show').count()) {
      await T(page, 'tut-show').click();
      await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 20_000 });
      await expect(T(page, 'tut-demo-failed')).toHaveCount(0);
    }
    await T(page, 'tut-next').click();
    await page.waitForTimeout(150);
  }
  throw new Error('lesson did not finish');
}

test.describe('lesson 8, step 6 — section lines', () => {
  test('correct settings on the first attempt complete the step; a typed count needs no Enter', async ({ page }) => {
    const ids = await toRadial(page);
    await T(page, 'tool-ref-radial').click();
    await T(page, 'ref-source').selectOption(ids.circle); await T(page, 'ref-outer').selectOption(ids.ring);
    // correct settings are not yet section lines, and the card says exactly that
    await T(page, 'ref-count').click(); await page.keyboard.press('Control+a'); await page.keyboard.type('12'); await page.keyboard.press('Tab');
    await expect(T(page, 'tut-coach')).toHaveText('Your settings are correct. Click Add to layout to create the section lines.');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await T(page, 'undo').focus();
    // type again and click Add straight away, with the box still focused
    await T(page, 'ref-count').click(); await page.keyboard.press('Control+a'); await page.keyboard.type('12');
    await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    const r = await radials(page);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ sourceId: ids.circle, outerId: ids.ring, count: 12 });
    expect(typeof r[0].count).toBe('number');
    await expect(T(page, 'tut-state')).toHaveAttribute('data-state', 'done');
    expect(ids.errors).toEqual([]);
  });

  test('a wrong outer circle followed by a correction WITHOUT Undo is recognised at once, and later steps use the corrected lines', async ({ page }) => {
    const ids = await toRadial(page);
    await radialForm(page, ids, { outer: ids.edge });
    // the form holds a choice the step did not ask for: no green check on it
    await expect(page.locator('[data-testid="ann-label"][data-verdict="mismatch"]')).toContainText('Offset boundary 2');
    await expect(page.locator('[data-testid="ann-label"][data-verdict="match"]')).toContainText('Circle 1');
    await T(page, 'ref-add').click();
    await expect(T(page, 'tut-note')).toContainText('its outer circle is Offset boundary 2 — it should be Segmented perimeter 3');
    await expect(T(page, 'tut-note')).toContainText('right inner circle and count');
    await T(page, 'ref-outer').selectOption(ids.ring);
    await expect(T(page, 'tut-note')).toContainText('The settings in the form are now correct');
    await T(page, 'ref-add').click();                     // this is the state that used to be refused for ever
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    await expect(T(page, 'tut-note')).toHaveCount(0);
    await expect(T(page, 'tut-coach')).toContainText('An earlier attempt (“Radial lines 4”) is still in the layout');
    const r = await radials(page);
    expect(r.map((x) => x.outerId)).toEqual([ids.edge, ids.ring]);
    await T(page, 'tut-next').click();
    // the rim is cut to the ACCEPTED lines (the second set), not to the first radial reference in the project
    await waitStep(page, 'rim'); await T(page, 'tut-show').click(); await expect(T(page, 'tut-demo-panel')).toBeVisible(); await T(page, 'tut-next').click();
    await waitStep(page, 'between'); await T(page, 'tut-show').click(); await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 15_000 }); await T(page, 'tut-next').click();
    await waitStep(page, 'cut1');
    await T(page, 'tab-cut').click(); await T(page, 'tool-cut-ref').click();
    await T(page, 'cutref-ref').selectOption(r[0].id); await T(page, 'cutref-apply').click();   // the abandoned set
    await expect(T(page, 'tut-note')).toContainText('not your section lines');
    await T(page, 'tut-retry').click();
    await expect(T(page, 'tut-note')).toHaveCount(0);
    await T(page, 'cutref-ref').selectOption(r[1].id); await T(page, 'cutref-apply').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect(ids.errors).toEqual([]);
  });

  test('wrong count, then Undo, then the right count; and Try Again keeps the form while removing the attempt', async ({ page }) => {
    const ids = await toRadial(page);
    await radialForm(page, ids, { count: null });         // "How many" left at 8
    await T(page, 'ref-add').click();
    await expect(T(page, 'tut-note')).toContainText('it has 8 lines — this exercise needs 12');
    await T(page, 'undo').click();
    await expect(T(page, 'tut-note')).toHaveCount(0);     // the correction does not outlive the thing it was about
    expect(await radials(page)).toHaveLength(0);
    await T(page, 'ref-add').click();                      // same mistake again
    await expect(T(page, 'tut-note')).toBeVisible();
    await T(page, 'tut-retry').click();                    // Try Again: attempt gone, settings kept
    await expect(T(page, 'tut-note')).toHaveCount(0);
    expect(await radials(page)).toHaveLength(0);
    await expect(T(page, 'ref-source')).toHaveValue(ids.circle);
    await expect(T(page, 'ref-outer')).toHaveValue(ids.ring);
    await type(page, 'ref-count', '12'); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect(await radials(page)).toHaveLength(1);
  });

  test('several abandoned sets do not matter, and the order they were made in does not matter', async ({ page }) => {
    const ids = await toRadial(page);
    await radialForm(page, ids, { count: '10' }); await T(page, 'ref-add').click();
    await T(page, 'ref-outer').selectOption(ids.edge); await type(page, 'ref-count', '12'); await T(page, 'ref-add').click();
    await T(page, 'ref-source').selectOption(ids.edge); await T(page, 'ref-outer').selectOption(ids.ring); await T(page, 'ref-add').click();
    await expect(T(page, 'tut-note')).toContainText('its inner circle is Offset boundary 2 — it should be Circle 1');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await T(page, 'ref-source').selectOption(ids.circle); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    await expect(T(page, 'tut-coach')).toContainText('Earlier attempts');
    expect(await radials(page)).toHaveLength(4);
    // Do It Again clears every one of them and the step can be done cleanly
    await T(page, 'tut-reset-step').click();
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    expect(await radials(page)).toHaveLength(0);
    // a first radial reference that happens to be right, made AFTER a wrong one was undone, is fine too
    await radialForm(page, ids); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect(await radials(page)).toHaveLength(1);
  });

  test('choosing both circles from their labels in the drawing gives the same lines as the lists', async ({ page }) => {
    const ids = await toRadial(page);
    await T(page, 'tool-ref-radial').click();
    for (const want of ['Circle 1', 'Segmented perimeter 3']) {
      const l = page.locator('.ann-label.selectable.role-requested').first();
      await expect(l).toContainText(want); await l.click(); await page.waitForTimeout(300);
    }
    await expect(T(page, 'ref-source')).toHaveValue(ids.circle);
    await expect(T(page, 'ref-outer')).toHaveValue(ids.ring);
    await expect(page.locator('[data-testid="ann-label"][data-verdict="match"]')).toHaveCount(2);
    await type(page, 'ref-count', '12'); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect((await radials(page))[0]).toMatchObject({ sourceId: ids.circle, outerId: ids.ring, count: 12, startDeg: 0 });
  });

  test('Show Me from a stuck state starts clean, waits for a choice, can be replayed, and the step can then be done by hand — to the end of the lesson', async ({ page }) => {
    const ids = await toRadial(page);
    const before = await snapshot(page);
    // two failed attempts first
    await radialForm(page, ids, { count: '8' }); await T(page, 'ref-add').click();
    await T(page, 'ref-outer').selectOption(ids.edge); await T(page, 'ref-add').click();
    expect(await radials(page)).toHaveLength(2);
    await T(page, 'tut-show').click();
    await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 15_000 });
    // the demonstration passed the same check the learner has to pass, on a clean start
    let r = await radials(page);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ sourceId: ids.circle, outerId: ids.ring, count: 12 });
    await expect(card(page)).toHaveAttribute('data-result', 'shown');
    await expect(T(page, 'tut-state')).toHaveText(/Completed with demonstration/);
    for (const b of ['tut-try-myself', 'tut-replay', 'tut-next']) await expect(T(page, b)).toBeVisible();
    await expect(T(page, 'tut-next')).toHaveText('Continue to Next Step');
    await page.waitForTimeout(2000);                       // it never moves on by itself
    await expect(card(page)).toHaveAttribute('data-step', 'radial');
    expect((await results(page, 'pool-walkway')).radial).toBe('shown');
    // replay: same result, nothing piles up
    await T(page, 'tut-replay').click();
    await expect(T(page, 'tut-demo-panel')).toBeHidden();
    await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 15_000 });
    expect(await radials(page)).toHaveLength(1);
    // try it myself: exactly the state before the exercise
    await T(page, 'tut-try-myself').click();
    await waitStep(page, 'radial');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await expect(T(page, 'tut-state')).toHaveText(/In progress \(earlier: completed with demonstration\)/);
    expect(await snapshot(page)).toEqual(before);
    await T(page, 'tool-ref-radial').click();
    await expect(T(page, 'ref-source')).toHaveValue('');   // the form is back to its defaults, not the demonstration's values
    await expect(T(page, 'ref-count')).toHaveValue('8');
    await radialForm(page, ids); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    await expect(T(page, 'tut-state')).toHaveText(/Completed independently/);
    expect((await results(page, 'pool-walkway')).radial).toBe('done');   // upgraded
    r = await radials(page);
    expect(r).toHaveLength(1);
    await T(page, 'tut-next').click();
    // the rest of the lesson runs on that practice project without a restart
    await demoToEnd(page);
    await expect(T(page, 'complete-summary')).toContainText('You did 5 of 17 exercises on your own');
    expect(ids.errors).toEqual([]);
  });

  test('Reset Step is on the card, can be repeated without anything piling up, and keeps the earlier steps', async ({ page }) => {
    const ids = await toRadial(page);
    const before = await snapshot(page);
    const held0 = await read(page, (tw: TW) => tw.checkpointCount());
    await expect(T(page, 'tut-reset-step')).toBeVisible();   // on the card itself, not in the More menu
    await expect(T(page, 'tut-reset-step')).toHaveText('Reset Step');
    for (let n = 0; n < 6; n++) {
      await radialForm(page, ids, { count: String(6 + n) }); await T(page, 'ref-add').click();
      await T(page, 'tab-view').click(); await T(page, 'view-front').click();   // leave the view and the tab somewhere else
      await expect(T(page, 'tut-note')).toBeVisible();
      await T(page, 'tut-reset-step').click();
      await waitStep(page, 'radial');
      await expect(T(page, 'tut-note')).toHaveCount(0);
      expect(await snapshot(page)).toEqual(before);
      expect(await read(page, (tw: TW) => tw.checkpointCount())).toBe(held0);
      expect(await read(page, (tw: TW) => { const d = tw.viewportRef.current.cameraState(); const o = [d.position[0] - d.target[0], d.position[1] - d.target[1], d.position[2] - d.target[2]]; return Math.abs(o[2]) / Math.hypot(o[0], o[1], o[2]); })).toBeGreaterThan(0.99); // looking straight down again
    }
    expect((await refs(page)).map((r) => r.type)).toEqual(['circle', 'offset', 'ngon']);
    expect(await page.locator('[data-testid="ann-label"]').evaluateAll((l) => l.filter((e) => /Radial lines/.test(e.textContent ?? '')).length)).toBe(0);
    await radialForm(page, ids); await T(page, 'ref-add').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
  });

  test('going Back to a finished exercise shows it finished; repeating it asks first, then restores a consistent checkpoint', async ({ page }) => {
    const ids = await toRadial(page);
    const beforeRadial = await snapshot(page);
    await radialForm(page, ids); await T(page, 'ref-add').click(); await finished(page);
    await waitStep(page, 'rim'); await T(page, 'tab-build').click(); await T(page, 'tool-add-rim').click(); await T(page, 'add-place').click(); await finished(page);
    await waitStep(page, 'between');
    await T(page, 'tut-back').click(); await waitStep(page, 'rim');
    await T(page, 'tut-back').click(); await waitStep(page, 'radial');
    await expect(card(page)).toHaveAttribute('data-result', 'done');          // nothing was changed by going Back
    expect(await radials(page)).toHaveLength(1);
    expect((await snapshot(page)).pieces).toBe(1);
    await T(page, 'tut-reset-step').click();                                   // "Do It Again"
    await expect(T(page, 'tut-rewind')).toContainText('undoes the steps after it');
    await T(page, 'tut-rewind-no').click();
    expect(await radials(page)).toHaveLength(1);                               // declined: nothing touched
    await T(page, 'tut-reset-step').click(); await T(page, 'tut-rewind-yes').click();
    await waitStep(page, 'radial');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    expect(await snapshot(page)).toEqual(beforeRadial);                        // the rim from the later step is gone too
    expect((await results(page, 'pool-walkway')).rim).toBe('done');            // the record of it is kept
    await radialForm(page, ids); await T(page, 'ref-add').click(); await finished(page);
    await waitStep(page, 'rim');
    await expect(card(page)).toHaveAttribute('data-status', 'active');         // to be done again, on a consistent project
    await T(page, 'tab-build').click(); await T(page, 'tool-add-rim').click(); await T(page, 'add-place').click(); await finished(page);
    await waitStep(page, 'between');
    expect((await snapshot(page)).pieces).toBe(1);
  });

  test('Skip sets the step up from a clean start, says so, and records it as skipped', async ({ page }) => {
    const ids = await toRadial(page);
    await radialForm(page, ids, { count: '7' }); await T(page, 'ref-add').click();
    await T(page, 'tut-skip').click();
    await waitStep(page, 'rim');
    const r = await radials(page);
    expect(r).toHaveLength(1);
    expect(r[0].count).toBe(12);
    expect((await results(page, 'pool-walkway')).radial).toBe('skipped');
    await expect(page.locator('.toast')).toContainText('was skipped. It was set up for you');
    await T(page, 'tut-back').click(); await waitStep(page, 'radial');
    await expect(T(page, 'tut-state')).toHaveText(/Skipped/);
  });
});

test.describe('the same rule in lesson 7', () => {
  test('a wrong line or pattern left in place does not block the right one', async ({ page }) => {
    const errors = await open(page, 'layout-patterns');
    await waitStep(page, 'intro'); await T(page, 'tut-next').click();
    await waitStep(page, 'line-tool'); await T(page, 'tab-layout').click(); await T(page, 'tool-ref-line').click(); await finished(page);
    await waitStep(page, 'line');
    await type(page, 'ref-b-x', "10'"); await T(page, 'ref-add').click();
    await expect(T(page, 'tut-note')).toContainText('is 10 ft long, not 12 ft');
    await type(page, 'ref-b-x', "12'"); await T(page, 'ref-add').click();      // no Undo
    await expect(card(page)).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('the user\'s own project', () => {
  test('is untouched by attempts, demonstrations, resets and repeats in a lesson', async ({ page }) => {
    await boot(page);
    await T(page, 'tab-build').click(); await T(page, 'tool-add-post').click(); await T(page, 'add-place').click(); await T(page, 'add-place').click(); await T(page, 'undo').click();
    const mine = await read(page, (tw: TW) => { const s = tw.useApp.getState(); return { text: tw.serializeProject(s.project), past: s.history.past.length, future: s.history.future.length, selection: s.selection, tool: s.tool }; });
    await T(page, 'help-menu').click(); await T(page, 'help-lessons').click(); await T(page, 'lesson-pool-walkway-start').click();
    await expect(card(page)).toBeVisible({ timeout: 30_000 }); await idle(page);
    await waitStep(page, 'intro'); await T(page, 'tut-next').click();
    await waitStep(page, 'overhead'); await T(page, 'tut-show').click(); await expect(T(page, 'tut-demo-panel')).toBeVisible(); await T(page, 'tut-replay').click(); await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 10_000 }); await T(page, 'tut-next').click();
    await waitStep(page, 'circle'); await T(page, 'tab-layout').click(); await T(page, 'tool-ref-circle').click(); await T(page, 'ref-add').click();
    await expect(T(page, 'tut-note')).toContainText('is 10 ft across, not 18 ft');
    await T(page, 'tut-reset-step').click(); await waitStep(page, 'circle');
    await T(page, 'tut-show').click(); await expect(T(page, 'tut-demo-panel')).toBeVisible({ timeout: 10_000 }); await T(page, 'tut-try-myself').click(); await waitStep(page, 'circle');
    await T(page, 'tut-exit').click();
    const after = await read(page, (tw: TW) => { const s = tw.useApp.getState(); return { text: tw.serializeProject(s.project), past: s.history.past.length, future: s.history.future.length, selection: s.selection, tool: s.tool }; });
    expect(after).toEqual(mine);
    expect(await read(page, (tw: TW) => tw.checkpointCount())).toBe(0);         // nothing is kept once the tutorial is closed
  });
});
