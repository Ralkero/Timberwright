import { expect, test, type Locator, type Page } from '@playwright/test';
import { boot, clickPiece, comps, read, selection, tab, tool, type, type TW } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Contextual assistance: whenever something cannot go ahead, the user is told why and offered a way on. Everything
 * is done through the visible controls; no completion flag and no selection is ever set behind the interface's back,
 * except where a test says it is standing in for an accident.
 */
const T = (page: Page, id: string) => page.getByTestId(id);
/** Press a control that explains itself instead of working. (It is `aria-disabled`, which Playwright waits on.) */
const press = (l: Locator) => l.click({ force: true });
const state = (page: Page) => read(page, (tw: TW) => { const s = tw.useApp.getState(); return { past: s.history.past.length, tool: s.tool, sel: s.selection as string[], ribbon: s.ribbon, right: s.rightOpen, sig: JSON.stringify(s.project) }; });
const cardStep = (page: Page) => T(page, 'tut-card').getAttribute('data-step');
const idle = (page: Page) => page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy);
/** Click where there is nothing, as happens by accident. */
async function clickEmpty(page: Page) {
  const pt = await page.evaluate(() => { const v = (window as any).__timberwright.viewportRef.current, r = v.canvas.getBoundingClientRect(); for (let y = r.top + 60; y < r.bottom - 40; y += 25) for (let x = r.left + 70; x < r.right - 40; x += 25) if (document.elementFromPoint(x, y) === v.canvas && !v.pickAt(x, y)) return { x, y }; return null; });
  await page.mouse.click(pt!.x, pt!.y);
}
async function lesson(page: Page, id: string, upTo: string) {
  const errors = await boot(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await T(page, 'help-menu').click(); await T(page, 'help-lessons').click(); await T(page, `lesson-${id}-start`).click();
  await expect(T(page, 'tut-card')).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 40; i++) {
    await idle(page); await page.waitForTimeout(60);
    if (await cardStep(page) === upTo) return errors;
    if (await T(page, 'tut-show').count()) { await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor({ timeout: 20_000 }); }
    await T(page, 'tut-next').click();
  }
  throw new Error(`step ${upTo} not reached`);
}
async function threeBoards(page: Page) {
  const errors = await boot(page);
  await tool(page, 'build', 'add-lumber');
  for (const y of ['0', '20', '50']) { await type(page, 'add-pos-y', y); await T(page, 'add-place').click(); }
  await T(page, 'tool-done').click();
  await page.keyboard.press('f');
  await page.waitForTimeout(400);
  await clickEmpty(page);
  expect(await selection(page)).toEqual([]);
  return { errors, ids: (await comps(page)).map((c) => c.id as string) };
}

