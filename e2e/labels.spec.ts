import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { boot, read, tool, type } from './helpers';

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Contextual viewport labels. Geometry is identified the way a person identifies it: by the words on the label
 * in the drawing. Internal ids are only read back afterwards, to check that the label really named the right thing.
 */
const lab = (page: Page, text: string) => page.locator('[data-testid="ann-label"]:visible', { hasText: text }).first();
const layer = (page: Page) => read(page, (tw) => tw.labelLayerRef.current.describe() as any[]);
const refs = (page: Page) => read(page, (tw) => Object.values(tw.useApp.getState().project.references) as any[]);
const settle = (page: Page) => page.waitForTimeout(260);
/** Where each visible label points, and how far that is from the middle of the layout, in screen pixels. */
const anchors = (page: Page) => page.evaluate(() => {
  const tw = (window as any).__timberwright, vp = tw.viewportRef.current;
  const c = vp.projectPoint([0, 0, 0]), e = (r: number) => { const q = vp.projectPoint([r, 0, 0]); return Math.hypot(q.x - c.x, q.y - c.y); };
  const host = vp.host.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>('[data-testid="ann-label"]')].filter((l) => l.style.display !== 'none').map((l) => {
    const b = l.getBoundingClientRect(), ax = Number(l.dataset.ax), ay = Number(l.dataset.ay);
    return { label: l.dataset.label!, tag: l.dataset.tag ?? '', role: l.dataset.role!, geo: l.dataset.geo!, accepted: l.dataset.accepted === 'true', r: Math.hypot(ax - c.x, ay - c.y), ax, ay, px: [e(108), e(144)], box: { left: b.left - host.left, top: b.top - host.top, right: b.right - host.left, bottom: b.bottom - host.top }, host: { w: host.width, h: host.height } };
  });
});
/** No label overlaps another, leaves the view, or sits on a tutorial card. */
async function tidy(page: Page) {
  return page.evaluate(() => {
    const host = (window as any).__timberwright.viewportRef.current.host.getBoundingClientRect();
    const boxes = [...document.querySelectorAll<HTMLElement>('[data-testid="ann-label"]')].filter((l) => l.style.display !== 'none').map((l) => ({ name: l.dataset.label, r: l.getBoundingClientRect() }));
    const card = document.querySelector('[data-testid="tut-card"]')?.getBoundingClientRect();
    const hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    for (const b of boxes) {
      if (b.r.left < host.left - 0.5 || b.r.top < host.top - 0.5 || b.r.right > host.right + 0.5 || b.r.bottom > host.bottom + 0.5) return `"${b.name}" leaves the view`;
      if (card && hit(b.r, card)) return `"${b.name}" is under the tutorial card`;
      for (const o of boxes) if (o !== b && hit(b.r, o.r)) return `"${b.name}" overlaps "${o.name}"`;
    }
    return boxes.length ? '' : 'no labels';
  });
}
/** Pool circle, walkway edge and a stray line, drawn with the ordinary Layout tools. */
async function drawLayout(page: Page) {
  await tool(page, 'layout', 'ref-circle'); await type(page, 'ref-diameter', "18'"); await page.getByTestId('ref-add').click();
  await tool(page, 'layout', 'ref-offset'); await lab(page, 'Circle 1').click(); await type(page, 'ref-distance', "3'"); await page.getByTestId('ref-add').click();
  await tool(page, 'layout', 'ref-line'); await type(page, 'ref-b-x', "4'"); await page.getByTestId('ref-add').click();
  await page.getByTestId('tab-view').click(); await page.getByTestId('view-overhead').click(); await page.getByTestId('view-fit').click();
  await settle(page);
}

