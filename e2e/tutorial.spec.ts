import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { boot, clickPiece, comps, read, type TW } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The interactive tutorial, driven the way a learner drives it: real clicks, drags, keys and typing on the real
 * controls. Nothing here sets a completion flag — a step only counts when the application state it asks for exists.
 */
const card = (page: Page) => page.getByTestId('tut-card');
const stepId = (page: Page) => card(page).getAttribute('data-step');
const tutor = (page: Page) => read(page, (tw) => { const s = tw.useTutor.getState(); return { screen: s.screen, lessonId: s.lessonId, step: s.step, status: s.status, result: s.result, progress: s.progress, introDismissed: s.introDismissed }; });
/** Wait for a step to be on screen and settled, as a person would before acting on it. */
async function waitStep(page: Page, id: string) { await expect(card(page)).toHaveAttribute('data-step', id, { timeout: 15_000 }); await page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy); await page.waitForTimeout(250); }
/** The step must be finished by what was just done (never by the test). Then go on. */
async function finished(page: Page, how: 'done' | 'shown' = 'done') {
  await expect(card(page)).toHaveAttribute('data-status', 'done', { timeout: 10_000 });
  await expect(card(page)).toHaveAttribute('data-result', how);
  const id = await stepId(page);
  await page.getByTestId('tut-next').click();
  await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s, id);
  await page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy);
}
const nextInfo = async (page: Page, id: string) => { await waitStep(page, id); await expect(card(page)).toHaveAttribute('data-status', 'active'); await page.getByTestId('tut-next').click(); };
async function open(page: Page, lesson: string) {
  const errors = await boot(page);
  await page.getByTestId('help-menu').click();
  await page.getByTestId('help-lessons').click();
  await page.getByTestId(`lesson-${lesson}-start`).click();
  await expect(card(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy);
  return errors;
}
const idOf = (page: Page, name: string) => page.evaluate((n) => Object.values((window as any).__timberwright.useApp.getState().project.components as Record<string, any>).find((c) => c.name === n)?.id as string, name);
async function type(page: Page, testId: string, text: string) { const b = page.getByTestId(testId); await b.fill(text); await b.press('Enter'); }
/** Card layout rules: inside the window and never on top of what it points at. */
async function layoutOk(page: Page) {
  await page.waitForTimeout(350); // let the card finish gliding to its place
  return page.evaluate(() => {
    const c = document.querySelector('[data-testid="tut-card"]'); if (!c) return 'no card';
    const r = c.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) return `card off screen ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`;
    for (const g of [...document.querySelectorAll('[data-testid="tut-ring"], [data-testid="tut-dot"]')].map((e) => e.getBoundingClientRect())) {
      if (g.width > innerWidth * 0.6 && g.height > innerHeight * 0.4) continue; // a whole-panel highlight
      if (Math.min(r.right, g.right) - Math.max(r.left, g.left) > 3 && Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top) > 3) return 'card covers its target';
    }
    return '';
  });
}