test.describe('Lesson 8, step 14 “A row of boards” — the reported case', () => {
  test('an accidental deselection is explained, put right, and the exercise is then finished by hand', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await lesson(page, 'pool-walkway', 'board');
    await tool(page, 'build', 'add-decking');
    for (const [k, v] of [['add-length', "10'"], ['add-heading', '90'], ['add-pos-x', "8'"], ['add-pos-y', "-5'"], ['add-pos-z', '7 1/4']] as const) await type(page, k, v);
    await T(page, 'add-place').click();
    await expect(T(page, 'tut-card')).toHaveAttribute('data-step', 'row', { timeout: 15_000 }); await idle(page);

    // it opens with the board selected, and says nothing extra
    const board = (await comps(page)).find((c) => c.kind === 'decking')!, rims = (await comps(page)).filter((c) => c.kind === 'rim');
    expect(await selection(page)).toEqual([board.id]);
    await expect(T(page, 'tut-assist')).toHaveCount(0);

    // the accident
    await clickEmpty(page);
    const help = T(page, 'tut-assist');
    await expect(help).toContainText('Select the decking board first.');
    await expect(help).toContainText('The row pattern needs a board to copy. Click the highlighted decking board, then choose Modify and Row pattern.');
    for (const n of ['Highlight Board', 'Select Board', 'Show Me']) await expect(help.getByRole('button', { name: n })).toBeVisible();
    await expect(T(page, 'tut-action')).toBeVisible(); // the instructions stay

    // the form can be opened and filled in meanwhile; what is typed is kept
    await tool(page, 'modify', 'linear-array');
    await expect(T(page, 'toolcard')).toContainText('Select a board to repeat.');
    await type(page, 'array-count', '9'); await type(page, 'array-step-x', '5 5/8'); await type(page, 'array-step-y', '0');
    const before = await state(page);
    await press(T(page, 'array-apply'));
    expect((await state(page)).past).toBe(before.past);

    // pointing the board out changes neither the project nor the selection
    await help.getByRole('button', { name: 'Highlight Board' }).click();
    await expect.poll(() => read(page, (tw: TW) => tw.labelLayerRef.current.describe().filter((l: any) => l.shown && l.role === 'requested').map((l: any) => l.label))).toContain(board.name);
    const after = await state(page); expect(after.sig).toBe(before.sig); expect(after.sel).toEqual([]);

    // the wrong piece, then several pieces
    await page.evaluate((id) => (window as any).__timberwright.useApp.getState().select([id]), rims[0].id);
    await expect(help).toContainText('You have selected a rim joist');
    await expect(help).toContainText('This step needs the decking board you placed in the previous exercise.');
    await page.evaluate((ids) => (window as any).__timberwright.useApp.getState().select(ids), [board.id, rims[0].id]);
    await expect(help).toContainText('2 pieces are selected.');
    await expect(help).toContainText('The row pattern would repeat all of them');
    expect(await selection(page)).toHaveLength(2); // explained, never overruled

    // Select Board goes through the ordinary selection; the note goes away by itself and the figures are still there
    await help.getByRole('button', { name: /^Select/ }).click();
    expect(await selection(page)).toEqual([board.id]);
    await expect(help).toHaveCount(0);
    await expect(T(page, 'array-count')).toHaveValue('9'); await expect(T(page, 'array-step-x')).toHaveValue('5-5/8"');
    await expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'active'); // help is not completion

    // finished through the ordinary button and the lesson's own check
    await T(page, 'array-apply').click();
    await expect(T(page, 'tut-card')).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
    expect((await comps(page)).filter((c) => c.kind === 'decking')).toHaveLength(9);
    await expect(T(page, 'tut-card')).toHaveAttribute('data-step', 'select-boards', { timeout: 15_000 });
    expect(errors).toEqual([]);
  });
});

