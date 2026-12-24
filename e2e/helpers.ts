import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const appVersion = (JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string }).version;
/** What `npm run package` writes: the version is part of the name. */
export const portableFile = resolve(`release/Timberwright-v${appVersion}.html`);

/* eslint-disable @typescript-eslint/no-explicit-any */
export type TW = any;

export async function boot(page: Page, query = '?fresh') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
  return errors;
}
/** Read something from the live project (never used to change it). */
export function read<T>(page: Page, fn: (tw: TW) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__timberwright)`) as Promise<T>;
}
export const comps = (page: Page) => read(page, (tw) => Object.values(tw.useApp.getState().project.components) as any[]);
export const count = (page: Page) => read(page, (tw) => Object.keys(tw.useApp.getState().project.components).length);

export async function tab(page: Page, name: string) { await page.getByTestId(`tab-${name}`).click(); }
export async function tool(page: Page, tabName: string, toolId: string) { await tab(page, tabName); await page.getByTestId(`tool-${toolId}`).click(); }
/** Type into a measurement box the way a person would and press Enter. */
export async function type(page: Page, testId: string, text: string) {
  const box = page.getByTestId(testId);
  await box.fill(text);
  await box.press('Enter');
}
/** Click a piece in the 3D view with the real mouse. */
export async function clickPiece(page: Page, id: string, opts: { shift?: boolean } = {}) {
  const pt = await page.evaluate((cid) => (window as any).__timberwright.viewportRef.current.screenOf(cid), id);
  expect(pt, `piece ${id} should be on screen`).not.toBeNull();
  await page.mouse.move(pt.x, pt.y);
  if (opts.shift) await page.keyboard.down('Shift');
  await page.mouse.click(pt.x, pt.y);
  if (opts.shift) await page.keyboard.up('Shift');
}
/** Click a world point in the 3D view with the real mouse (used for snapping to corners and layout points). */
export async function clickPoint(page: Page, p: [number, number, number]) {
  const pt = await page.evaluate((w) => (window as any).__timberwright.viewportRef.current.screenOfPoint(w), p);
  await page.mouse.move(pt.x - 3, pt.y - 3);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.click(pt.x, pt.y);
}
export async function loadSample(page: Page, which: 'deck' | 'cuts' | 'circle', min: number) {
  await page.getByTestId('examples').click();
  await page.getByTestId(`sample-${which}`).click();
  await page.waitForFunction((n) => Object.keys((window as any).__timberwright.useApp.getState().project.components).length >= n, min, { timeout: 60_000 });
}
export const selection = (page: Page) => read(page, (tw) => tw.useApp.getState().selection as string[]);