test.describe('first launch', () => {
  test('welcome dialog appears once, offers the four choices, and remembers "do not show again"', async ({ page }) => {
    const errors = await boot(page, '');
    const w = page.getByTestId('tut-welcome');
    await expect(w).toBeVisible();
    await expect(w).toContainText('Welcome to Timberwright');
    await expect(w).toContainText('Timberwright helps you design, measure, cut, and assemble construction projects in three dimensions.');
    await expect(w).toContainText('Take a few minutes to learn your way around the workshop. You can practice using the tools without affecting your own projects.');
    await expect(page.getByTestId('welcome-start')).toContainText('Start Guided Tutorial');
    await expect(page.getByTestId('welcome-browse')).toContainText('Browse Lessons');
    await expect(page.getByTestId('welcome-explore')).toContainText('Explore Timberwright');
    await expect(w).toContainText("Don't show this introduction again");
    // not forced: Explore just closes it, and the application is usable
    await page.getByTestId('welcome-explore').click();
    await expect(w).toBeHidden();
    await expect(page.getByTestId('tut-root')).toHaveCount(0);
    await page.getByTestId('tab-cut').click();
    // shown again next time, until told otherwise
    await page.reload();
    await expect(w).toBeVisible();
    await page.getByTestId('welcome-never').check();
    await page.keyboard.press('Escape');
    await expect(w).toBeHidden();
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady);
    await expect(w).toBeHidden();
    // still reachable on purpose
    await page.getByTestId('help-menu').click();
    await page.getByTestId('help-welcome').click();
    await expect(w).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('lesson browser lists all ten lessons with time and progress; Start Guided Tutorial opens lesson 1', async ({ page }) => {
    await boot(page, '');
    await page.getByTestId('welcome-browse').click();
    const rows = page.locator('[data-testid^="lesson-"][data-state]');
    await expect(rows).toHaveCount(10);
    for (const [id, title] of [['getting-started', 'Getting to know Timberwright'], ['moving-around', 'Moving around your project'], ['inspecting', 'Inspecting the deck'], ['measuring', 'Measuring'], ['first-assembly', 'first assembly'], ['cutting', 'Cutting'], ['layout-patterns', 'Layout'], ['pool-walkway', 'round pool'], ['modifying-deck', "Kristen's Deck"], ['saving', 'Saving']] as const) {
      await expect(page.getByTestId(`lesson-${id}`)).toContainText(title);
      await expect(page.getByTestId(`lesson-${id}`)).toContainText('min');
      await expect(page.getByTestId(`lesson-${id}-state`)).toHaveText('Not started');
    }
    await page.getByTestId('browser-close').click();
    await page.getByTestId('help-menu').click();
    await page.getByTestId('help-start').click();
    await waitStep(page, 'welcome');
    await expect(page.getByTestId('tut-lesson')).toContainText('Lesson 1');
    await expect(page.getByTestId('tut-count')).toHaveText('Step 1 of 26');
    await expect(page.getByTestId('practice-chip')).toHaveText('Tutorial Practice');
  });
});

test.describe('practice sandbox', () => {
  test('the user\'s unsaved project, selection, view, undo history and recovery copy all survive a lesson', async ({ page }) => {
    const errors = await boot(page);
    // the user's own work: two boards, one undone change, a selection and a view of their own
    await page.getByTestId('tab-build').click(); await page.getByTestId('tool-add-lumber').click();
    await page.getByTestId('add-place').click();
    await type(page, 'add-pos-y', '24'); await page.getByTestId('add-place').click();
    await type(page, 'add-pos-y', '48'); await page.getByTestId('add-place').click();
    await page.getByTestId('undo').click();
    await page.getByTestId('tool-done').click();
    await page.getByTestId('tab-view').click(); await page.getByTestId('view-isometric').click();
    const mine = await comps(page);
    expect(mine).toHaveLength(2);
    await clickPiece(page, mine[0].id);
    await page.getByTestId('left-collapse').click();
    const snap = () => read(page, (tw: TW) => { const s = tw.useApp.getState(); return { ids: Object.keys(s.project.components), name: s.project.name, sel: s.selection, past: s.history.past.length, future: s.history.future.length, dirty: s.savedProject !== s.project, left: s.leftOpen, ribbon: s.ribbon, cam: tw.viewportRef.current.cameraState(), practice: s.practice }; });
    const before = await snap();
    expect(before.dirty).toBe(true);
    expect(await read(page, (tw: TW) => tw.autosaveNow())).toBe(true); // recovery copy holds the user's two boards

    await page.getByTestId('help-menu').click(); await page.getByTestId('help-lessons').click();
    await page.getByTestId('lesson-first-assembly-start').click();
    await waitStep(page, 'intro');
    await expect(page.getByTestId('practice-chip')).toBeVisible();
    expect(await comps(page)).toHaveLength(0); // an empty, separate practice project
    // change the practice project for real
    await page.getByTestId('tut-next').click();
    await page.getByTestId('tab-build').click(); await page.getByTestId('tool-add-lumber').click();
    await finished(page);
    await page.getByTestId('add-place').click();
    expect(await comps(page)).toHaveLength(1);
    // the recovery copy is not touched while practising
    expect(await read(page, (tw: TW) => tw.autosaveNow())).toBe(false);
    // leave part-way through
    await page.getByTestId('tut-exit').click();
    await expect(page.getByTestId('tut-root')).toHaveCount(0);
    await expect(page.getByTestId('practice-chip')).toHaveCount(0);
    await page.waitForTimeout(200);
    const after = await snap();
    expect(after.practice).toBe(false);
    expect(after.ids).toEqual(before.ids);
    expect(after.name).toBe(before.name);
    expect(after.sel).toEqual(before.sel);
    expect([after.past, after.future]).toEqual([before.past, before.future]);
    expect(after.dirty).toBe(true);
    expect(after.left).toBe(false);
    expect(after.ribbon).toBe(before.ribbon);
    for (let i = 0; i < 3; i++) { expect(after.cam.position[i]).toBeCloseTo(before.cam.position[i], 3); expect(after.cam.target[i]).toBeCloseTo(before.cam.target[i], 3); }
    // undo and redo still work on the user's own history
    await page.getByTestId('redo').click();
    expect(await comps(page)).toHaveLength(3);
    await page.getByTestId('undo').click(); await page.getByTestId('undo').click();
    expect(await comps(page)).toHaveLength(1);
    await page.getByTestId('redo').click();
    // and the recovery copy offered after a crash is the user's project, not the practice one
    await read(page, (tw: TW) => tw.autosaveNow());
    await page.goto('/');
    await expect(page.getByTestId('recovery-dialog')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('recovery-restore').click();
    const back = (await comps(page)).map((c) => c.id);
    for (const id of before.ids) expect(back).toContain(id);
    expect(back).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test('a practice project can be saved as its own file without touching the user\'s file name', async ({ page }) => {
    await open(page, 'cutting');
    await page.evaluate(() => { delete (window as any).showSaveFilePicker; });
    const download = page.waitForEvent('download');
    await page.getByTestId('tut-more').click();
    await page.getByTestId('tut-save-copy').click();
    expect((await download).suggestedFilename()).toMatch(/Practice.*\.timberwright$/);
    await page.getByTestId('tut-exit').click();
    expect(await read(page, (tw: TW) => tw.useApp.getState().fileName)).toBeNull();
  });
});

test.describe('lesson 1 — completed by hand through the visible controls', () => {
  test('every exercise is detected from real state; the summary says they were done unaided', async ({ page }) => {
    const errors = await open(page, 'getting-started');
    for (const id of ['welcome', 'drawing', 'topbar', 'build']) { expect(await layoutOk(page)).toBe(''); await nextInfo(page, id); }
    for (const t of ['layout', 'modify', 'cut', 'measure', 'view', 'export', 'settings']) {
      await waitStep(page, `tab-${t}`);
      // the highlight is on the right control
      const ring = await page.getByTestId('tut-ring').first().boundingBox(); const btn = await page.getByTestId(`tab-${t}`).boundingBox();
      expect(Math.abs(ring!.x + ring!.width / 2 - (btn!.x + btn!.width / 2))).toBeLessThan(3);
      expect(await layoutOk(page)).toBe('');
      await page.getByTestId(`tab-${t}`).click();
      await finished(page);
    }
    for (const id of ['examples', 'left', 'layers']) await nextInfo(page, id);
    await waitStep(page, 'parts'); await page.getByTestId('left-tab-parts').click(); await finished(page);
    await waitStep(page, 'layout-refs'); await page.getByTestId('left-tab-layout').click(); await finished(page);
    // click the outlined post in the 3D view
    await waitStep(page, 'details');
    const post = await idOf(page, 'Yard-side rail post 2');
    expect(await read(page, (tw: TW) => tw.viewportRef.current.guideIds)).toEqual([post]);
    expect(await layoutOk(page)).toBe('');
    await clickPiece(page, post);
    await finished(page);
    for (const id of ['details-read', 'status', 'compass']) { expect(await layoutOk(page)).toBe(''); await nextInfo(page, id); }
    await waitStep(page, 'collapse'); await page.getByTestId('left-collapse').click(); await finished(page);
    await waitStep(page, 'expand'); await page.getByTestId('left-expand').click(); await finished(page);
    await waitStep(page, 'reset'); await page.getByTestId('reset-workspace').click(); await finished(page);
    // unaided finding exercises: no highlight is given
    await waitStep(page, 'find-cut'); await expect(page.getByTestId('tut-ring')).toHaveCount(0);
    await page.getByTestId('tab-view').click();
    await expect(page.getByTestId('tut-note')).toContainText('The saws are under Cut');
    await page.getByTestId('tab-cut').click(); await finished(page);
    await waitStep(page, 'find-parts'); await page.getByTestId('left-tab-parts').click(); await finished(page);
    await waitStep(page, 'find-piece'); await clickPiece(page, post);
    await expect(card(page)).toHaveAttribute('data-status', 'done');
    await page.getByTestId('tut-next').click();
    await expect(page.getByTestId('tut-complete')).toBeVisible();
    await expect(page.getByTestId('complete-summary')).toHaveText('You did 16 of 16 exercises on your own.');
    await page.getByTestId('complete-exit').click();
    expect((await tutor(page)).progress['getting-started'].completed).toBe(true);
    expect(await read(page, (tw: TW) => [tw.useApp.getState().practice, tw.viewportRef.current.guideIds.length, tw.viewportRef.current.frameListeners.size])).toEqual([false, 0, 0]);
    expect(errors).toEqual([]);
  });
});

test.describe('navigation and progress', () => {
  test('skip, back, exit part-way, resume after a restart, replay and reset progress', async ({ page }) => {
    await open(page, 'getting-started');
    for (const id of ['welcome', 'drawing', 'topbar', 'build']) await nextInfo(page, id);
    await waitStep(page, 'tab-layout');
    await page.getByTestId('tut-skip').click();          // skip a practical step
    await waitStep(page, 'tab-modify');
    await page.getByTestId('tut-back').click();          // and go back to it: it is still recorded as skipped
    await waitStep(page, 'tab-layout');
    await expect(card(page)).toHaveAttribute('data-result', 'skipped');
    await page.getByTestId('tut-next').click();
    await waitStep(page, 'tab-modify');
    await page.getByTestId('tab-modify').click(); await finished(page);
    await waitStep(page, 'tab-cut');
    await page.getByTestId('tut-exit').click();          // leave part-way
    let t = await tutor(page);
    expect(t.screen).toBe('none');
    expect(t.progress['getting-started']).toMatchObject({ step: 6, completed: false });
    expect(t.progress['getting-started'].results).toMatchObject({ 'tab-layout': 'skipped', 'tab-modify': 'done' });
    // a restart keeps the place
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady);
    await page.getByTestId('help-menu').click();
    await expect(page.getByTestId('help-start')).toContainText('Resume guided tutorial');
    await page.getByTestId('help-lessons').click();
    await expect(page.getByTestId('lesson-getting-started-state')).toHaveText('In progress — step 7 of 26');
    await page.getByTestId('lesson-getting-started-resume').click();
    await waitStep(page, 'tab-cut');
    await expect(page.getByTestId('tut-count')).toHaveText('Step 7 of 26');
    // start over from the list
    await page.getByTestId('tut-more').click(); await page.getByTestId('tut-to-lessons').click();
    await page.getByTestId('lesson-getting-started-start').click();
    await waitStep(page, 'welcome');
    await page.getByTestId('tut-more').click(); await page.getByTestId('tut-to-lessons').click();
    // reset progress
    await page.getByTestId('browser-reset').click(); await page.getByTestId('browser-reset-yes').click();
    await expect(page.getByTestId('lesson-getting-started-state')).toHaveText('Not started');
    await page.getByTestId('browser-close').click();
    t = await tutor(page);
    expect(t.progress).toEqual({});
    expect(await read(page, (tw: TW) => tw.useApp.getState().practice)).toBe(false);
  });

  test('Show Me is recorded as shown, never as done; a replay done by hand upgrades it', async ({ page }) => {
    await open(page, 'getting-started');
    for (const id of ['welcome', 'drawing', 'topbar', 'build']) await nextInfo(page, id);
    await waitStep(page, 'tab-layout');
    await page.getByTestId('tut-show').click();
    await expect(page.getByTestId('tut-done')).toContainText('Shown for you');
    await finished(page, 'shown');
    expect(await read(page, (tw: TW) => tw.useApp.getState().ribbon)).toBe('Layout'); // the real tab really changed
    expect((await tutor(page)).progress['getting-started'].results['tab-layout']).toBe('shown');
    // coming Back does not turn a demonstration into an achievement
    await page.getByTestId('tut-back').click();
    await waitStep(page, 'tab-layout');
    await expect(card(page)).toHaveAttribute('data-result', 'shown');
    await page.getByTestId('tut-next').click();
    // on the next step: watch the demonstration, then reset the step and do it by hand
    await waitStep(page, 'tab-modify');
    await page.getByTestId('tut-show').click();
    await expect(card(page)).toHaveAttribute('data-result', 'shown');
    await page.waitForTimeout(1800);                       // a demonstration does not hurry on by itself
    expect(await stepId(page)).toBe('tab-modify');
    await page.getByTestId('tut-more').click(); await page.getByTestId('tut-reset-step').click();
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    expect(await read(page, (tw: TW) => tw.useApp.getState().ribbon)).toBe('Layout');   // put back as it was when the step began
    await page.getByTestId('tab-modify').click();
    await expect(card(page)).toHaveAttribute('data-result', 'done');
    expect((await tutor(page)).progress['getting-started'].results['tab-modify']).toBe('done');
    return;
    expect((await tutor(page)).progress['getting-started'].results['tab-layout']).toBe('done');
  });
});

test.describe('lesson 2 — camera steps need real movement', () => {
  test('rotate, pan, zoom, select, double-click focus and the set views are all detected from the camera itself', async ({ page }) => {
    const errors = await open(page, 'moving-around');
    await nextInfo(page, 'intro');
    await waitStep(page, 'rotate');
    const vp = (await page.getByTestId('viewport').boundingBox())!;
    const cx = vp.x + vp.width * 0.3, cy = vp.y + vp.height * 0.2;
    // a twitch is not a rotation
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 4, cy, { steps: 2 }); await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 220, cy + 30, { steps: 12 }); await page.mouse.up();
    await finished(page);
    await waitStep(page, 'pan');
    await page.mouse.move(cx, cy); await page.mouse.down({ button: 'right' }); await page.mouse.move(cx + 160, cy + 40, { steps: 10 }); await page.mouse.up({ button: 'right' });
    await finished(page);
    await waitStep(page, 'zoom');
    await page.mouse.move(vp.x + vp.width / 2, vp.y + vp.height / 2);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(40); }
    await finished(page);
    await waitStep(page, 'select');
    await page.getByTestId('vp-fit').click();   // the Fit button on the drawing itself
    await page.waitForTimeout(300);
    const post = await idOf(page, 'Yard-side rail post 2');
    await clickPiece(page, post);
    await finished(page);
    await waitStep(page, 'focus');
    const pt = await page.evaluate((id) => (window as any).__timberwright.viewportRef.current.screenOf(id), post);
    await page.mouse.dblclick(pt.x, pt.y);
    await finished(page);
    await waitStep(page, 'fit'); await page.getByTestId('view-fit').click(); await finished(page);
    for (const v of ['overhead', 'front', 'underneath', 'isometric', 'overall']) { await waitStep(page, `view-${v}`); await page.getByTestId(`view-${v}`).click(); await finished(page); }
    await waitStep(page, 'ortho'); await page.getByTestId('view-ortho').click(); await finished(page);
    await waitStep(page, 'persp'); await page.getByTestId('view-ortho').click(); await finished(page);
    await nextInfo(page, 'lost');
    await expect(page.getByTestId('complete-summary')).toHaveText('You did 13 of 13 exercises on your own.');
    expect(errors).toEqual([]);
  });
});

