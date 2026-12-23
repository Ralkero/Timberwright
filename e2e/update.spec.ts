import { expect, test, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Update notice. GitHub's answer is supplied by the test; the real address is never contacted. */
const API = 'https://api.github.com/repos/Ralkero/Timberwright/releases/latest';
const rel = (tag: string, assets = true) => ({ tag_name: tag, draft: false, prerelease: false, html_url: `https://github.com/Ralkero/Timberwright/releases/tag/${tag}`, body: 'Notes', assets: assets ? [{ name: 'Launch-Timberwright.html', browser_download_url: `https://github.com/Ralkero/Timberwright/releases/download/${tag}/Launch-Timberwright.html` }] : [] });
async function open(page: Page, answer: 'fail' | { status?: number; json: unknown }, query = '?fresh&update') {
  const calls: string[] = [], errors: string[] = [], other: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://**/*', (route) => {
    const u = route.request().url();
    if (u !== API) { other.push(u); return route.abort(); }
    calls.push(u);
    if (answer === 'fail') return route.abort();
    return route.fulfill({ status: answer.status ?? 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer.json) });
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady, null, { timeout: 30_000 });
  return { calls, errors, other };
}
const status = (page: Page) => page.evaluate(() => (window as any).__timberwright.useUpdate.getState().status);
const settled = (page: Page) => page.waitForFunction(() => !['idle', 'checking'].includes((window as any).__timberwright.useUpdate.getState().status));

test.describe('update notice', () => {
  test('a newer release is announced with a download from the project release page; "Not now" hides it until the next version', async ({ page }) => {
    const { calls, errors, other } = await open(page, { json: rel('v9.0.0') });
    const bar = page.getByTestId('update-notice');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('version 9.0.0');
    await expect(page.getByTestId('update-download')).toHaveAttribute('href', 'https://github.com/Ralkero/Timberwright/releases/download/v9.0.0/Launch-Timberwright.html');
    // the notice is a row of its own: it covers neither the top bar nor the tool buttons under it
    const b = (await bar.boundingBox())!, top = (await page.getByTestId('topbar').boundingBox())!, rib = (await page.locator('.ribbon').first().boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(top.y + top.height - 0.5); expect(b.y + b.height).toBeLessThanOrEqual(rib.y + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight && document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(calls).toHaveLength(1); expect(other).toEqual([]);
    await page.getByTestId('update-later').click();
    await expect(bar).toBeHidden();
    // remembered: opening again within the hour neither asks again nor nags
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady);
    await page.waitForTimeout(600);
    await expect(bar).toBeHidden();
    expect(calls).toHaveLength(1);
    // "Check now" asks again and shows it again
    await page.getByTestId('tab-settings').click(); await page.getByTestId('update-check').click();
    await expect(bar).toBeVisible();
    await expect(page.getByTestId('update-status')).toContainText('Version 9.0.0 is available');
    expect(calls).toHaveLength(2); expect(errors).toEqual([]);
  });

  test('starting the download explains what to do with the file', async ({ page }) => {
    await open(page, { json: rel('v9.0.0') });
    await page.getByTestId('update-download').evaluate((a) => a.addEventListener('click', (e) => e.preventDefault())); // do not really leave the page
    await page.getByTestId('update-download').click();
    await expect(page.getByTestId('update-notice')).toContainText('Downloads');
    await expect(page.getByTestId('update-notice')).toContainText('Launch-Timberwright.html');
    await expect(page.getByTestId('update-notice')).toContainText('delete the old Timberwright file');
  });

  test('the same version, an older one, or a release with no program file says nothing', async ({ page }) => {
    const mine = await (async () => { await open(page, { json: rel('v0.0.1') }); return page.evaluate(() => (window as any).__timberwright.useUpdate.getState()); })();
    await settled(page);
    expect(await status(page)).toBe('current');
    await expect(page.getByTestId('update-notice')).toHaveCount(0);
    void mine;
    for (const json of [rel('v9.0.0', false), { ...rel('v9.0.0'), prerelease: true }]) {
      await page.unroute('https://**/*');
      await page.route(API, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(json) }));
      await page.getByTestId('tab-settings').click(); await page.getByTestId('update-check').click();
      await expect(page.getByTestId('update-status')).toContainText('This is the latest version');
      await expect(page.getByTestId('update-notice')).toHaveCount(0);
    }
  });

  test('offline, blocked or refused: no notice, no error, and the application works as before', async ({ page }) => {
    const { errors } = await open(page, 'fail');
    await settled(page);
    expect(await status(page)).toBe('failed');
    await expect(page.getByTestId('update-notice')).toHaveCount(0);
    await expect(page.getByTestId('toast')).toHaveCount(0);
    await page.unroute('https://**/*');
    await page.route(API, (r) => r.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"API rate limit exceeded"}' }));
    await page.getByTestId('tab-settings').click(); await page.getByTestId('update-check').click();
    await expect(page.getByTestId('update-status')).toContainText('Could not check just now');
    await page.getByTestId('tab-build').click(); await page.getByTestId('tool-add-lumber').click(); await page.getByTestId('add-place').click();
    expect(await page.evaluate(() => Object.keys((window as any).__timberwright.useApp.getState().project.components).length)).toBe(1);
    expect(errors).toEqual([]);
  });

  test('switched off in Settings, nothing is asked at start-up; the choice is remembered', async ({ page }) => {
    const first = await open(page, { json: rel('v9.0.0') });
    await page.getByTestId('tab-settings').click();
    await expect(page.getByTestId('set-update')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('set-update').click();
    await expect(page.getByTestId('set-update')).toHaveAttribute('aria-pressed', 'false');
    // forget the last check so only the switch can be what stops the next one
    await page.evaluate(() => { const k = 'timberwright.update.v1', s = JSON.parse(localStorage.getItem(k)!); s.lastCheck = 0; localStorage.setItem(k, JSON.stringify(s)); });
    const n = first.calls.length;
    await page.reload();
    await page.waitForFunction(() => (window as any).__timberwright?.useApp.getState().kernelReady);
    await page.waitForTimeout(800);
    expect(first.calls.length).toBe(n);
    await expect(page.getByTestId('update-notice')).toHaveCount(0);
    await page.getByTestId('tab-settings').click();
    await expect(page.getByTestId('set-update')).toHaveAttribute('aria-pressed', 'false');
  });
});