test.describe('recovery in any lesson', () => {
  const act = (page: Page, fn: string) => page.evaluate(`(() => { const s = window.__timberwright.useApp.getState(), id = s.selection[0] ?? Object.values(s.project.components).find((c) => c.name === 'Joist')?.id; ${fn} })()`);
  test('hidden, isolated, locked, deleted, undone too far, panel closed, tab turned: each is named and mended', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await lesson(page, 'layout-patterns', 'row');
    const help = T(page, 'tut-assist'), joist = (await selection(page))[0]!;
    await expect(help).toHaveCount(0);
    const mend = async (words: RegExp, button: RegExp) => { await expect(help).toContainText(words); await help.getByRole('button', { name: button }).first().click(); };

    await act(page, `s.dispatch({ type: 'setLayerState', layerId: s.project.components[id].layer, state: 'hidden' }, 'Hide'); s.select([])`);
    await mend(/on the hidden .+ layer/, /^Show the .+ layer/);
    await expect(help).toContainText(/Nothing is selected|needs a|Select/); await help.getByRole('button', { name: /^Select/ }).click(); await expect(help).toHaveCount(0);

    await act(page, `s.dispatch({ type: 'delete', ids: [id] }, 'Delete')`);
    await mend(/is no longer in the project/, /^Undo/);
    await expect.poll(async () => (await comps(page)).some((c) => c.id === joist)).toBe(true);
    if (await help.count()) await help.getByRole('button', { name: /^Select/ }).click();
    await expect(help).toHaveCount(0);

    for (let i = 0; i < 3; i++) await act(page, `s.undo()`); // (the layer hidden, shown again, and one more)
    await expect(help).toContainText(/past the start of this step/); await expect(help.getByRole('button', { name: 'Reset Step' })).toBeVisible();
    await help.getByRole('button', { name: 'Reset Step' }).click(); await idle(page);
    await expect(help).toHaveCount(0); expect(await selection(page)).toEqual([joist]);

    await tab(page, 'view');
    await mend(/on the Modify tab/, /Modify tab/); await expect(help).toHaveCount(0);
    expect(await cardStep(page)).toBe('row'); await expect(T(page, 'tut-card')).toHaveAttribute('data-status', 'active');
    expect(errors).toEqual([]);
  });
  test('a locked board and a closed Details panel', async ({ page }) => {
    test.setTimeout(90_000);
    await lesson(page, 'first-assembly', 'relength');
    const help = T(page, 'tut-assist');
    await page.evaluate(() => { const s = (window as any).__timberwright.useApp.getState(); s.dispatch({ type: 'setLocked', ids: s.selection, locked: true }, 'Lock'); });
    await expect(help).toContainText(/is locked/);
    expect((await comps(page)).some((c) => c.locked)).toBe(true); // never unlocked by itself
    await help.getByRole('button', { name: /Unlock/ }).click(); await expect(help).toHaveCount(0);
    await T(page, 'right-collapse').click();
    await expect(help).toContainText('The Details panel is closed.');
    await help.getByRole('button', { name: 'Open Details' }).click(); await expect(help).toHaveCount(0);
    await type(page, 'prop-length', "10'");
    await expect(T(page, 'tut-card')).toHaveAttribute('data-result', 'done', { timeout: 10_000 });
  });
  // Doing it right must never be interrupted. The demonstrations perform each exercise in the learner's own order.
  for (const part of [['getting-started', 'moving-around', 'inspecting', 'saving'], ['measuring', 'first-assembly', 'cutting'], ['layout-patterns', 'modifying-deck', 'pool-walkway']]) {
    test(`nothing is said while an exercise is being done correctly: ${part.join(', ')}`, async ({ page }) => {
      test.setTimeout(150_000);
      await boot(page); await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => { const w = (window as any).__timberwright, W = window as any; W.said = []; let t = 0; w.useApp.subscribe(() => { clearTimeout(t); t = setTimeout(() => { const s = w.useTutor.getState(); if (s.status !== 'active') return; const g = w.recoveryNow(); if (g) W.said.push(`${s.lessonId}/${s.step} ${g.id}: ${g.title}`); }, 0) as unknown as number; }); });
      let shown = 0;
      for (const id of part) {
        await page.evaluate(() => (window as any).__timberwright.useTutor.setState({ screen: 'browser' }));
        await T(page, `lesson-${id}-start`).click(); await expect(T(page, 'tut-card')).toBeVisible({ timeout: 30_000 });
        for (let k = 0; k < 45 && !(await T(page, 'tut-complete').count()); k++) {
          await idle(page); await page.waitForTimeout(50);
          await expect(T(page, 'tut-assist'), `${id} on opening ${await cardStep(page)}`).toHaveCount(0);
          if (await T(page, 'tut-show').count()) { await page.evaluate(() => { (window as any).said = []; }); await T(page, 'tut-show').click(); await T(page, 'tut-demo-panel').waitFor({ timeout: 20_000 }); shown++; expect(await page.evaluate(() => [...new Set((window as any).said)])).toEqual([]); }
          await T(page, (await T(page, 'tut-next').count()) ? 'tut-next' : 'tut-skip').click(); await page.waitForTimeout(50); // (saving a file has no demonstration)
        }
      }
      expect(shown).toBeGreaterThan(30);
    });
  }
});