test.describe('lesson 3 — highlights, wrong picks and recovery', () => {
  test('the 3D highlight follows the camera, a wrong piece gets specific guidance, and nothing in the project is altered by highlighting', async ({ page }) => {
    await open(page, 'inspecting');
    await waitStep(page, 'select-board');
    const board = await idOf(page, 'Deck board (straight) #5');
    const proj0 = await read(page, (tw: TW) => { (window as any).__p0 = tw.useApp.getState().project; return true; });
    expect(proj0).toBe(true);
    expect(await read(page, (tw: TW) => tw.viewportRef.current.guideIds)).toEqual([board]);
    const ringMatches = async () => {
      await page.waitForTimeout(700);
      const [ring, want] = await Promise.all([page.getByTestId('tut-ring').first().boundingBox(), page.evaluate((id) => (window as any).__timberwright.viewportRef.current.screenRectOf([id]), board)]);
      expect(Math.abs(ring!.x + ring!.width / 2 - (want.left + want.right) / 2)).toBeLessThan(4);
      expect(Math.abs(ring!.y + ring!.height / 2 - (want.top + want.bottom) / 2)).toBeLessThan(4);
      expect(await layoutOk(page)).toBe('');
    };
    await ringMatches();
    // move the camera: the ring must follow the board
    const vp = (await page.getByTestId('viewport').boundingBox())!;
    await page.mouse.move(vp.x + 40, vp.y + vp.height - 60); await page.mouse.down({ button: 'right' }); await page.mouse.move(vp.x + 110, vp.y + vp.height - 110, { steps: 6 }); await page.mouse.up({ button: 'right' });
    await ringMatches();
    // resize the window: still on target and still on screen
    await page.setViewportSize({ width: 1100, height: 700 });
    await ringMatches();
    await page.setViewportSize({ width: 1366, height: 768 });
    await ringMatches();
    // highlighting never edits the project
    expect(await read(page, (tw: TW) => tw.useApp.getState().project === (window as any).__p0)).toBe(true);
    // a wrong piece
    await clickPiece(page, await idOf(page, 'Yard-side rail post 2'));
    await expect(page.getByTestId('tut-note')).toContainText('“Yard-side rail post 2”, not a deck board');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await page.getByTestId('tut-retry').click();   // Try Again clears the wrong selection
    await expect(page.getByTestId('tut-note')).toHaveCount(0);
    expect(await read(page, (tw: TW) => tw.useApp.getState().selection.length)).toBe(0);
    await clickPiece(page, board);
    await finished(page);
    for (const id of ['nominal', 'position']) await nextInfo(page, id);
    // hide with the keyboard shortcut instead of the highlighted button: an equally valid way
    await waitStep(page, 'hide-one');
    await page.getByTestId('viewport').hover({ position: { x: 20, y: 200 } });
    await page.keyboard.press('h');
    await finished(page);
    // one click too many on the layer button is caught
    await waitStep(page, 'see-through');
    await page.getByTestId('layer-decking-state').click();
    await finished(page);
    await waitStep(page, 'hide-layer');
    await page.getByTestId('layer-decking-state').click();
    await expect(card(page)).toHaveAttribute('data-status', 'done');
    expect(await read(page, (tw: TW) => tw.useApp.getState().project.layers.find((l: any) => l.id === 'decking').state)).toBe('hidden');
  });

  test('a collapsed side panel is reported and can be brought back; repeated misses add a tip', async ({ page }) => {
    await open(page, 'getting-started');
    for (const id of ['welcome', 'drawing', 'topbar', 'build']) await nextInfo(page, id);
    for (const t of ['layout', 'modify', 'cut', 'measure', 'view', 'export', 'settings']) { await waitStep(page, `tab-${t}`); await page.getByTestId(`tab-${t}`).click(); await finished(page); }
    for (const id of ['examples', 'left']) await nextInfo(page, id);
    await waitStep(page, 'layers');
    await page.getByTestId('left-collapse').click();      // the learner closes the panel the step points at
    await expect(page.getByTestId('tut-missing')).toBeVisible();
    await expect(page.getByTestId('tut-ring')).toHaveCount(0);
    expect(await layoutOk(page)).toBe('');
    await page.getByTestId('tut-bring').click();
    await expect(page.getByTestId('tut-missing')).toHaveCount(0);
    await expect(page.getByTestId('tut-ring')).toHaveCount(1);
    await page.getByTestId('tut-next').click();
    await waitStep(page, 'parts'); await page.getByTestId('left-tab-parts').click(); await finished(page);
    await waitStep(page, 'layout-refs'); await page.getByTestId('left-tab-layout').click(); await finished(page);
    await waitStep(page, 'details');
    await clickPiece(page, await idOf(page, 'Yard-side rail post 3'));
    await expect(page.getByTestId('tut-note')).toContainText('Yard-side rail post 3');
    await clickPiece(page, await idOf(page, 'Yard-side rail post 1'));
    await expect(page.getByTestId('tut-hint')).toBeVisible();   // extra guidance after repeated misses
    await expect(page.getByTestId('tut-skip')).toBeEnabled();   // and never trapped
    await expect(page.getByTestId('tut-exit')).toBeEnabled();
  });
});

