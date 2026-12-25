/**
 * The pictures at the top of the README, in docs/screenshots/preview. Opens the portable file itself
 * (npm run package first) straight from disk with the network blocked, and drives the real interface.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = 'docs/screenshots/preview/';
mkdirSync(out, { recursive: true });
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const url = pathToFileURL(resolve(`release/Timberwright-v${version}.html`)).href + '?fresh';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open() {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  await context.route('**/*', (r) => (r.request().url().startsWith('http') ? r.abort() : r.continue()));
  const page = await context.newPage();
  page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
  await page.goto(url);
  await page.waitForFunction(() => window.__timberwright?.useApp.getState().kernelReady, null, { timeout: 30000 });
  const id = (x) => page.getByTestId(x);
  return {
    page, id,
    tw: (code) => page.evaluate(`(async () => { const tw = window.__timberwright, vp = tw.viewportRef.current, S = tw.useApp.getState(); ${code} })()`),
    shot: async (name) => { await page.waitForTimeout(900); await page.screenshot({ path: `${out}${name}.png` }); console.log('  ' + name); },
    sample: async (s, n) => { await id('examples').click(); await id(`sample-${s}`).click(); await page.waitForFunction((k) => Object.keys(window.__timberwright.useApp.getState().project.components).length >= k, n, { timeout: 60000 }); await page.waitForFunction(() => !window.__timberwright.useApp.getState().toasts.length, null, { timeout: 15000 }); },
    type: async (x, v) => { await id(x).fill(v); await id(x).press('Enter'); },
  };
}

async function deck() {
  const a = await open(); await a.tw(`S.set({ graphics: 'high' })`); await a.sample('deck', 600);
  await a.tw(`S.dispatch({ type: 'setLayerState', layerId: 'reference', state: 'hidden' })`);
  await a.id('tab-view').click(); await a.shot('1-deck');
  await a.id('mode-framing').click(); await a.id('tab-build').click(); await a.shot('2-framing');
  await a.tw(`S.set({ displayMode: 'shaded', bottomTab: 'inventory' })`); await a.shot('6-materials-list');
}
async function cut() {
  const a = await open(); await a.tw(`S.set({ graphics: 'high' })`); await a.id('tab-build').click(); await a.id('tool-add-lumber').click(); await a.type('add-length', "4'"); await a.id('add-place').click();
  await a.tw(`const c = Object.values(S.project.components)[0]; S.select([c.id]); vp.fit([c.id])`);
  await a.id('tab-cut').click(); await a.id('tool-cut-cross').click(); await a.type('cut-at', '30'); await a.type('cut-miter', '30');
  await a.shot('3-cutting-a-board');
}
/** A lesson, reached the way Resume reaches it. `at` counts from 0. */
async function lesson(at) {
  const a = await open(); await a.tw(`S.set({ graphics: 'high' })`);
  await a.page.evaluate((step) => window.__timberwright.useTutor.setState({ screen: 'browser', last: 'pool-walkway', progress: { 'pool-walkway': { step, completed: false, results: {} } } }), at);
  await a.id('lesson-pool-walkway-resume').click(); await a.id('tut-card').waitFor(); await a.page.waitForTimeout(300);
  await a.page.waitForFunction(() => !window.__timberwright.useTutor.getState().busy, null, { timeout: 40000 });
  await a.page.waitForFunction(() => !window.__timberwright.useApp.getState().toasts.length, null, { timeout: 15000 });
  return a;
}
async function lessons() {
  const [a, b] = await Promise.all([lesson(5), lesson(13)]);
  await a.id('tab-layout').click(); await a.id('tool-ref-radial').click(); await a.shot('4-lesson');
  await b.id('tab-modify').click(); await b.id('tool-linear-array').click(); await b.tw(`S.select([])`); await b.shot('5-help-when-stuck');
}
await Promise.all([deck(), cut(), lessons()]);
await browser.close();