test.describe('choosing a layout line for a form field', () => {
  test('candidates carry the names from the list, a label click fills the field, and the label confirms it', async ({ page }) => {
    const errors = await boot(page);
    await tool(page, 'layout', 'ref-circle'); await type(page, 'ref-diameter', "18'");
    await expect(lab(page, 'New circle')).toBeVisible();
    await expect(lab(page, 'Centre')).toBeVisible();
    await page.getByTestId('ref-add').click();
    await tool(page, 'layout', 'ref-offset');
    // the empty field asks; the only candidate is named exactly as the drop-down names it
    await expect(page.getByTestId('ann-banner')).toContainText('Offset from');
    const option = await page.getByTestId('ref-source').locator('option').nth(1).textContent();
    expect(option).toBe('Circle 1');
    await expect(lab(page, option!)).toBeVisible();
    await expect(lab(page, option!)).toHaveAttribute('role', 'button');
    await lab(page, option!).click();
    const circle = (await refs(page)).find((r) => r.type === 'circle');
    await expect(page.getByTestId('ref-source')).toHaveValue(circle.id);
    await expect(lab(page, 'Circle 1')).toHaveAttribute('data-accepted', 'true');
    await expect(lab(page, 'Circle 1')).toHaveAttribute('data-tag', 'Offset from');
    await expect(page.getByTestId('ann-banner')).toBeHidden();
    // nothing was added by choosing: the offset only exists after "Add to layout"
    expect(await refs(page)).toHaveLength(1);
    await expect(lab(page, 'New offset line')).toBeVisible();
    await expect(lab(page, 'Distance')).toBeVisible();
    await type(page, 'ref-distance', "3'"); await page.getByTestId('ref-add').click();
    expect((await refs(page)).map((r) => r.type)).toEqual(['circle', 'offset']);
    expect(errors).toEqual([]);
  });

  test('concentric circles are labelled apart, each leader ends on its own circle, inner and outer are told apart', async ({ page }) => {
    const errors = await boot(page);
    await drawLayout(page);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    await expect(page.getByTestId('ann-banner')).toContainText('Inner circle');
    let a = await anchors(page);
    const c1 = a.find((x) => x.label === 'Circle 1')!, c2 = a.find((x) => x.label === 'Offset boundary 2')!;
    expect(c1 && c2).toBeTruthy();
    expect(Math.abs(c1.r - c1.px[0]!)).toBeLessThan(2.5); // on the 9 ft circle
    expect(Math.abs(c2.r - c2.px[1]!)).toBeLessThan(2.5); // on the 12 ft circle
    expect(Math.hypot(c1.ax - c2.ax, c1.ay - c2.ay)).toBeGreaterThan(40); // not stacked on one spoke
    expect(a.some((x) => x.label === 'Line 3')).toBe(false); // a line cannot be an inner circle
    expect(await tidy(page)).toBe('');
    await lab(page, 'Circle 1').click(); await settle(page);
    // now the outer circle is asked for; the inner one keeps its name and gets a check
    await expect(page.getByTestId('ann-banner')).toContainText('Outer circle');
    a = await anchors(page);
    expect(a.find((x) => x.label === 'Circle 1')).toMatchObject({ tag: 'Inner circle', accepted: true, role: 'primary' });
    expect(a.find((x) => x.label === 'Offset boundary 2')).toMatchObject({ role: 'candidate', accepted: false });
    await lab(page, 'Offset boundary 2').click(); await settle(page);
    a = await anchors(page);
    expect(a.find((x) => x.label === 'Offset boundary 2')).toMatchObject({ tag: 'Outer circle', accepted: true, role: 'secondary' });
    const all = await refs(page);
    await expect(page.getByTestId('ref-source')).toHaveValue(all.find((r) => r.name === 'Circle 1').id);
    await expect(page.getByTestId('ref-outer')).toHaveValue(all.find((r) => r.name === 'Offset boundary 2').id);
    await expect(lab(page, 'New radial lines')).toBeVisible();
    await expect(lab(page, 'Common centre')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('hover and keyboard focus link controls and geometry both ways', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    await lab(page, 'Circle 1').click(); await lab(page, 'Offset boundary 2').click(); await settle(page);
    // control → drawing, with the keyboard
    await page.getByTestId('ref-source').focus(); await settle(page);
    await expect(lab(page, 'Circle 1')).toHaveClass(/hot/);
    await expect(lab(page, 'Offset boundary 2')).toHaveClass(/faded/);
    await page.keyboard.press('Tab'); await settle(page);
    await expect(page.getByTestId('ref-outer')).toBeFocused();
    await expect(lab(page, 'Offset boundary 2')).toHaveClass(/hot/);
    await expect(lab(page, 'Circle 1')).toHaveClass(/faded/);
    await page.getByTestId('ref-outer').blur();
    // control → drawing, with the pointer (the field's caption counts as the field)
    await page.locator('.field', { hasText: 'Inner circle' }).locator('label').hover(); await settle(page);
    await expect(lab(page, 'Circle 1')).toHaveClass(/hot/);
    // drawing → control: pointing at the circle itself lights its field and its row in the Layout list
    await page.getByTestId('left-tab-layout').click();
    const c1 = (await anchors(page)).find((x) => x.label === 'Circle 1')!;
    const host = await page.getByTestId('viewport').boundingBox();
    await page.mouse.move(host!.x + c1.ax + 30, host!.y + c1.ay + 30); await page.mouse.move(host!.x + c1.ax, host!.y + c1.ay); await settle(page);
    await expect(lab(page, 'Circle 1')).toHaveClass(/hot/);
    await expect(page.getByTestId('ref-source')).toHaveClass(/ann-linked/);
    await expect(page.getByTestId('ref-row-Circle 1')).toHaveClass(/ann-linked/);
    await expect(page.getByTestId('ref-outer')).not.toHaveClass(/ann-linked/);
    await page.mouse.move(host!.x + 5, host!.y + host!.height - 5); await settle(page);
    await expect(page.getByTestId('ref-source')).not.toHaveClass(/ann-linked/);
  });

  test('clicking the line itself works like its label; a line that cannot be used says so and changes nothing', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    const host = (await page.getByTestId('viewport').boundingBox())!;
    const cam0 = await read(page, (tw) => tw.viewportRef.current.cameraState());
    // the stray line runs from the centre 4 ft to the right: click its middle
    const mid = await page.evaluate(() => (window as any).__timberwright.viewportRef.current.projectPoint([24, 0, 0]));
    await page.mouse.move(host.x + mid.x, host.y + mid.y); await settle(page);
    await expect(lab(page, 'Line 3')).toContainText('Cannot be used as Inner circle');
    await page.mouse.click(host.x + mid.x, host.y + mid.y);
    await expect(page.getByTestId('toast').last()).toContainText('cannot be used as Inner circle');
    await expect(page.getByTestId('ref-source')).toHaveValue('');
    // a valid one, clicked on its circumference
    const c1 = (await anchors(page)).find((x) => x.label === 'Circle 1')!;
    await page.mouse.click(host.x + c1.ax, host.y + c1.ay);
    const circle = (await refs(page)).find((r) => r.name === 'Circle 1');
    await expect(page.getByTestId('ref-source')).toHaveValue(circle.id);
    // none of this moved the camera or selected anything
    expect(await read(page, (tw) => tw.viewportRef.current.cameraState())).toEqual(cam0);
    expect(await read(page, (tw) => tw.useApp.getState().selection.length)).toBe(0);
  });
});

test.describe('labels follow the drawing', () => {
  test('orbit, zoom, projection change, view presets and a collapsed side panel all keep leaders on their geometry', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    const onCircles = async (why: string) => {
      await settle(page);
      // re-derive from the camera: every anchor must be a point of its own circle
      const bad = await page.evaluate(() => {
        const tw = (window as any).__timberwright, vp = tw.viewportRef.current;
        const out: string[] = [];
        for (const l of document.querySelectorAll<HTMLElement>('[data-testid="ann-label"]')) {
          if (l.style.display === 'none') continue;
          const R = l.dataset.label === 'Circle 1' ? 108 : l.dataset.label === 'Offset boundary 2' ? 144 : 0; if (!R) continue;
          let best = Infinity;
          for (let i = 0; i < 720; i++) { const t = (i / 720) * Math.PI * 2, q = vp.projectPoint([R * Math.cos(t), R * Math.sin(t), 0]); best = Math.min(best, Math.hypot(q.x - Number(l.dataset.ax), q.y - Number(l.dataset.ay))); }
          if (best > 2.5) out.push(`${l.dataset.label}: ${best.toFixed(1)}px off`);
        }
        return out;
      });
      expect(bad, why).toEqual([]);
      expect(await tidy(page), why).toBe('');
    };
    await onCircles('overhead');
    const host = (await page.getByTestId('viewport').boundingBox())!;
    // orbit with a real drag
    await page.mouse.move(host.x + 80, host.y + host.height - 80); await page.mouse.down(); await page.mouse.move(host.x + 160, host.y + host.height - 120, { steps: 6 }); await page.mouse.up(); await onCircles('orbit');
    await page.getByTestId('tab-view').click();
    await page.getByTestId('view-overall').click(); await onCircles('perspective preset');
    await page.mouse.move(host.x + host.width / 2, host.y + host.height / 2); await page.mouse.wheel(0, -240); await onCircles('zoom');
    await page.getByTestId('view-ortho').click(); await onCircles('orthographic');
    await page.getByTestId('view-overhead').click(); await onCircles('overhead orthographic');
    await page.getByTestId('view-ortho').click(); await onCircles('back to perspective');
    await page.getByTestId('left-collapse').click(); await onCircles('left panel closed');
    await page.setViewportSize({ width: 1100, height: 700 }); await onCircles('window resized');
    await page.getByTestId('left-expand').click(); await onCircles('left panel open');
  });

  test('labels go when the operation ends, when their geometry is deleted, and come back with undo', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    expect((await layer(page)).filter((l) => l.shown).length).toBeGreaterThanOrEqual(2);
    await page.getByTestId('tool-done').click(); await page.keyboard.press('Escape'); await settle(page); // tool closed, nothing selected
    expect(await layer(page)).toEqual([]);
    expect(await read(page, (tw) => tw.labelLayerRef.current.awake)).toBe(false); // nothing listening, nothing drawn
    await expect(page.locator('[data-testid="ann-label"]')).toHaveCount(0);
    // a selected layout line names itself
    await page.getByTestId('left-tab-layout').click(); await page.getByTestId('ref-row-Line 3').click(); await settle(page);
    await expect(lab(page, 'Line 3')).toContainText('Selected');
    await page.getByTestId('refedit-delete').click(); await settle(page);
    await expect(page.locator('[data-testid="ann-label"]')).toHaveCount(0);
    await page.getByTestId('undo').click(); await settle(page);
    expect((await refs(page)).some((r) => r.name === 'Line 3')).toBe(true);
    // regeneration: the offset's label follows when the pool circle is resized, and undo puts it back
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    const before = (await anchors(page)).find((x) => x.label === 'Offset boundary 2')!;
    expect(Math.abs(before.r - before.px[1]!)).toBeLessThan(2.5);
    await page.getByTestId('tool-done').click();
    await page.getByTestId('ref-row-Circle 1').click(); await type(page, 'refedit-diameter', "14'");
    if (await page.getByTestId('pending-apply').count()) await page.getByTestId('pending-apply').click();
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    const after = (await anchors(page)).find((x) => x.label === 'Offset boundary 2')!;
    const want = await page.evaluate(() => { const vp = (window as any).__timberwright.viewportRef.current; const c = vp.projectPoint([0, 0, 0]), q = vp.projectPoint([120, 0, 0]); return Math.hypot(q.x - c.x, q.y - c.y); });
    expect(Math.abs(after.r - want)).toBeLessThan(2.5); // 7 ft + 3 ft
    await page.getByTestId('undo').click(); await settle(page);
    const back = (await anchors(page)).find((x) => x.label === 'Offset boundary 2')!;
    expect(Math.abs(back.r - back.px[1]!)).toBeLessThan(2.5);
    await page.getByTestId('redo').click(); await settle(page);
    expect(Math.abs((await anchors(page)).find((x) => x.label === 'Offset boundary 2')!.r - want)).toBeLessThan(2.5);
  });

  test('an idle screen draws nothing, and highlighting never changes the project', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    const saved = await read(page, (tw) => tw.serializeProject(tw.useApp.getState().project));
    const past = await read(page, (tw) => tw.useApp.getState().history.past.length);
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    await page.getByTestId('ref-source').focus(); await lab(page, 'Circle 1').hover(); await settle(page);
    await page.mouse.move(3, 3); await page.waitForTimeout(500);
    const n0 = await read(page, (tw) => ({ ...tw.labelLayerRef.current.stats }));
    const frames = await page.evaluate(() => new Promise<number>((res) => { let n = 0; const off = (window as any).__timberwright.viewportRef.current.onFrame(() => n++); setTimeout(() => { off(); res(n); }, 1000); }));
    const n1 = await read(page, (tw) => ({ ...tw.labelLayerRef.current.stats }));
    expect(frames).toBe(0);
    expect(n1.draws).toBe(n0.draws); expect(n1.composes).toBe(n0.composes);
    expect(await read(page, (tw) => tw.serializeProject(tw.useApp.getState().project))).toBe(saved);
    expect(await read(page, (tw) => tw.useApp.getState().history.past.length)).toBe(past);
  });
});