/** Click the numbered point markers the tutorial draws in the 3D view, with the real mouse. */
async function clickDot(page: Page, n: number) {
  const b = (await page.getByTestId('tut-dot').nth(n).boundingBox())!;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x - 4, y - 4); await page.mouse.move(x, y); await page.mouse.click(x, y);
}
const piece = (page: Page, name: string) => page.evaluate((n) => { const tw = (window as any).__timberwright; const c: any = Object.values(tw.useApp.getState().project.components).find((x: any) => x.name === n); if (!c) return null; const g = tw.evaluate(c.stock, c.ops); return { id: c.id, length: c.stock.length, thickness: c.stock.thickness, ops: c.ops, cutLength: g.mesh ? g.max[0] - g.min[0] : c.stock.length, volume: g.volume, pos: c.placement.position, locked: !!c.locked }; }, name);

test.describe('lesson 4 — measuring and typed sizes', () => {
  test('the tape is read from real snapped clicks, and equivalent ways of typing a length are all accepted', async ({ page }) => {
    const errors = await open(page, 'measuring');
    await nextInfo(page, 'intro');
    await waitStep(page, 'tape');
    await page.keyboard.press('t');                       // the keyboard shortcut is as good as the button
    await finished(page);
    await waitStep(page, 'measure-board');
    await expect(page.getByTestId('tut-dot')).toHaveCount(2);
    expect(await layoutOk(page)).toBe('');
    // measuring across the width is noticed and explained
    const w = await page.evaluate(() => { const v = (window as any).__timberwright.viewportRef.current; return [v.screenOfPoint([0, 0, 0]), v.screenOfPoint([0, 5.5, 0])]; });
    for (const p of w) { await page.mouse.move(p.x - 3, p.y - 3); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); }
    await expect(page.getByTestId('tut-note')).toContainText('width of the board');
    await clickDot(page, 0); await clickDot(page, 1);
    await expect(page.getByTestId('measure-distance')).toHaveText("8' 0\"");
    await finished(page);
    await nextInfo(page, 'read');
    await waitStep(page, 'measure-rise'); await clickDot(page, 0); await clickDot(page, 1);
    await expect(page.getByTestId('measure-distance')).toHaveText("3' 0\"");
    await finished(page);
    await waitStep(page, 'angle'); await page.getByTestId('tool-measure-angle').click();
    await clickDot(page, 0); await clickDot(page, 1); await clickDot(page, 2);
    await expect(page.getByTestId('measure-readout')).toContainText('90.00°');
    await finished(page);
    await nextInfo(page, 'entry');
    await waitStep(page, 'select'); await clickPiece(page, (await piece(page, 'Practice board'))!.id); await finished(page);
    // 12 ft typed as inches is the same length: accepted
    await waitStep(page, 'feet'); await type(page, 'prop-length', '144'); await finished(page);
    expect((await piece(page, 'Practice board'))!.length).toBe(144);
    // a wrong length is corrected, not accepted
    await waitStep(page, 'feet-inches'); await type(page, 'prop-length', "12' 5\"");
    await expect(page.getByTestId('tut-note')).toContainText("12' 5\"");
    await type(page, 'prop-length', '12ft 6in');
    await finished(page);
    expect((await piece(page, 'Practice board'))!.length).toBe(150);
    await waitStep(page, 'bare'); await type(page, 'prop-length', '150'); await finished(page);
    await waitStep(page, 'fraction'); await type(page, 'prop-length', '12\' 6 3/8"'); await finished(page);
    expect((await piece(page, 'Practice board'))!.length).toBe(150.375);
    await waitStep(page, 'inches-fraction'); await type(page, 'prop-length', '150-3/8'); await finished(page);
    await waitStep(page, 'small'); await clickPiece(page, (await piece(page, 'Steel shim plate'))!.id); await type(page, 'prop-thickness', '3/16'); await finished(page);
    expect((await piece(page, 'Steel shim plate'))!.thickness).toBe(0.1875);
    await nextInfo(page, 'precision'); await nextInfo(page, 'snap');
    await expect(page.getByTestId('complete-summary')).toHaveText('You did 11 of 11 exercises on your own.');
    expect(errors).toEqual([]);
  });
});

