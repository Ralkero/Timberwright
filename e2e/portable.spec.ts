import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = resolve('release/Timberwright.html');

test.describe('Portable single-file copy (opened straight from disk, no server, no network)', () => {
  test.skip(!existsSync(file), 'run "npm run package" first');

  test('starts from a file:// address with the network blocked, builds the deck and saves', async ({ page, context }) => {
    const requests: string[] = [];
    await context.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith('http')) { requests.push(u); return route.abort(); } return route.continue(); });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(pathToFileURL(file).href + '?fresh');
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    await page.getByTestId('examples').click();
    await page.getByTestId('sample-deck').click();
    await page.waitForFunction(() => Object.keys((window as any).__timberwright.useApp.getState().project.components).length > 600, null, { timeout: 60_000 });
    // cuts are really computed (the cutting engine is inside the file)
    const machined = await page.evaluate(() => { const tw = (window as any).__timberwright; return Object.values(tw.useApp.getState().project.components).filter((c: any) => c.ops.length && tw.evaluate(c.stock, c.ops).mesh).length; });
    expect(machined).toBeGreaterThan(100);
    await page.evaluate(() => { delete (window as any).showSaveFilePicker; });
    const download = page.waitForEvent('download');
    await page.getByTestId('file-save').click();
    expect((await download).suggestedFilename()).toMatch(/\.timberwright$/);
    expect(requests, 'the portable copy must not ask the network for anything').toEqual([]);
    expect(errors).toEqual([]);
  });
});