test.describe('label visibility', () => {
  test('Automatic, Tutorial only, Selected objects and Off behave as named; the choice is remembered; L and the button hide them for now', async ({ page }) => {
    await boot(page);
    await drawLayout(page);
    await tool(page, 'build', 'add-lumber'); await page.getByTestId('add-place').click();
    await tool(page, 'layout', 'ref-radial'); await settle(page);
    const shown = async () => (await layer(page)).filter((l) => l.shown).length;
    expect(await shown()).toBeGreaterThan(0);
    await expect(page.getByTestId('vp-labels')).toHaveAttribute('aria-pressed', 'true');
    // quick hide / show: the button, then the L key
    await page.getByTestId('vp-labels').click(); await settle(page);
    expect(await shown()).toBe(0); await expect(page.getByTestId('ann-banner')).toBeHidden();
    await expect(page.getByTestId('vp-labels')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('body').press('l'); await settle(page);
    expect(await shown()).toBeGreaterThan(0);
    // Off
    await page.getByTestId('tab-settings').click(); await page.getByTestId('set-labels').selectOption('off'); await settle(page);
    expect(await shown()).toBe(0);
    await expect(page.getByTestId('ref-source')).toBeEnabled(); // the form still works from its list
    // Tutorial only: nothing outside a lesson
    await page.getByTestId('set-labels').selectOption('tutorial'); await settle(page);
    expect(await shown()).toBe(0);
    // Selected objects: only what is selected, never the tool's requests
    await page.getByTestId('set-labels').selectOption('selected'); await settle(page);
    expect((await layer(page)).filter((x) => !x.key.startsWith('sel:'))).toEqual([]);
    await page.getByTestId('tool-done').click();
    await page.getByTestId('left-tab-parts').click(); await page.locator('[data-testid^="part-row-"]').first().click(); await settle(page);
    const l = await layer(page);
    expect(l.filter((x) => x.geo.piece)).toHaveLength(1); expect(l.every((x) => x.key.startsWith('sel:') && x.shown)).toBe(true);
    // remembered across a restart
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    expect(await read(page, (tw) => tw.useLabels.getState().mode)).toBe('selected');
    await page.getByTestId('tab-settings').click();
    await expect(page.getByTestId('set-labels')).toHaveValue('selected');
    await page.getByTestId('set-labels').selectOption('auto');
    expect(await page.evaluate(() => localStorage.getItem('timberwright.labels.v1'))).toBe('auto');
  });
});

test.describe('other tools', () => {
  test('cutting, moving, aligning, patterns, measuring and piece sizes each name what they act on', async ({ page }) => {
    const errors = await boot(page);
    await tool(page, 'build', 'add-lumber'); await page.getByTestId('add-place').click();
    await page.getByTestId('tab-view').click(); await page.getByTestId('view-fit').click();
    const names = async () => (await layer(page)).filter((l) => l.shown).map((l) => (l.tag ? `${l.tag}: ` : '') + l.label);
    // crosscut: board, both ends, cut line, kept and waste; long and short point once it is angled
    await tool(page, 'cut', 'cut-cross'); await settle(page);
    let n = await names();
    for (const want of ['Cut line', 'Kept', 'Waste', 'Start end']) expect(n.join(' | ')).toContain(want);
    await type(page, 'cut-miter', '30'); await settle(page);
    n = await names();
    expect(n).toContain('Long point'); expect(n).toContain('Short point');
    // the cut line is where the cut is: its leader ends on the board at the typed distance
    const at = await page.evaluate(() => {
      const tw = (window as any).__timberwright, s = tw.useApp.getState(), c = Object.values(s.project.components)[0] as any, vp = tw.viewportRef.current;
      const l = document.querySelector<HTMLElement>('[data-testid="ann-label"][data-label="Cut line"]')!;
      const q = vp.projectPoint(tw.toWorld(c.placement, [c.stock.length - 12, 0, c.stock.thickness]));
      const far = vp.projectPoint(tw.toWorld(c.placement, [0, 0, 0]));
      return { d: Math.hypot(q.x - Number(l.dataset.ax), q.y - Number(l.dataset.ay)), scale: Math.hypot(q.x - far.x, q.y - far.y) };
    });
    expect(at.d).toBeLessThan(at.scale * 0.2);
    // move: arrow and destination
    await tool(page, 'modify', 'move'); await type(page, 'move-x', '24'); await settle(page);
    n = await names();
    expect(n.join(' | ')).toContain('Move 2'); expect(n).toContain('Destination'); expect(n.some((x) => x.startsWith('Moving:'))).toBe(true);
    // duplicate, then align: the one that stays and the one that moves
    await tool(page, 'modify', 'duplicate'); await settle(page);
    expect(await names()).toContain('Copy goes here');
    await page.getByTestId('dup-apply').click();
    await page.keyboard.press('Control+a');
    await tool(page, 'modify', 'align'); await settle(page);
    n = await names();
    expect(n.filter((x) => x.startsWith('Stays put:'))).toHaveLength(1); expect(n.filter((x) => x.startsWith('Moves:'))).toHaveLength(1);
    expect(n).toContain('Alignment face');
    // row pattern: original, spacing, first copy
    await tool(page, 'modify', 'linear-array'); await settle(page);
    n = await names();
    expect(n.join(' | ')).toContain('Spacing'); expect(n).toContain('First copy');
    // piece sizes: the dimension appears while its box has the keyboard focus, and goes again
    await page.getByTestId('tool-done').click();
    await page.getByTestId('left-tab-parts').click(); await page.locator('[data-testid^="part-row-"]').first().click(); await settle(page);
    expect(await names()).toEqual([]);
    await page.getByTestId('prop-length').focus(); await settle(page);
    expect((await names()).join(' | ')).toContain('Stock length');
    await page.getByTestId('prop-width').focus(); await settle(page);
    n = await names(); expect(n.join(' | ')).toContain('Width'); expect(n.join(' | ')).not.toContain('Stock length');
    await page.getByTestId('prop-width').blur(); await settle(page);
    expect(await names()).toEqual([]);
    // measuring: the two picked points are named in order
    await tool(page, 'measure', 'measure');
    const pts = await page.evaluate(() => { const tw = (window as any).__timberwright, c = Object.values(tw.useApp.getState().project.components)[0] as any, vp = tw.viewportRef.current; return [[0, 0, 0], [c.stock.length, 0, 0]].map((p) => vp.screenOfPoint(tw.toWorld(c.placement, p))); });
    for (const p of pts) { await page.mouse.move(p.x - 3, p.y - 3); await page.mouse.move(p.x, p.y); await page.mouse.click(p.x, p.y); }
    await settle(page);
    n = await names();
    expect(n.some((x) => x.startsWith('First point:'))).toBe(true); expect(n.some((x) => x.startsWith('Second point:'))).toBe(true);
    expect(errors).toEqual([]);
  });
});

// ───────────────────────── Lesson 8, start to finish, by the labels in the drawing ─────────────────────────
const card = (page: Page) => page.getByTestId('tut-card');
async function waitStep(page: Page, id: string) { await expect(card(page)).toHaveAttribute('data-step', id, { timeout: 15_000 }); await page.waitForFunction(() => !(window as any).__timberwright.useTutor.getState().busy); await page.waitForTimeout(450); }
async function finished(page: Page) {
  await expect(card(page)).toHaveAttribute('data-status', 'done', { timeout: 15_000 });
  await expect(card(page)).toHaveAttribute('data-result', 'done'); // done by hand, never "shown"
  const id = await card(page).getAttribute('data-step');
  await page.getByTestId('tut-next').click();
  await page.waitForFunction((s) => document.querySelector('[data-testid="tut-card"]')?.getAttribute('data-step') !== s, id);
}
const info = async (page: Page, id: string) => { await waitStep(page, id); await page.getByTestId('tut-next').click(); };
async function openLesson8(page: Page) {
  const errors = await boot(page);
  await page.getByTestId('help-menu').click(); await page.getByTestId('help-lessons').click(); await page.getByTestId('lesson-pool-walkway-start').click();
  await expect(card(page)).toBeVisible({ timeout: 30_000 });
  return errors;
}
/** The label the lesson is asking for right now (amber, "Choose as …"). */
const requested = (page: Page) => page.locator('[data-testid="ann-label"][data-role="requested"]:visible');

test.describe('lesson 8 through the viewport labels', () => {
  test('every circle, line and corner the lesson asks for is chosen by clicking its label', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await openLesson8(page);
    await info(page, 'intro');
    await waitStep(page, 'overhead'); await page.getByTestId('tab-view').click(); await page.getByTestId('view-overhead').click(); await finished(page);
    await waitStep(page, 'circle');
    await tool(page, 'layout', 'ref-circle'); await type(page, 'ref-diameter', "18'");
    await expect(lab(page, 'New circle')).toContainText("18' 0\" across");
    await page.getByTestId('ref-add').click(); await finished(page);

    await waitStep(page, 'offset'); await page.getByTestId('tool-ref-offset').click(); await page.waitForTimeout(700);
    // exactly one thing is asked for, and it says what for
    await expect(requested(page)).toHaveCount(1);
    await expect(requested(page)).toContainText('Choose as Offset from'); await expect(requested(page)).toContainText('Circle 1'); await expect(requested(page)).toContainText('Pool wall');
    expect(await tidy(page)).toBe('');
    await requested(page).click();
    // choosing is not finishing: the step is still open until the offset really exists
    await page.waitForTimeout(400);
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await type(page, 'ref-distance', "3'"); await page.getByTestId('ref-add').click(); await finished(page);

    await waitStep(page, 'ring'); await page.getByTestId('tool-ref-ngon').click(); await page.waitForTimeout(700);
    await expect(requested(page)).toContainText('Offset boundary 2'); await expect(requested(page)).toContainText('Choose as Around circle');
    await expect(lab(page, 'Circle 1')).toContainText('not this one');
    await requested(page).click();
    await type(page, 'ref-sides', '12'); await page.getByTestId('ref-fit').selectOption('corners'); await page.getByTestId('ref-add').click(); await finished(page);

    await waitStep(page, 'radial'); await page.getByTestId('tool-ref-radial').click(); await page.waitForTimeout(700);
    await expect(requested(page)).toHaveCount(1);
    await expect(requested(page)).toContainText('Choose as Inner circle'); await expect(requested(page)).toContainText('Circle 1');
    await expect(lab(page, 'Segmented perimeter 3')).toContainText('Then: Outer circle');
    await expect(lab(page, 'Offset boundary 2')).toContainText('not used in this step');
    expect(await tidy(page)).toBe('');
    // the three concentric shapes are labelled at three different places
    const a = await anchors(page);
    const three = ['Circle 1', 'Offset boundary 2', 'Segmented perimeter 3'].map((n) => a.find((x) => x.label === n)!);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.hypot(three[i]!.ax - three[j]!.ax, three[i]!.ay - three[j]!.ay)).toBeGreaterThan(30);
    await requested(page).click(); await page.waitForTimeout(300);
    await expect(requested(page)).toHaveCount(1);
    await expect(requested(page)).toContainText('Choose as Outer circle'); await expect(requested(page)).toContainText('Segmented perimeter 3');
    await expect(lab(page, 'Circle 1')).toHaveAttribute('data-accepted', 'true');
    await requested(page).click();
    await type(page, 'ref-count', '12');
    await expect(card(page)).toHaveAttribute('data-status', 'active'); // nothing added yet
    await page.getByTestId('ref-add').click(); await finished(page);
    const all = await refs(page), spokes = all.find((r) => r.type === 'radial');
    expect(spokes.sourceId).toBe(all.find((r) => r.type === 'circle').id);
    expect(spokes.outerId).toBe(all.find((r) => r.type === 'ngon').id);

    await waitStep(page, 'rim'); await tool(page, 'build', 'add-rim'); await page.getByTestId('add-place').click(); await finished(page);

    await waitStep(page, 'between'); await tool(page, 'modify', 'between'); await page.waitForTimeout(700);
    await page.getByTestId('between-a').click(); await lab(page, 'Corner 1').click();
    await page.getByTestId('between-b').click(); await lab(page, 'Corner 2').click();
    await expect(lab(page, 'Span')).toBeVisible();
    await page.getByTestId('between-apply').click(); await finished(page);
    // the label click went through real snapping: the rim is tied to the ring's corners
    const rim = await read(page, (tw) => (Object.values(tw.useApp.getState().project.components) as any[]).find((c) => c.kind === 'rim'));
    expect(rim.between.a.refId ?? rim.between.a.ref?.refId ?? JSON.stringify(rim.between)).toBeTruthy();
    expect(JSON.stringify(rim.between)).toContain(all.find((r) => r.type === 'ngon').id);

    await waitStep(page, 'cut1'); await tool(page, 'cut', 'cut-ref'); await page.waitForTimeout(700);
    await expect(requested(page)).toContainText('Section line 1');
    await requested(page).click(); await page.getByTestId('cutref-apply').click(); await finished(page);
    await waitStep(page, 'cut2');
    await expect(lab(page, 'Section line 2')).toBeVisible();
    await type(page, 'cutref-index', '2'); await page.getByTestId('cutref-apply').click(); await finished(page);

    await waitStep(page, 'pattern'); await tool(page, 'modify', 'radial-array'); await page.waitForTimeout(700);
    await type(page, 'array-count', '12');
    await expect(requested(page)).toContainText('Choose as Around');
    await requested(page).click(); await page.getByTestId('array-apply').click(); await finished(page);
    await info(page, 'look');

    await waitStep(page, 'board'); await tool(page, 'build', 'add-decking');
    await type(page, 'add-length', "10'"); await type(page, 'add-heading', '90'); await type(page, 'add-pos-x', "8'"); await type(page, 'add-pos-y', "-5'"); await type(page, 'add-pos-z', '7 1/4');
    await page.getByTestId('add-place').click(); await finished(page);
    await waitStep(page, 'row'); await tool(page, 'modify', 'linear-array');
    await type(page, 'array-count', '9'); await type(page, 'array-step-x', '5 5/8'); await type(page, 'array-step-y', '0');
    await page.getByTestId('array-apply').click(); await finished(page);
    await waitStep(page, 'select-boards'); await page.getByTestId('left-tab-parts').click(); await page.getByTestId('parts-filter').fill('deck'); await page.getByTestId('parts-select-found').click(); await finished(page);

    await waitStep(page, 'trim-pool'); await tool(page, 'cut', 'cut-boundary'); await page.waitForTimeout(700);
    await expect(requested(page)).toContainText('Choose as Boundary'); await expect(requested(page)).toContainText('Circle 1');
    await requested(page).click(); await page.waitForTimeout(300);
    // which side stays is stated in the drawing
    await expect(lab(page, 'Kept')).toContainText('Outside the boundary');
    await expect(lab(page, 'Removed')).toContainText('Inside the boundary');
    await page.getByTestId('bound-apply').click(); await finished(page);
    await waitStep(page, 'trim-edge');
    await expect(requested(page)).toContainText('Segmented perimeter 3');
    await requested(page).click(); await page.getByTestId('bound-keep').selectOption('inside'); await page.waitForTimeout(300);
    await expect(lab(page, 'Kept')).toContainText('Inside the boundary');
    await page.getByTestId('bound-apply').click(); await finished(page);
    await info(page, 'inspect');

    await waitStep(page, 'resize');
    await expect(requested(page)).toContainText('Circle 1');
    await page.getByTestId('left-tab-layout').click(); await page.getByTestId('ref-row-Circle 1').click(); await type(page, 'refedit-diameter', "20'");
    if (await page.getByTestId('pending-apply').count()) await page.getByTestId('pending-apply').click();
    await finished(page);
    await info(page, 'followed');
    await waitStep(page, 'retrim'); await page.getByTestId('left-tab-parts').click(); await page.getByTestId('parts-filter').fill('deck'); await page.getByTestId('parts-select-found').click();
    await tool(page, 'cut', 'cut-boundary'); await page.waitForTimeout(700);
    await requested(page).click(); await page.getByTestId('bound-apply').click(); await finished(page);
    await waitStep(page, 'done');
    // every exercise was done by hand
    const results = await read(page, (tw) => tw.useTutor.getState().progress['pool-walkway'].results as Record<string, string>);
    expect(Object.values(results).filter((r) => r !== 'done')).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('a wrong choice is accepted by the form but never completes the step; labels clear between steps and on exit', async ({ page }) => {
    const errors = await openLesson8(page);
    await info(page, 'intro');
    await waitStep(page, 'overhead'); await page.getByTestId('tab-view').click(); await page.getByTestId('view-overhead').click(); await finished(page);
    await waitStep(page, 'circle'); await tool(page, 'layout', 'ref-circle'); await type(page, 'ref-diameter', "18'"); await page.getByTestId('ref-add').click(); await finished(page);
    await waitStep(page, 'offset'); await page.getByTestId('tool-ref-offset').click(); await page.waitForTimeout(600);
    await requested(page).click(); await type(page, 'ref-distance', "3'"); await page.getByTestId('ref-add').click(); await finished(page);
    await waitStep(page, 'ring'); await page.getByTestId('tool-ref-ngon').click(); await page.waitForTimeout(600);
    // choose the pool wall instead of the walkway edge, through the field's own list
    const circle = (await refs(page)).find((r) => r.type === 'circle');
    await page.getByTestId('ref-source').selectOption(circle.id);
    await type(page, 'ref-sides', '12'); await page.getByTestId('ref-fit').selectOption('corners'); await page.getByTestId('ref-add').click();
    await page.waitForTimeout(500);
    await expect(card(page)).toHaveAttribute('data-status', 'active');
    await expect(card(page)).toContainText('follows Circle 1, not the walkway edge');
    // the right one is still being asked for
    await expect(requested(page)).toContainText('Offset boundary 2');
    await page.getByTestId('undo').click();
    await requested(page).click(); await page.getByTestId('ref-add').click(); await finished(page);
    // step change: the old step's requests are gone
    await waitStep(page, 'radial');
    await expect(page.locator('[data-testid="ann-label"]:visible', { hasText: 'Choose as Around circle' })).toHaveCount(0);
    // leaving the lesson leaves no labels behind and gives the camera back untouched by the layer
    await page.getByTestId('tut-exit').click();
    await page.waitForTimeout(500);
    await expect(page.locator('[data-testid="ann-label"]')).toHaveCount(0);
    expect(await read(page, (tw) => tw.labelLayerRef.current.awake)).toBe(false);
    expect(errors).toEqual([]);
  });

  for (const [w, h, what] of [[1366, 768, '1366×768'], [1920, 1080, '1920×1080'], [1093, 614, '1366×768 at 125%'], [1280, 720, '1920×1080 at 150%']] as const) {
    test(`labels stay readable and clear of the card at ${what}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await openLesson8(page);
      await info(page, 'intro');
      await waitStep(page, 'overhead'); await page.getByTestId('tab-view').click(); await page.getByTestId('view-overhead').click(); await finished(page);
    await waitStep(page, 'circle'); await tool(page, 'layout', 'ref-circle'); await type(page, 'ref-diameter', "18'"); await page.getByTestId('ref-add').click(); await finished(page);
      await waitStep(page, 'offset'); await page.getByTestId('tool-ref-offset').click(); await page.waitForTimeout(700);
      await expect(requested(page)).toHaveCount(1); expect(await tidy(page)).toBe('');
      await requested(page).click(); await type(page, 'ref-distance', "3'"); await page.getByTestId('ref-add').click(); await finished(page);
      await waitStep(page, 'ring'); await page.getByTestId('tool-ref-ngon').click(); await page.waitForTimeout(700);
      await requested(page).click(); await type(page, 'ref-sides', '12'); await page.getByTestId('ref-fit').selectOption('corners'); await page.getByTestId('ref-add').click(); await finished(page);
      await waitStep(page, 'radial'); await page.getByTestId('tool-ref-radial').click(); await page.waitForTimeout(800);
      await expect(requested(page)).toHaveCount(1);
      expect(await tidy(page)).toBe('');
      // the requested circle is wholly in view, not under the card
      const ok = await page.evaluate(() => {
        const tw = (window as any).__timberwright, vp = tw.viewportRef.current, host = vp.host.getBoundingClientRect(), card = document.querySelector('[data-testid="tut-card"]')!.getBoundingClientRect();
        let out = 0, under = 0;
        for (let i = 0; i < 72; i++) { const t = (i / 72) * Math.PI * 2, q = vp.projectPoint([108 * Math.cos(t), 108 * Math.sin(t), 0]); const x = q.x + host.left, y = q.y + host.top; if (q.x < 0 || q.y < 0 || q.x > host.width || q.y > host.height) out++; else if (x > card.left && x < card.right && y > card.top && y < card.bottom) under++; }
        return { out, under };
      });
      expect(ok).toEqual({ out: 0, under: 0 });
      // the label text is not clipped
      const clipped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid="ann-label"] .ann-name')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(clipped).toEqual([]);
    });
  }
});

test.describe('portable copy, offline', () => {
  const file = resolve('release/Timberwright.html');
  test.skip(!existsSync(file), 'run "npm run package" first');
  test('labels work from a file:// address with the network blocked', async ({ page, context }) => {
    const requests: string[] = [];
    await context.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith('http')) { requests.push(u); return route.abort(); } return route.continue(); });
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(file).href + '?fresh');
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    await page.getByTestId('tab-layout').click(); await page.getByTestId('tool-ref-circle').click(); await type(page, 'ref-diameter', "18'"); await page.getByTestId('ref-add').click();
    await page.getByTestId('tool-ref-offset').click();
    await expect(lab(page, 'Circle 1')).toBeVisible();
    await lab(page, 'Circle 1').click();
    await expect(lab(page, 'Circle 1')).toHaveAttribute('data-accepted', 'true');
    await page.getByTestId('tab-settings').click(); await page.getByTestId('set-labels').selectOption('off');
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    expect(await page.evaluate(() => (window as any).__timberwright.useLabels.getState().mode)).toBe('off');
    await page.evaluate(() => (window as any).__timberwright.useLabels.getState().setMode('auto'));
    expect(requests).toEqual([]); expect(errors).toEqual([]);
  });
});