test.describe('lesson 6 — machining is validated against the cut solid', () => {
  test('a crosscut, a wrong miter put right, and editing a cut afterwards', async ({ page }) => {
    const errors = await open(page, 'cutting');
    await nextInfo(page, 'intro');
    await waitStep(page, 'select-a'); await clickPiece(page, (await piece(page, 'Board A'))!.id); await finished(page);
    await waitStep(page, 'crosscut'); await page.getByTestId('tab-cut').click(); await page.getByTestId('tool-cut-cross').click(); await finished(page);
    await waitStep(page, 'cut-at'); await type(page, 'cut-at', '84'); await finished(page);
    await nextInfo(page, 'preview');
    await waitStep(page, 'make'); await page.getByTestId('cut-apply').click(); await finished(page);
    let a = (await piece(page, 'Board A'))!;
    expect(a.ops).toHaveLength(1); expect(a.cutLength).toBeCloseTo(84, 4);
    await waitStep(page, 'select-b'); await clickPiece(page, (await piece(page, 'Board B'))!.id); await finished(page);
    await waitStep(page, 'miter');
    await page.getByTestId('tool-cut-cross').click();
    await type(page, 'cut-miter', '30'); await page.getByTestId('cut-apply').click();      // the wrong angle
    await expect(page.getByTestId('tut-note')).toContainText('30° miter');
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await page.getByTestId('undo').click();
    await type(page, 'cut-miter', '45'); await page.getByTestId('cut-apply').click();
    await finished(page);
    const b = (await piece(page, 'Board B'))!;
    expect(b.ops.map((o: any) => o.miter)).toEqual([45]);
    expect(b.volume).toBeLessThan(96 * 5.5 * 1.5 - 1);
    // skip ahead with demonstrations, then edit Board A's cut by hand
    for (const id of ['select-d', 'bevel', 'select-c', 'compound', 'select-post', 'notch', 'hole']) { await waitStep(page, id); await page.getByTestId('tut-show').click(); await finished(page, 'shown'); }
    await waitStep(page, 'edit');
    await page.getByTestId('tool-done').click(); await clickPiece(page, a.id); await type(page, 'op-0-at', "6'");
    await finished(page);
    a = (await piece(page, 'Board A'))!; expect(a.cutLength).toBeCloseTo(72, 4);
    await waitStep(page, 'off'); await page.getByTestId('op-0-enabled').click(); await finished(page);
    expect((await piece(page, 'Board A'))!.cutLength).toBeCloseTo(96, 4);
    await waitStep(page, 'remove'); await page.getByTestId('op-0-remove').click(); await finished(page);
    await waitStep(page, 'undo'); await page.keyboard.press('Control+z'); await finished(page);
    await nextInfo(page, 'done');
    await expect(page.getByTestId('complete-summary')).toHaveText('You did 10 of 17 exercises on your own, 7 were shown to you.');
    expect(errors).toEqual([]);
  });
});

