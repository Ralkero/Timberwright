import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { boot, clickPiece, clickPoint, comps, count, loadSample, read, selection, tab, tool, type } from './helpers';

test.describe('Demonstration A — basic carpentry, built by hand', () => {
  test('place, cut, miter, move, rotate, duplicate, measure, undo', async ({ page }) => {
    const errors = await boot(page);
    // 1. an 8 ft 2x6 laid flat
    await tool(page, 'build', 'add-lumber');
    await page.getByTestId('add-size').selectOption('2x6');
    await type(page, 'add-length', "8'");
    await page.getByTestId('add-place').click();
    let all = await comps(page);
    expect(all).toHaveLength(1);
    expect(all[0].stock).toMatchObject({ length: 96, width: 5.5, thickness: 1.5 });
    const board = all[0].id as string;
    expect(await selection(page)).toEqual([board]);

    // 2. trim to 7' 6-1/2"
    await tool(page, 'cut', 'cut-cross');
    await type(page, 'cut-at', `7' 6-1/2"`);
    await page.getByTestId('cut-apply').click();
    await expect(page.getByTestId('prop-finished')).toHaveText(`7' 6-1/2"`);

    // 3. 45 degree miter on the start end, long point 12" from the start
    await page.getByTestId('cut-end').selectOption('start');
    await type(page, 'cut-at', '12');
    await type(page, 'cut-miter', '45');
    await expect(page.getByTestId('cut-readout')).toContainText('45° / 45°');
    await page.getByTestId('cut-apply').click();
    // independent arithmetic: long side 90.5 − 12 = 78.5", short side 5.5" shorter = 73"; volume = 1.5 × 5.5 × (78.5 + 73) / 2
    const solid = await read(page, (tw) => { const c = Object.values(tw.useApp.getState().project.components)[0] as any; const s = tw.evaluate(c.stock, c.ops); return { volume: s.volume, len: s.max[0] - s.min[0] }; });
    expect(solid.volume).toBeCloseTo(1.5 * 5.5 * (78.5 + 73) / 2, 3);
    expect(solid.len).toBeCloseTo(78.5, 6);
    await expect(page.getByTestId('op-1')).toContainText('Miter 45°');

    // 4. switch the miter off and on again from the cut history
    await page.getByTestId('op-1-enabled').click();
    await expect(page.getByTestId('prop-finished')).toHaveText(`7' 6-1/2"`);
    await page.getByTestId('op-1-enabled').click();
    await expect(page.getByTestId('prop-finished')).toHaveText(`6' 6-1/2"`);
    await page.getByTestId('tool-done').click();

    // 5. move 6" to the right by typing the distance
    await tool(page, 'modify', 'move');
    await type(page, 'move-x', '6');
    await page.getByTestId('move-apply').click();
    all = await comps(page);
    expect(all[0].placement.position[0]).toBeCloseTo(6, 9);

    // 6. duplicate 16" back, then rotate the copy a quarter turn
    await tool(page, 'modify', 'duplicate');
    await page.getByTestId('dup-apply').click();
    expect(await count(page)).toBe(2);
    const copy = (await selection(page))[0]!;
    expect(copy).not.toBe(board);
    await tool(page, 'modify', 'rotate');
    await type(page, 'rot-angle', '90');
    await page.getByTestId('rot-apply').click();
    all = await comps(page);
    const c2 = all.find((c) => c.id === copy);
    expect(c2.ops).toHaveLength(2);
    expect(Math.abs(c2.placement.rotation[2])).toBeCloseTo(Math.SQRT1_2, 6);

    // 7. select the first board with a real click in the 3D view
    await page.getByTestId('tool-done').click();
    await page.keyboard.press('Escape');
    await clickPiece(page, board);
    expect(await selection(page)).toEqual([board]);
    await expect(page.getByTestId('status-selection')).toContainText('2×6');

    // 8. undo everything back to the empty project, then redo one step
    for (let i = 0; i < 8; i++) await page.getByTestId('undo').click(); // place, trim, miter, off, on, move, copy, rotate
    expect(await count(page)).toBe(0);
    await expect(page.getByTestId('undo')).toBeDisabled();
    await page.getByTestId('redo').click();
    expect(await count(page)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('measure between two corners with real clicks and snapping; pin the result', async ({ page }) => {
    await boot(page);
    await tool(page, 'build', 'add-joist');
    await type(page, 'add-length', '10 ft');
    await page.getByTestId('add-place').click();
    const c = (await comps(page))[0];
    expect(c.stock).toMatchObject({ length: 120, width: 7.25, thickness: 1.5 });
    await tab(page, 'view'); await page.getByTestId('view-isometric').click();
    await tool(page, 'measure', 'measure');
    // a joist stands on edge: bottom corners at z = 0, top at z = 7.25
    const corners = await read(page, (tw) => { const k = Object.values(tw.useApp.getState().project.components)[0] as any; return [tw.toWorld(k.placement, [0, 0, 0]), tw.toWorld(k.placement, [120, 0, 0])]; });
    await clickPoint(page, corners[0]);
    await expect(page.getByTestId('snap-label')).toContainText(/corner/i);
    await clickPoint(page, corners[1]);
    await expect(page.getByTestId('measure-distance')).toHaveText(`10' 0"`);
    await page.getByTestId('measure-pin').click();
    expect(await read(page, (tw) => tw.useApp.getState().project.pinned.length)).toBe(1);
  });

  test('invalid entries are refused with a plain message and change nothing', async ({ page }) => {
    await boot(page);
    await tool(page, 'build', 'add-lumber');
    await type(page, 'add-length', 'abc');
    await expect(page.getByRole('alert')).toBeVisible();
    await type(page, 'add-length', '0');
    await expect(page.getByRole('alert')).toContainText(/greater than zero/i);
    await type(page, 'add-length', '6 ft');
    await page.getByTestId('add-place').click();
    // a cut beyond the end of the board removes nothing and is reported
    await tool(page, 'cut', 'cut-cross');
    await type(page, 'cut-at', '9 ft');
    await page.getByTestId('cut-apply').click();
    await expect(page.getByTestId('toast').first()).toBeVisible();
    const c = (await comps(page))[0];
    const len = await read(page, (tw) => { const k = Object.values(tw.useApp.getState().project.components)[0] as any; const s = tw.evaluate(k.stock, k.ops); return s.max[0] - s.min[0]; });
    expect(len).toBeCloseTo(72, 6);
    expect(c.stock.length).toBe(72);
  });
});

test.describe('Demonstration B — circular walkway from an empty project', () => {
  test('layout circle, offset, radial lines, fitted joist, radial pattern, decking trimmed to the curve, then resize the pool', async ({ page }) => {
    const errors = await boot(page);
    // pool circle, 15 ft across
    await tool(page, 'layout', 'ref-circle');
    await type(page, 'ref-diameter', "15'");
    await page.getByTestId('ref-add').click();
    // walkway edge 3 ft outside it
    await tool(page, 'layout', 'ref-offset');
    const ids = await read(page, (tw) => Object.keys(tw.useApp.getState().project.references));
    await page.getByTestId('ref-source').selectOption(ids[0]!);
    await type(page, 'ref-distance', '36');
    await page.getByTestId('ref-add').click();
    const refs1 = await read(page, (tw) => Object.keys(tw.useApp.getState().project.references));
    const [circle, edge] = refs1 as [string, string];
    // 12 radial lines between the circle and the walkway edge
    await tool(page, 'layout', 'ref-radial');
    await page.getByTestId('ref-source').selectOption(circle);
    await page.getByTestId('ref-outer').selectOption(edge);
    await type(page, 'ref-count', '12');
    await page.getByTestId('ref-add').click();
    const radial = (await read(page, (tw) => Object.keys(tw.useApp.getState().project.references)))[2]!;
    await tab(page, 'view'); await page.getByTestId('view-overhead').click();

    // one joist, fitted between the two ends of the first radial line by clicking its layout points
    await tool(page, 'build', 'add-joist');
    await type(page, 'add-length', '48');
    await page.getByTestId('add-place').click();
    const joist = (await selection(page))[0]!;
    await tool(page, 'modify', 'between');
    await page.getByTestId('between-a').click();
    await clickPoint(page, [90, 0, 0]);
    await page.getByTestId('between-b').click();
    await clickPoint(page, [126, 0, 0]);
    await page.getByTestId('between-apply').click();
    let j = (await comps(page)).find((c) => c.id === joist);
    expect(j.between, 'joist should be tied to the layout points').toBeTruthy();
    expect([circle, edge, radial]).toContain(j.between.a.refId); // the pool circle and the radial line share this point; either keeps the joist tied to the layout
    expect([circle, edge, radial]).toContain(j.between.b.refId);
    expect(j.stock.length).toBeCloseTo(36, 6);

    // repeat it around the pool
    await tool(page, 'modify', 'radial-array');
    await type(page, 'array-count', '12');
    await page.getByTestId('array-center-ref').selectOption(circle);
    await page.getByTestId('array-apply').click();
    expect(await count(page)).toBe(12);
    const angles = (await comps(page)).map((c) => Math.round((Math.atan2(c.placement.position[1], c.placement.position[0]) * 180) / Math.PI));
    expect(new Set(angles).size).toBe(12);

    // a row of decking boards across the far side, trimmed to the pool circle and the walkway edge
    await page.getByTestId('tool-done').click();
    await page.keyboard.press('Escape');
    await tool(page, 'build', 'add-decking');
    await type(page, 'add-length', '96');
    await type(page, 'add-pos-x', '-48'); await type(page, 'add-pos-y', '80'); await type(page, 'add-pos-z', '7.25');
    await page.getByTestId('add-place').click();
    const firstBoard = (await selection(page))[0]!;
    await tool(page, 'modify', 'linear-array');
    await type(page, 'array-count', '9');
    await type(page, 'array-step-x', '0'); await type(page, 'array-step-y', '5.75');
    await page.getByTestId('array-apply').click();
    const boards = (await comps(page)).filter((c) => c.kind === 'decking').map((c) => c.id as string);
    expect(boards).toHaveLength(9);
    await page.evaluate((b) => (window as any).__timberwright.useApp.getState().select(b), boards); // multi-select (same as shift-clicking each)
    await tool(page, 'cut', 'cut-boundary');
    await page.getByTestId('bound-ref').selectOption(circle);
    await page.getByTestId('bound-keep').selectOption('outside');
    await page.getByTestId('bound-apply').click();
    await page.evaluate(() => { const tw = (window as any).__timberwright; tw.useApp.getState().select(Object.values(tw.useApp.getState().project.components).filter((c: any) => c.kind === 'decking').map((c: any) => c.id)); });
    await page.getByTestId('bound-ref').selectOption(edge);
    await page.getByTestId('bound-keep').selectOption('inside');
    await page.getByTestId('bound-apply').click();

    const radii = (r: number) => read(page, (tw) => {
      const out: number[] = [];
      for (const c of Object.values(tw.useApp.getState().project.components) as any[]) {
        if (c.kind !== 'decking') continue;
        const s = tw.evaluate(c.stock, c.ops); if (!s.mesh) continue;
        for (let i = 0; i < s.mesh.positions.length; i += 3) { const w = tw.toWorld(c.placement, [s.mesh.positions[i], s.mesh.positions[i + 1], s.mesh.positions[i + 2]]); out.push(Math.hypot(w[0], w[1])); }
      }
      return [Math.min(...out), Math.max(...out), out.length];
    }).then((x) => ({ min: x[0]!, max: x[1]!, n: x[2]!, r }));
    let rr = await radii(90);
    expect(rr.n).toBeGreaterThan(20);
    expect(rr.min).toBeGreaterThanOrEqual(90 - 0.006);   // nothing over the water (curve tolerance 0.005")
    expect(rr.max).toBeLessThanOrEqual(126 + 1e-4);      // nothing past the walkway edge (display vertices are single precision)
    expect(rr.min).toBeLessThan(90.05);                  // and the boards really do reach the pool

    // make the pool 16 ft: joists, pattern and trims all follow
    await page.getByTestId('left-tab-layout').click();
    await page.locator('[data-testid^="ref-row-"]').first().click();
    await type(page, 'refedit-diameter', "16'");
    if (await page.getByTestId('pending-dialog').isVisible().catch(() => false)) await page.getByTestId('pending-apply').click();
    j = (await comps(page)).find((c) => c.id === joist);
    expect(j.placement.position[0]).toBeCloseTo(96, 3);
    expect(j.stock.length).toBeCloseTo(36, 6);
    rr = await radii(96);
    expect(rr.min).toBeGreaterThanOrEqual(96 - 0.006);
    expect(rr.max).toBeLessThanOrEqual(132 + 1e-4);
    expect((await comps(page)).some((c) => c.id === firstBoard || c.splitFrom === firstBoard || c.kind === 'decking')).toBe(true);
    // one undo puts the pool back
    await page.getByTestId('undo').click();
    expect((await radii(90)).min).toBeLessThan(90.05);
    expect(errors).toEqual([]);
  });
});

test.describe('Demonstration C — working in the Kristen\'s Deck example', () => {
  test('hide decking, resize a joist, move and lock a post, change a driving measurement, undo', async ({ page }) => {
    const errors = await boot(page);
    await loadSample(page, 'deck', 600);
    const total = await count(page);
    await expect(page.getByTestId('prelim-note')).toBeVisible();

    // hide the decking layer (shown → see-through → hidden)
    const shownBefore = await read(page, (tw) => tw.viewportRef.current.stats().visible);
    await page.getByTestId('layer-decking-state').click();
    await page.getByTestId('layer-decking-state').click();
    await expect(page.getByTestId('layer-decking-state')).toHaveAttribute('data-state', 'hidden');
    const shownAfter = await read(page, (tw) => tw.viewportRef.current.stats().visible);
    const decking = (await comps(page)).filter((c) => c.layer === 'decking').length;
    expect(shownBefore - shownAfter).toBe(decking);

    // find a joist by name and make it a 2x10
    await page.getByTestId('left-tab-parts').click();
    await page.getByTestId('parts-filter').fill('Joist A');
    await page.locator('[data-testid=left-panel] .list li .name').first().click();
    const joist = (await selection(page))[0]!;
    await page.getByTestId('prop-nominal').selectOption('2x10');
    if (await page.getByTestId('pending-dialog').isVisible().catch(() => false)) await page.getByTestId('pending-apply').click();
    expect((await comps(page)).find((c) => c.id === joist).stock.width).toBe(9.25);

    // move a main-beam post 6" along the beam, then lock it
    await page.getByTestId('parts-filter').fill('Main beam post 2');
    await page.locator('[data-testid=left-panel] .list li .name').first().click();
    const post = (await selection(page))[0]!;
    const before = (await comps(page)).find((c) => c.id === post).placement.position as number[];
    await tool(page, 'modify', 'move');
    await type(page, 'move-y', '6');
    await page.getByTestId('move-apply').click();
    await page.getByTestId('act-lock').click();
    const moved = (await comps(page)).find((c) => c.id === post);
    expect(moved.placement.position[1]).toBeCloseTo(before[1]! + 6, 9);
    expect(moved.locked).toBe(true);
    await page.getByTestId('tool-done').click();

    // change the measurement that drives the whole beam line: the locked post must be kept and flagged
    await tab(page, 'measure'); await page.getByTestId('open-register').click();
    await expect(page.getByTestId('register-summary')).toContainText('not yet field-verified');
    await type(page, 'reg-value-Main beam line — distance out from house wall', "20'");
    await expect(page.getByTestId('pending-dialog')).toBeVisible();
    await expect(page.getByTestId('pending-dialog')).toContainText('Main beam post 2');
    // cancelling changes nothing at all
    await page.getByTestId('pending-cancel').click();
    expect((await comps(page)).find((c) => c.name === 'Main beam post 1').placement.position[0]).toBeCloseTo(before[0]!, 9);
    await type(page, 'reg-value-Main beam line — distance out from house wall', "20'");
    await page.getByTestId('pending-apply').click();
    const after = await comps(page);
    expect(after.find((c) => c.name === 'Main beam post 1').placement.position[0]).toBeCloseTo(before[0]! + 3, 6); // 243" → 240" from the wall: 3" toward the house (the pool side is −X)
    const kept = after.find((c) => c.id === post);
    expect(kept.placement.position).toEqual(moved.placement.position);
    expect(kept.conflict).toBeTruthy();
    expect(after).toHaveLength(total);

    // one undo restores the beam line and clears the flag
    await page.getByTestId('undo').click();
    const undone = await comps(page);
    expect(undone.find((c) => c.name === 'Main beam post 1').placement.position[0]).toBeCloseTo(before[0]!, 9);
    expect(undone.find((c) => c.id === post).conflict).toBeFalsy();
    expect(errors).toEqual([]);
  });

  test('materials list, checks and performance panel work on the deck', async ({ page }) => {
    await boot(page);
    await loadSample(page, 'deck', 600);
    await page.getByTestId('status-reports').click();
    await expect(page.getByTestId('inv-count')).toContainText(/\d+ pieces/);
    const n = Number((await page.getByTestId('inv-count').textContent())!.replace(/\D/g, ''));
    const newWork = await read(page, (tw) => tw.buildInventory(tw.useApp.getState().project).length);
    expect(n).toBe(newWork);
    expect(n).toBeLessThan(await count(page)); // existing house / deck / pool are not counted as new material
    // clicking a row selects that piece in the model
    await page.locator('[data-testid=inv-table] tbody tr').nth(3).click();
    expect(await selection(page)).toHaveLength(1);
    const download = page.waitForEvent('download');
    await page.getByTestId('inv-csv').click();
    const csv = readFileSync((await (await download).path())!, 'utf8');
    expect(csv).toContain('PRELIMINARY');
    expect(csv.split('\n').length).toBeGreaterThan(n);
    await page.getByTestId('bottom-tab-checks').click();
    await page.getByTestId('checks-run').click();
    await expect(page.getByTestId('checks-count')).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('bottom-tab-diagnostics').click();
    await expect(page.getByTestId('stats')).toContainText('Draw calls');
    const calls = Number(await page.getByTestId('stat-calls').textContent());
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThan(40); // 709 pieces are drawn in a handful of batches, not one call each
  });
});

test.describe('Projects, views and layout', () => {
  test('save to a .timberwright file, start new, reopen: identical project', async ({ page }) => {
    await boot(page);
    await loadSample(page, 'cuts', 4);
    const before = await read(page, (tw) => tw.serializeProject(tw.useApp.getState().project));
    await page.evaluate(() => { delete (window as any).showSaveFilePicker; }); // use the plain download path, as in browsers without the file picker
    const download = page.waitForEvent('download');
    await page.getByTestId('file-save').click();
    const d = await download;
    expect(d.suggestedFilename()).toMatch(/\.timberwright$/);
    const path = (await d.path())!;
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    expect(saved.format).toBe('timberwright');
    await expect(page.getByTestId('status-saved')).toHaveText('Saved');
    await page.getByTestId('file-new').click();
    expect(await count(page)).toBe(0);
    await page.getByTestId('file-input').setInputFiles(path);
    await page.waitForFunction(() => Object.keys((window as any).__timberwright.useApp.getState().project.components).length > 0);
    const after = await read(page, (tw) => tw.serializeProject(tw.useApp.getState().project));
    expect(JSON.parse(after).components).toEqual(JSON.parse(before).components);
    expect(JSON.parse(after).references).toEqual(JSON.parse(before).references);
  });

  test('a damaged file is refused and the open project is untouched', async ({ page }) => {
    await boot(page);
    await loadSample(page, 'cuts', 4);
    const n = await count(page);
    await page.getByTestId('file-input').setInputFiles({ name: 'bad.timberwright', mimeType: 'application/json', buffer: Buffer.from('{"format":"timberwright","version":1,"components":{"x":{"stock":{"length":-5}}}}') });
    await expect(page.getByTestId('toast').first()).toBeVisible();
    expect(await count(page)).toBe(n);
  });

  test('camera views, display modes and parallel projection', async ({ page }) => {
    const errors = await boot(page);
    await loadSample(page, 'circle', 10);
    await tab(page, 'view');
    const cam = () => read(page, (tw) => tw.viewportRef.current.cameraState());
    const seen: string[] = [];
    for (const v of ['overall', 'overhead', 'front', 'rear', 'left', 'right', 'underneath', 'isometric']) {
      await page.getByTestId(`view-${v}`).click();
      const c = await cam();
      seen.push(c.position.map((x: number) => x.toFixed(0)).join(','));
      if (v === 'overhead') expect(c.position[2] - c.target[2]).toBeGreaterThan(50);
      if (v === 'underneath') expect(c.position[2]).toBeLessThan(c.target[2]);
      if (v === 'front') expect(c.position[1]).toBeLessThan(c.target[1]);
      if (v === 'rear') expect(c.position[1]).toBeGreaterThan(c.target[1]);
    }
    expect(new Set(seen).size).toBe(8);
    await page.getByTestId('view-ortho').click();
    expect((await cam()).ortho).toBe(true);
    for (const m of ['edges', 'framing', 'xray', 'kinds', 'verification', 'shaded']) {
      await page.getByTestId(`mode-${m}`).click();
      expect(await read(page, (tw) => tw.useApp.getState().displayMode)).toBe(m);
    }
    // the picture really contains the model: the canvas is not one flat colour
    const shot = await page.getByTestId('viewport').screenshot();
    expect(shot.byteLength).toBeGreaterThan(15_000);
    expect(errors).toEqual([]);
  });

  test('fits a 1366×768 laptop screen; side panels collapse and the workspace resets', async ({ page }) => {
    await boot(page);
    await loadSample(page, 'deck', 600);
    for (const t of ['build', 'layout', 'modify', 'cut', 'measure', 'view', 'export', 'settings']) {
      await tab(page, t);
      const over = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight, vw: window.innerWidth, vh: window.innerHeight }));
      expect(over.w, `${t} tab must not scroll sideways`).toBeLessThanOrEqual(over.vw);
      expect(over.h).toBeLessThanOrEqual(over.vh);
      const box = (await page.getByTestId('viewport').boundingBox())!;
      expect(box.width).toBeGreaterThan(700);
      expect(box.height).toBeGreaterThan(380);
    }
    const wide = (await page.getByTestId('viewport').boundingBox())!.width;
    await page.getByLabel('Hide the project panel').click();
    await page.getByLabel('Hide the details panel').click();
    expect((await page.getByTestId('viewport').boundingBox())!.width).toBeGreaterThan(wide + 400);
    await tab(page, 'settings'); await page.getByTestId('reset-workspace').click();
    await expect(page.getByTestId('left-panel')).toBeVisible();
    await expect(page.getByTestId('right-panel')).toBeVisible();
  });

  test('display precision and unit style change how sizes are shown, not the sizes', async ({ page }) => {
    await boot(page);
    await tool(page, 'build', 'add-lumber');
    await type(page, 'add-length', '100 5/32');
    await page.getByTestId('add-place').click();
    await page.getByTestId('tool-done').click();
    await expect(page.getByTestId('prop-finished')).toHaveText(`8' 4-3/16"`); // nearest 1/16
    await tab(page, 'settings');
    await page.getByTestId('set-precision').selectOption('32');
    await expect(page.getByTestId('prop-finished')).toHaveText(`8' 4-5/32"`);
    await page.getByTestId('set-style').selectOption('in');
    await expect(page.getByTestId('prop-finished')).toHaveText(`100-5/32"`);
    expect((await comps(page))[0].stock.length).toBe(100.15625);
  });

  test('unsaved work is kept in a safety copy and offered back after a restart', async ({ page }) => {
    await boot(page);
    await tool(page, 'build', 'add-post');
    await page.getByTestId('add-place').click();
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(300);
    // autosave is asked for directly here; in use it runs every 15 seconds and when the window is hidden
    await page.evaluate(async () => { const s = (window as any).__timberwright; await s.autosaveNow(); });
    await page.goto('/');
    await expect(page.getByTestId('recovery-dialog')).toBeVisible({ timeout: 15_000 });
    await page.getByTestId('recovery-restore').click();
    expect(await count(page)).toBe(1);
    await expect(page.getByTestId('status-saved')).toHaveText('Not saved');
  });

  test('plan-view fallback works without 3D graphics', async ({ page }) => {
    await boot(page, '?fresh&plan');
    await loadSample(page, 'cuts', 4);
    await expect(page.getByTestId('plan2d')).toBeVisible();
    expect(await page.locator('[data-testid=plan2d] rect').count()).toBe(await count(page));
    await page.locator('[data-testid=plan2d] rect').first().click();
    expect(await selection(page)).toHaveLength(1);
    await expect(page.getByTestId('prop-length')).toBeVisible();
  });
});
