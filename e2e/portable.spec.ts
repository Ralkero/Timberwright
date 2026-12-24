import { expect, test } from '@playwright/test';
import { appVersion, portableFile } from './helpers';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const file = portableFile;

test.describe('Portable single-file copy (opened straight from disk, no server, no network)', () => {
  test.skip(!existsSync(file), 'run "npm run package" first');

  test('the version in its name is the version it says it is, and a copy with another name keeps lesson progress and settings', async ({ page, context }, info) => {
    await context.route('**/*', (route) => (route.request().url().startsWith('http') ? route.abort() : route.continue()));
    const open = async (f: string) => { await page.goto(pathToFileURL(f).href + '?fresh'); await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 }); await page.getByTestId('tab-settings').click(); };
    expect(file).toContain(`Timberwright-v${appVersion}.html`);
    await open(file); await expect(page.getByTestId('update-status')).toContainText(`Version ${appVersion}.`);
    await page.getByTestId('set-assist').selectOption('minimal');
    await page.evaluate(() => localStorage.setItem('timberwright.tutorial.v1', JSON.stringify({ progress: { measuring: { step: 3, completed: false, results: { intro: 'done' } } }, introDismissed: true, last: 'measuring' })));
    const next = join(info.outputDir, 'Timberwright-v99.0.0.html'); copyFileSync(file, info.outputPath('Timberwright-v99.0.0.html'));
    await open(next); await expect(page.getByTestId('set-assist')).toHaveValue('minimal');
    expect(await page.evaluate(() => (window as any).__timberwright.useTutor.getState().progress.measuring?.step)).toBe(3);
  });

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

  test('explains itself offline: a tool with nothing selected, and the lessons', async ({ page, context }) => {
    const requests: string[] = [];
    await context.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith('http')) { requests.push(u); return route.abort(); } return route.continue(); });
    await page.goto(pathToFileURL(file).href + '?fresh');
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
    const T = (id: string) => page.getByTestId(id);
    await T('tab-build').click(); await T('tool-add-lumber').click(); await T('add-place').click(); await T('tool-done').click();
    await page.evaluate(() => (window as any).__timberwright.useApp.getState().select([]));
    await T('tab-modify').click(); await T('tool-linear-array').click();
    await expect(T('assist')).toContainText('Select a board to repeat.');
    await T('assist-select').click(); await T('array-apply').click();
    expect(await page.evaluate(() => Object.keys((window as any).__timberwright.useApp.getState().project.components).length)).toBe(4);
    await page.evaluate(() => (window as any).__timberwright.useTutor.setState({ screen: 'browser' }));
    await T('lesson-first-assembly-start').click(); await expect(T('tut-card')).toBeVisible({ timeout: 30_000 });
    expect(requests).toEqual([]);
  });
});