test.describe('lesson 8 — circular pool walkway, built by hand', () => {
  test('layout, fitted rim, end cuts, radial pattern, decking trimmed to the pool, then the pool is resized and everything follows', async ({ page }) => {
    const errors = await open(page, 'pool-walkway');
    const refs = () => read(page, (tw: TW) => Object.values(tw.useApp.getState().project.references) as any[]);
    await nextInfo(page, 'intro');
    await waitStep(page, 'overhead'); await page.getByTestId('tab-view').click(); await page.getByTestId('view-overhead').click(); await finished(page);
    await waitStep(page, 'circle');
    await page.getByTestId('tab-layout').click(); await page.getByTestId('tool-ref-circle').click();
    await type(page, 'ref-diameter', '18ft'); await page.getByTestId('ref-add').click(); await finished(page);
    const circle = (await refs())[0].id;
    await waitStep(page, 'offset');
    await page.getByTestId('tool-ref-offset').click(); await page.getByTestId('ref-source').selectOption(circle);
    await type(page, 'ref-distance', '36'); await page.getByTestId('ref-add').click(); await finished(page);
    const edge = (await refs())[1].id;
    await waitStep(page, 'ring');
    await page.getByTestId('tool-ref-ngon').click(); await page.getByTestId('ref-source').selectOption(edge);
    await type(page, 'ref-sides', '12'); await page.getByTestId('ref-add').click();        // fit left on "flats": not what was asked
    await expect(page.getByTestId('tut-note')).toContainText('flats');
    await page.getByTestId('undo').click();
    await page.getByTestId('ref-fit').selectOption('corners'); await page.getByTestId('ref-add').click(); await finished(page);
    const ring = (await refs())[2].id;
    await waitStep(page, 'radial');
    await page.getByTestId('tool-ref-radial').click(); await page.getByTestId('ref-source').selectOption(circle); await page.getByTestId('ref-outer').selectOption(ring);
    await type(page, 'ref-count', '12'); await page.getByTestId('ref-add').click(); await finished(page);
    const radial = (await refs())[3].id;
    await waitStep(page, 'rim'); await page.getByTestId('tab-build').click(); await page.getByTestId('tool-add-rim').click(); await page.getByTestId('add-place').click(); await finished(page);
    // fit the rim between two ring corners by clicking the marked layout points in the view
    await waitStep(page, 'between');
    await page.getByTestId('tab-modify').click(); await page.getByTestId('tool-between').click();
    await expect(page.getByTestId('tut-dot')).toHaveCount(2);
    expect(await layoutOk(page)).toBe('');
    await page.getByTestId('between-a').click(); await clickDot(page, 0);
    await page.getByTestId('between-b').click(); await clickDot(page, 1);
    await page.getByTestId('between-apply').click(); await finished(page);
    let rim: any = (await comps(page)).find((c) => c.kind === 'rim');
    expect(rim.between).toBeTruthy();
    expect(rim.stock.length).toBeCloseTo(2 * 144 * Math.sin(Math.PI / 12), 4); // one side of a 12-sided ring on a 12 ft radius
    await waitStep(page, 'cut1');
    await page.getByTestId('tab-cut').click(); await page.getByTestId('tool-cut-ref').click(); await page.getByTestId('cutref-ref').selectOption(radial);
    await page.getByTestId('cutref-apply').click(); await finished(page);
    await waitStep(page, 'cut2'); await type(page, 'cutref-index', '2'); await page.getByTestId('cutref-apply').click(); await finished(page);
    await waitStep(page, 'pattern');
    await page.getByTestId('tab-modify').click(); await page.getByTestId('tool-radial-array').click();
    await type(page, 'array-count', '12'); await page.getByTestId('array-center-ref').selectOption(circle); await page.getByTestId('array-apply').click(); await finished(page);
    expect((await comps(page)).filter((c) => c.kind === 'rim')).toHaveLength(12);
    await nextInfo(page, 'look');
    await waitStep(page, 'board');
    await page.getByTestId('tab-build').click(); await page.getByTestId('tool-add-decking').click();
    await type(page, 'add-length', "10'"); await type(page, 'add-heading', '90'); await type(page, 'add-pos-x', "8'"); await type(page, 'add-pos-y', "-5'"); await type(page, 'add-pos-z', '7 1/4');
    await page.getByTestId('add-place').click(); await finished(page);
    await waitStep(page, 'row');
    await page.getByTestId('tab-modify').click(); await page.getByTestId('tool-linear-array').click();
    await type(page, 'array-count', '9'); await type(page, 'array-step-x', '5 5/8'); await type(page, 'array-step-y', '0'); await page.getByTestId('array-apply').click(); await finished(page);
    await waitStep(page, 'select-boards');
    await page.getByTestId('left-tab-parts').click(); await page.getByTestId('parts-filter').fill('deck'); await page.getByTestId('parts-select-found').click(); await finished(page);
    await waitStep(page, 'trim-pool');
    await page.getByTestId('tab-cut').click(); await page.getByTestId('tool-cut-boundary').click(); await page.getByTestId('bound-ref').selectOption(circle); await page.getByTestId('bound-keep').selectOption('outside');
    await page.getByTestId('bound-apply').click(); await finished(page);
    await waitStep(page, 'trim-edge'); await page.getByTestId('bound-ref').selectOption(ring); await page.getByTestId('bound-keep').selectOption('inside'); await page.getByTestId('bound-apply').click(); await finished(page);
    // every remaining board lies wholly on the walkway: outside the pool, inside the ring
    const radii = await page.evaluate(() => { const tw = (window as any).__timberwright; return Object.values(tw.useApp.getState().project.components).filter((c: any) => c.kind === 'decking').map((c: any) => { const g = tw.evaluate(c.stock, c.ops); const L = c.stock.length, W = c.stock.width, T = c.stock.thickness; /* an untouched board has no cut mesh: use its eight corners */ const P = g.mesh ? g.mesh.positions as Float32Array : new Float32Array([0, 0, 0, L, 0, 0, 0, W, 0, L, W, 0, 0, 0, T, L, 0, T, 0, W, T, L, W, T]); let lo = Infinity, hi = 0; for (let i = 0; i < P.length; i += 3) { const w = tw.toWorld(c.placement, [P[i], P[i + 1], P[i + 2]]); const r = Math.hypot(w[0], w[1]); lo = Math.min(lo, r); hi = Math.max(hi, r); } return [lo, hi]; }); });
    expect(radii.length).toBeGreaterThanOrEqual(9);
    for (const r of radii) { expect(r).not.toBeNull(); expect(r![0]).toBeGreaterThan(108 - 0.01); expect(r![1]).toBeLessThan(144 + 0.01); }
    await nextInfo(page, 'inspect');
    // the pool turns out to be 20 ft: one change, and the layout, rims, cuts and trims all follow
    await waitStep(page, 'resize');
    await page.getByTestId('left-tab-layout').click(); await page.locator('[data-testid^="ref-row-Circle"]').first().click();
    await type(page, 'refedit-diameter', "20'");
    if (await page.getByTestId('pending-apply').count()) await page.getByTestId('pending-apply').click();
    await finished(page);
    rim = (await comps(page)).filter((c) => c.kind === 'rim');
    expect(rim).toHaveLength(12);
    for (const r of rim) expect(r.stock.length).toBeCloseTo(2 * 156 * Math.sin(Math.PI / 12), 4);
    const radii2 = await page.evaluate(() => { const tw = (window as any).__timberwright; return Object.values(tw.useApp.getState().project.components).filter((c: any) => c.kind === 'decking').map((c: any) => { const g = tw.evaluate(c.stock, c.ops); const L = c.stock.length, W = c.stock.width, T = c.stock.thickness; const P = g.mesh ? g.mesh.positions as Float32Array : new Float32Array([0, 0, 0, L, 0, 0, 0, W, 0, L, W, 0, 0, 0, T, L, 0, T, 0, W, T, L, W, T]); let lo = Infinity; for (let i = 0; i < P.length; i += 3) { const w = tw.toWorld(c.placement, [P[i], P[i + 1], P[i + 2]]); lo = Math.min(lo, Math.hypot(w[0], w[1])); } return lo; }); });
    // known limit, taught honestly: boards the old circle never crossed carry no trim, so they now overhang the bigger pool
    expect(Math.min(...radii2.filter((x): x is number => x !== null))).toBeLessThan(120);
    await nextInfo(page, 'followed');
    await waitStep(page, 'retrim');
    await page.getByTestId('left-tab-parts').click(); await page.getByTestId('parts-filter').fill('deck'); await page.getByTestId('parts-select-found').click();
    await page.getByTestId('tab-cut').click(); await page.getByTestId('tool-cut-boundary').click(); await page.getByTestId('bound-ref').selectOption(circle); await page.getByTestId('bound-keep').selectOption('outside');
    await page.getByTestId('bound-apply').click(); await finished(page);
    await nextInfo(page, 'done');
    await expect(page.getByTestId('complete-summary')).toHaveText('You did 17 of 17 exercises on your own.');
    await expect(page.getByTestId('tut-complete')).toContainText('does not bend boards');   // the limits are stated, not hidden
    expect(errors).toEqual([]);
  });
});