test.describe('ordinary work', () => {
  test('a tool without a board says what to select, keeps what is typed, and gives the last board back', async ({ page }) => {
    const { errors, ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!); await tool(page, 'modify', 'linear-array');
    await expect(T(page, 'assist')).toHaveCount(0);
    await type(page, 'array-count', '7');
    await clickEmpty(page);
    await expect(T(page, 'assist')).toContainText('Select a board to repeat.');
    await T(page, 'assist-select').click();
    expect(await selection(page)).toEqual([ids[0]]);
    await expect(T(page, 'array-count')).toHaveValue('7'); await expect(T(page, 'assist')).toHaveCount(0);
    await T(page, 'array-apply').click();
    expect(await comps(page)).toHaveLength(3 + 6);
    expect(errors).toEqual([]);
  });
  test('too few and too many', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!); await clickPiece(page, ids[1]!, { shift: true });
    await tool(page, 'modify', 'align');
    await press(T(page, 'space-distribute'));
    await expect(T(page, 'toolcard')).toContainText('Select at least three pieces.');
    await expect(T(page, 'toolcard')).toContainText('You have 2 pieces selected.');
    await clickPiece(page, ids[2]!, { shift: true });
    await T(page, 'align-axis').selectOption('1'); await T(page, 'space-distribute').click();
    const y = (await comps(page)).map((c) => c.placement.position[1]).sort((a, b) => a - b); expect(y[1] - y[0]).toBeCloseTo(y[2] - y[1], 6);
    await tool(page, 'modify', 'between');
    await expect(T(page, 'assist')).toContainText('You have 3 pieces selected.');
    await T(page, 'assist-select').click(); expect(await selection(page)).toHaveLength(1);
  });
  test('greyed-out ribbon buttons and shortcuts explain themselves, by mouse and by keyboard, without changing anything', async ({ page }) => {
    await threeBoards(page); await tab(page, 'modify');
    const before = await state(page);
    await expect(T(page, 'act-delete')).toBeDisabled();
    await T(page, 'act-delete').hover({ force: true });
    await expect(T(page, 'why-tip')).toBeVisible(); // a reason on pointing…
    await T(page, 'tool-radial-array').focus(); await page.keyboard.press('Tab'); await expect(T(page, 'act-group')).toBeFocused(); await expect(T(page, 'why-tip')).toContainText('Select the pieces to group.'); // …and on reaching it with Tab
    await page.keyboard.press('Enter');
    await expect(T(page, 'assist')).toContainText('Select the pieces to group.');
    await page.keyboard.press('Delete');
    await expect(T(page, 'assist')).toContainText(/delete/i);
    expect((await state(page)).sig).toBe(before.sig);
    await page.keyboard.press('Control+a'); await expect(T(page, 'assist')).toHaveCount(0); // no longer true, no longer said
    await press(T(page, 'act-ungroup')); await expect(T(page, 'assist')).toContainText('does not belong to a group');
    await tab(page, 'view'); await expect(T(page, 'view-focus')).toBeEnabled();
  });
  test('trying the same thing again and again offers a hand; looking around does not', async ({ page }) => {
    await threeBoards(page); await tab(page, 'modify');
    await press(T(page, 'act-lock')); await expect(T(page, 'assist')).toHaveAttribute('data-assist', 'act-lock:none');
    await press(T(page, 'act-hide')); await expect(T(page, 'assist')).not.toHaveAttribute('data-stuck', /./);
    await press(T(page, 'act-hide')); await expect(T(page, 'assist')).toContainText('Need a hand?');
    await T(page, 'assist-close').click(); await expect(T(page, 'assist')).toHaveCount(0);
  });
  test('locked pieces: why, how to unlock, and nothing happens without a click', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!); await tab(page, 'modify'); await T(page, 'act-lock').click();
    await expect(T(page, 'piece-note')).toContainText('is locked.');
    await expect(T(page, 'prop-length')).toHaveAttribute('aria-disabled', 'true');
    await T(page, 'tool-move').click(); await expect(T(page, 'assist')).toContainText('A locked piece cannot be changed by accident');
    await press(T(page, 'move-apply')); await page.keyboard.press('Delete');
    expect((await comps(page)).find((c) => c.id === ids[0])).toMatchObject({ locked: true, placement: { position: [0, 0, 0] } });
    await T(page, 'assist-unlock').first().click();
    expect((await comps(page)).find((c) => c.id === ids[0])!.locked).toBeFalsy();
    await page.keyboard.press('Control+z'); expect((await comps(page)).find((c) => c.id === ids[0])!.locked).toBe(true); // ordinary, undoable
  });
  test('a piece on a hidden layer, and one off screen', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!);
    await page.evaluate(() => { const s = (window as any).__timberwright.useApp.getState(); s.dispatch({ type: 'setLayerState', layerId: s.project.components[s.selection[0]].layer, state: 'hidden' }, 'Hide layer'); });
    await expect(T(page, 'piece-note')).toContainText(/on the hidden .+ layer/);
    await T(page, 'piece-note-showLayer').click(); await expect(T(page, 'piece-note')).toHaveCount(0);
    await page.evaluate(() => { const v = (window as any).__timberwright.viewportRef.current; for (let i = 0; i < 12; i++) v.zoom(1.5); });
    const id = await page.evaluate(() => { const w = (window as any).__timberwright, v = w.viewportRef.current, r = v.canvas.getBoundingClientRect(); return Object.keys(w.useApp.getState().project.components).find((c) => { const b = v.screenRectOf([c]); return !b || b.right < r.left || b.left > r.right || b.bottom < r.top || b.top > r.bottom; }); });
    test.skip(!id, 'nothing went off screen at this size');
    await page.evaluate((c) => (window as any).__timberwright.useApp.getState().select([c]), id);
    await expect(T(page, 'piece-note')).toContainText('outside the current view');
    await T(page, 'piece-note-focus').click(); await expect(T(page, 'piece-note')).toHaveCount(0);
  });
  test('closed Details: the open tool says where its settings are', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!); await tool(page, 'modify', 'move');
    await T(page, 'right-collapse').click();
    await expect(T(page, 'assist-closed')).toContainText('The Details panel is closed.');
    await T(page, 'assist-closed-openDetails').click();
    await expect(T(page, 'move-apply')).toBeVisible(); await expect(T(page, 'assist-closed')).toHaveCount(0);
  });
  test('sizes that cannot be used: a specific message, the text stays, nothing is changed', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await clickPiece(page, ids[0]!); await tool(page, 'modify', 'linear-array');
    const before = (await state(page)).sig;
    await type(page, 'array-count', '12.5');
    await expect(T(page, 'toolcard')).toContainText('needs a whole number. Enter 12 instead of 12.5.');
    await press(T(page, 'array-apply'));
    await expect(T(page, 'array-count')).toHaveValue('12.5'); expect((await state(page)).sig).toBe(before);
    await type(page, 'array-count', '3');
    for (const a of ['x', 'y', 'z']) await type(page, `array-step-${a}`, '0');
    await press(T(page, 'array-apply')); await expect(T(page, 'toolcard')).toContainText('Enter a spacing greater than zero.');
    await T(page, 'tool-done').click();
    await type(page, 'prop-length', '-4'); await expect(page.getByRole('alert').first()).toContainText(/greater than zero/i);
    await expect(T(page, 'prop-length')).toHaveValue('-4');
    await type(page, 'prop-length', '8 fo ot'); await expect(page.getByRole('alert').first()).toContainText(/Try 12' 6-3\/8" or 150.375/);
    expect((await state(page)).sig).toBe(before);
    // typed but not yet entered: marked, not lost, and taken when the box is left
    await T(page, 'prop-length').fill("9'"); await expect(T(page, 'prop-length')).toHaveClass(/dirty/);
    await T(page, 'prop-name').click(); expect((await comps(page)).find((c) => c.id === ids[0])!.stock.length).toBe(108);
  });
  test('a layout tool without its line offers to draw one and brings the user back', async ({ page }) => {
    await threeBoards(page); await tool(page, 'layout', 'ref-offset');
    await expect(T(page, 'toolcard')).toContainText('Create a circle first.');
    await T(page, 'toolcard').getByRole('button', { name: 'Create a circle' }).click();
    expect((await state(page)).tool).toBe('ref-circle');
    await T(page, 'ref-add').click();
    await T(page, 'assist-return').getByRole('button').first().click();
    expect((await state(page)).tool).toBe('ref-offset');
    await expect(T(page, 'toolcard')).not.toContainText('Create a circle first.');
  });
  test('Undo and Redo with nothing to do say so; deleting then undoing clears the explanation', async ({ page }) => {
    await boot(page);
    await press(T(page, 'undo')); await expect(T(page, 'assist')).toContainText('There is nothing to undo.');
    await press(T(page, 'redo')); await expect(T(page, 'assist')).toContainText('There is nothing to redo.');
    await tool(page, 'build', 'add-lumber'); await expect(T(page, 'assist')).toHaveCount(0); // gone with the next real action
    await T(page, 'add-place').click(); await T(page, 'tool-done').click();
    await page.keyboard.press('Delete'); expect(await comps(page)).toHaveLength(0);
    await tool(page, 'modify', 'move'); await expect(T(page, 'assist')).toContainText('There are no pieces yet.');
    await T(page, 'undo').click(); await expect(T(page, 'assist')).not.toContainText('There are no pieces yet.');
  });
  test('Guided, Standard and Minimal: less help, never less truth; the choice is remembered', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await tab(page, 'settings'); await expect(T(page, 'set-assist')).toHaveValue('guided');
    await T(page, 'set-assist').selectOption('minimal');
    await tool(page, 'modify', 'move');
    await expect(T(page, 'assist')).toContainText('Select a piece to move.'); await expect(T(page, 'assist').getByRole('button')).toHaveCount(0);
    await clickPiece(page, ids[0]!); await T(page, 'act-lock').click(); await expect(T(page, 'assist')).toContainText('is locked.');
    await page.reload(); await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady);
    await tab(page, 'settings'); await expect(T(page, 'set-assist')).toHaveValue('minimal');
    await T(page, 'set-assist').selectOption('standard'); await expect(T(page, 'set-assist')).toHaveValue('standard');
  });
  test('labels and assistance agree, and both are cleaned up when the tool is left', async ({ page }) => {
    const { ids } = await threeBoards(page);
    await tool(page, 'layout', 'ref-circle'); await T(page, 'ref-add').click(); await tool(page, 'layout', 'ref-offset');
    await T(page, 'ref-source').selectOption({ index: 1 }).catch(() => {});
    const shown = () => read(page, (tw: TW) => tw.labelLayerRef.current.describe().filter((l: any) => l.shown).length);
    await expect.poll(shown).toBeGreaterThan(0);
    await T(page, 'tool-done').click(); await expect.poll(shown).toBeLessThanOrEqual(1); await expect(T(page, 'assist')).toHaveCount(0);
    await clickPiece(page, ids[0]!); await clickEmpty(page);
    expect(await read(page, (tw: TW) => tw.useAssist.getState().active)).toBeNull();
  });
  test('at rest nothing runs: no redraws, no state changes', async ({ page }) => {
    await threeBoards(page); await tool(page, 'modify', 'move'); await expect(T(page, 'assist')).toBeVisible(); await page.waitForTimeout(500);
    const n = await page.evaluate(async () => { const w = (window as any).__timberwright; let k = 0, f = 0; const a = w.useAssist.subscribe(() => k++), b = w.useApp.subscribe(() => k++), c = w.viewportRef.current.onFrame(() => f++), m = new MutationObserver((l) => { k += l.length; }); m.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); await new Promise((r) => setTimeout(r, 1500)); a(); b(); c?.(); m.disconnect(); return { k, f }; });
    expect(n).toEqual({ k: 0, f: 0 });
  });
});