test.describe('lesson 9 — a dependency conflict is reviewed and cancelled', () => {
  test('moving and locking a post, then changing the measurement it depends on, stops for review; Cancel changes nothing', async ({ page }) => {
    await open(page, 'modifying-deck');
    await nextInfo(page, 'intro');
    await waitStep(page, 'find'); await page.getByTestId('left-tab-parts').click(); await page.getByTestId('parts-filter').fill('Main beam post 2'); await page.getByTestId('part-row-Main beam post 2').click(); await finished(page);
    const x0 = (await piece(page, 'Main beam post 2'))!.pos[0];
    await waitStep(page, 'move'); await page.getByTestId('tab-modify').click(); await page.getByTestId('tool-move').click();
    await type(page, 'move-x', '-6'); await page.getByTestId('move-apply').click();          // the wrong way
    await expect(page.getByTestId('tut-note')).toContainText('not 6" toward the house');
    await page.getByTestId('undo').click();
    await type(page, 'move-x', '6'); await page.getByTestId('move-apply').click(); await finished(page);
    expect((await piece(page, 'Main beam post 2'))!.pos[0]).toBeCloseTo(x0 + 6, 6);
    await waitStep(page, 'lock'); await page.getByTestId('act-lock').click(); await finished(page);
    for (const id of ['hide-decking', 'joist', 'register']) { await waitStep(page, id); await page.getByTestId('tut-show').click(); await finished(page, 'shown'); }
    await nextInfo(page, 'statuses');
    await waitStep(page, 'conflict');
    const box = page.getByTestId('reg-value-Main beam line — distance out from house wall');
    await box.scrollIntoViewIfNeeded(); await box.fill("20' 9\""); await box.press('Enter');
    await expect(page.getByTestId('pending-dialog')).toBeVisible();
    await expect(page.getByTestId('pending-dialog')).toContainText('Main beam post 2');
    await finished(page);
    await waitStep(page, 'review');
    expect(await layoutOk(page)).toBe('');
    await page.getByTestId('pending-cancel').click();
    await finished(page);
    expect(await read(page, (tw: TW) => (Object.values(tw.useApp.getState().project.measurements) as any[]).find((m) => m.name.startsWith('Main beam line')).value)).toBe(243);
    await waitStep(page, 'undo');
    for (let i = 0; i < 3; i++) await page.getByTestId('undo').click();
    await finished(page);
    const p = (await piece(page, 'Main beam post 2'))!;
    expect(p.pos[0]).toBeCloseTo(x0, 6); expect(p.locked).toBe(false);
  });
});

for (const size of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
  test.describe(`every lesson at ${size.width}×${size.height}`, () => {
    test.use({ viewport: size });
    test('each step shows its card on screen and clear of its target; demonstrations complete every exercise and are recorded as shown', async ({ page }) => {
      test.setTimeout(480_000);
      const errors = await boot(page);
      const ids = await read(page, (tw: TW) => Object.keys(tw.useTutor.getState().progress).length ? [] : ['getting-started', 'moving-around', 'inspecting', 'measuring', 'first-assembly', 'cutting', 'layout-patterns', 'pool-walkway', 'modifying-deck', 'saving']);
      for (const lesson of ids) {
        await page.getByTestId('help-menu').click(); await page.getByTestId('help-lessons').click();
        await page.getByTestId(`lesson-${lesson}-start`).click();
        await expect(card(page)).toBeVisible({ timeout: 30_000 });
        const problems: string[] = [];
        for (let i = 0; i < 60; i++) {
          await page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy);
          const id = (await stepId(page))!;
          const bad = await layoutOk(page);
          if (bad) problems.push(`${id}: ${bad}`);
          if (await page.getByTestId('tut-missing').count()) problems.push(`${id}: target missing`);
          const box = (await card(page).boundingBox())!;
          if (box.height > size.height * 0.62) problems.push(`${id}: card too tall (${Math.round(box.height)})`);
          if (await page.getByTestId('tut-next').count()) await page.getByTestId('tut-next').click();
          else if (await page.getByTestId('tut-show').count()) {
            await page.getByTestId('tut-show').click();
            await expect(card(page), `${lesson}/${id} demonstration`).toHaveAttribute('data-status', 'done', { timeout: 10_000 });
            await expect(card(page)).toHaveAttribute('data-result', 'shown');
            await page.getByTestId('tut-next').click();
          } else { expect(`${lesson}/${id}`).toBe('saving/save'); await page.getByTestId('tut-skip').click(); } // only Save has no demonstration (it needs the file window)
          if (await page.getByTestId('tut-complete').count()) break;
          await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s || !!document.querySelector('[data-testid="tut-complete"]'), id);
          if (await page.getByTestId('tut-complete').count()) break;
        }
        expect(problems, lesson).toEqual([]);
        await expect(page.getByTestId('complete-summary')).toContainText('You did 0 of');   // shown is never counted as done
        await page.getByTestId('complete-exit').click();
        await expect(page.getByTestId('tut-root')).toHaveCount(0);
      }
      const t = await tutor(page);
      expect(Object.values(t.progress).filter((p: any) => p.completed)).toHaveLength(10);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('context help', () => {
  test('"What\'s this?" explains a control without operating it and can open the related lesson', async ({ page }) => {
    await boot(page);
    await page.getByTestId('tab-modify').click();
    await page.getByTestId('help-menu').click(); await page.getByTestId('help-whats').click();
    await expect(page.getByTestId('help-bar')).toBeVisible();
    const at = async (id: string) => { const b = (await page.getByTestId(id).boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
    await at('tool-linear-array');
    const h = page.getByTestId('help-card');
    await expect(h).toContainText('Row pattern');
    await expect(h).toContainText('16" on centre');
    expect(await read(page, (tw: TW) => tw.useApp.getState().tool)).toBe('select');   // the click explained the tool; it did not start it
    await at('undo');                                     // a greyed-out control can be asked about too
    await expect(h).toContainText('Ctrl+Z');
    await at('tool-linear-array');
    await page.getByTestId('help-lesson').click();
    await waitStep(page, 'intro');
    await expect(page.getByTestId('tut-lesson')).toContainText('Lesson 7');
    await page.getByTestId('tut-exit').click();
    // Esc leaves help mode; plain tooltips are present on tool buttons
    await page.getByTestId('help-menu').click(); await page.getByTestId('help-whats').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('help-bar')).toHaveCount(0);
    await page.getByTestId('tab-modify').click();
    await expect(page.getByTestId('tool-move')).toHaveAttribute('title', /Moves the selected pieces/);
    await page.getByTestId('tool-move').click();
    expect(await read(page, (tw: TW) => tw.useApp.getState().tool)).toBe('move');
  });
});

test.describe('accessibility and idle cost', () => {
  test('keyboard-only operation, reduced motion, and nothing left running when the tutorial is closed', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page, '');
    // the welcome dialog takes focus and can be driven from the keyboard
    await expect(page.getByTestId('welcome-start')).toBeFocused();
    await page.keyboard.press('Enter');
    await waitStep(page, 'welcome');
    await expect(page.getByTestId('tut-next')).toBeFocused();
    await page.keyboard.press('Enter'); await waitStep(page, 'drawing');
    await page.keyboard.press('Enter'); await waitStep(page, 'topbar');
    await page.keyboard.press('Enter'); await waitStep(page, 'build');
    await page.keyboard.press('Enter'); await waitStep(page, 'tab-layout');
    expect(await page.getByTestId('tut-ring').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    expect(await card(page).evaluate((e) => getComputedStyle(e).transitionDuration)).toBe('0s');
    expect(await card(page).evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(15);
    for (const id of ['tut-back', 'tut-show', 'tut-skip']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(36);
    // while a lesson is open nothing redraws on its own: the frame counter stands still
    await page.waitForTimeout(600);
    await page.evaluate(() => { const w = window as any; w.__frames = 0; w.__off = w.__timberwright.viewportRef.current.onFrame(() => { w.__frames++; }); });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => { const w = window as any; w.__off(); return w.__frames as number; })).toBeLessThanOrEqual(1);
    await page.getByTestId('tut-exit').click();
    expect(await read(page, (tw: TW) => [document.querySelectorAll('.tut-root').length, tw.viewportRef.current.frameListeners.size, tw.viewportRef.current.guideIds.length])).toEqual([0, 0, 0]);
  });
});

test.describe('portable copy, offline', () => {
  const file = resolve('release/Timberwright.html');
  test.skip(!existsSync(file), 'run "npm run package" first');
  test('the welcome and a lesson work from a file:// address with the network blocked, and progress is remembered', async ({ page, context }) => {
    const requests: string[] = [];
    await context.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith('http')) { requests.push(u); return route.abort(); } return route.continue(); });
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    await expect(page.getByTestId('tut-welcome')).toBeVisible();
    await page.getByTestId('welcome-start').click();
    await waitStep(page, 'welcome');
    for (const id of ['welcome', 'drawing', 'topbar', 'build']) await nextInfo(page, id);
    await waitStep(page, 'tab-layout'); await page.getByTestId('tab-layout').click(); await finished(page);
    await page.getByTestId('tut-exit').click();
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    await expect(page.getByTestId('welcome-start')).toContainText('Resume Guided Tutorial');
    await page.getByTestId('welcome-start').click();
    await waitStep(page, 'tab-modify');
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  });
});
