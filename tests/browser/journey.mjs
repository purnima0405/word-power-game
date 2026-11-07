/**
 * Browser regression: plays sessions end to end in a headless browser, like a
 * (careless) learner — it proves every screen works, not that scores are good.
 *
 * Usage:
 *   node tests/browser/journey.mjs <outDir> <sessions> [--shots] [--precomplete N]
 *     <sessions>  "1-47", "6,7,8" or "29-47"
 *     --precomplete N  mark Sessions 1..N complete first (resume a long run)
 *   env: APP_URL (default http://localhost:5199), CHROMIUM (path to a Chromium binary)
 *
 * Needs `playwright-core` available (e.g. `npm i --no-save playwright-core`); it is
 * deliberately not an app dependency.
 */
import { chromium } from 'playwright-core';
const [out, list, ...flags] = process.argv.slice(2);
const APP = (process.env.APP_URL ?? 'http://localhost:5199').replace(/\/$/, '');
// Accept "1-47", "6,7,8" and tolerate stray commas/spaces (a trailing comma once produced a phantom "Session 0").
const sessions = list
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean)
  .flatMap((p) => {
    const [a, b] = p.split('-').map(Number);
    return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a];
  })
  .filter((n) => Number.isInteger(n) && n >= 1);
const wantShots = flags.includes('--shots');
const pre = flags.includes('--precomplete') ? Number(flags[flags.indexOf('--precomplete') + 1]) : 0;
const exe =
  process.env.CHROMIUM ??
  process.env.HOME + '/Library/Caches/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-mac-arm64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: exe });
// Normal click first; if Playwright's stability check stalls, force it — and count it.
let forced = 0;
const patch = (proto) => {
  const orig = proto.click;
  proto.click = async function (opts = {}) {
    try { return await orig.call(this, { timeout: 3000, ...opts }); }
    catch (e) { if (!String(e.message).includes('Timeout')) throw e; forced++; return orig.call(this, { ...opts, force: true, timeout: 5000 }); }
  };
};
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
patch(Object.getPrototypeOf(page.locator('body')));
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// A brand-new learner is sent to the Welcome page once; the bot goes straight to the sessions.
await page.addInitScript(() => localStorage.setItem('wpme.welcomed.v1', '1'));
await page.goto(`${APP}/`);
if (pre) {
  await page.evaluate((n) => {
    const sessions = {};
    for (let i = 1; i <= n; i++) sessions['s' + String(i).padStart(2, '0')] = { completed: true, bestMastery: 90, plays: 1, lastResult: { kind: 'lesson', wordsLearned: 1, totalWords: 1, rootsUnderstood: 0, totalRoots: 0, meaning: { correct: 9, total: 10 }, practice: { correct: 9, total: 10 }, recall: { correct: 9, total: 10 }, challenge: { correct: 9, total: 10 }, mastery: 90, weakWordIds: [] } };
    localStorage.setItem('wpme.progress.v1', JSON.stringify({ version: 1, sessions, words: {}, runs: {} }));
  }, pre);
  await page.reload();
}
const btn = (name) => page.getByRole('button', { name, exact: true });
const shots = new Set();
const shot = async (name) => { if (wantShots && !shots.has(name)) { shots.add(name); await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}.png`, fullPage: true }); } };
const summary = [];
for (const n of sessions) {
  await page.goto(`${APP}/#/session/${n}`);
  await page.waitForTimeout(300);
  const counts = {};
  let ok = false;
  for (let i = 0; i < 1500; i++) {
    await page.waitForTimeout(15);
    try {
    if (page.url().includes('results')) { ok = true; break; }
    // The header's position label ("Word 4 of 10", "Root 2 of 5", "Question 3 of 10", "New topic").
    // Read it from the header text rather than CSS classes, so a redesign doesn't break the bot.
    const headerText = (await page.locator('header').first().innerText({ timeout: 500 }).catch(() => '')) || '';
    const label = (headerText.match(/(Word|Root|Question) \d+ of \d+|New topic|From the book|Introduction/) || [''])[0];
    const tag = (k) => { counts[k] = (counts[k] || 0) + 1; };
    if (await btn('Start session').count()) { await shot(`s${n}-intro`); await btn('Start session').click(); continue; }
    if (await btn('Start review').count()) { await shot(`s${n}-intro`); await btn('Start review').click(); continue; }
    if (await btn('Begin the challenge').count()) { await btn('Begin the challenge').click(); continue; }
    // End-of-part checkpoint (redesign): keep reading.
    const readOn = page.getByRole('button', { name: /^Read on/ });
    if (await readOn.count()) { tag('checkpoint'); await shot(`s${n}-checkpoint`); await readOn.click(); continue; }
    if (await btn('Reveal the word').count()) { tag('idea'); await btn('Reveal the word').click(); continue; }
    if (await btn('Got it').count()) { tag('word'); await shot(`s${n}-word`); await btn('Got it').click(); continue; }
    if (await btn("I've said them all").count()) { tag('pronounce'); await btn("I've said them all").click(); continue; }
    if (await btn("Show the book's answer").count()) { tag('teaser'); await btn("Show the book's answer").click(); await shot(`s${n}-teaser`); continue; }
    if (await btn('Yes, I had it').count() || await btn('Yes — finish').count()) { await page.getByRole('button', { name: /^Yes/ }).last().click(); continue; }
    const status = await page.getByRole('status').count();
    if (status) { await page.getByRole('button', { name: /^(Continue|Next|Finish)$/ }).first().click(); continue; }
    if (await btn('Continue').count()) {
      if (await page.getByText('Words built on').count()) { tag('family'); await page.locator('main ul li button').first().click(); await shot(`s${n}-family`); }
      else if (label === 'New topic') { tag('topic'); await shot(`s${n}-topic`); }
      else tag('banner');
      await btn('Continue').click(); continue;
    }
    if (await page.getByText('Tap a word, then its meaning.').count()) {
      tag('match'); await shot(`s${n}-match`);
      // Prefer the labelled lists (redesign); fall back to the original layout's columns.
      const labelled = await page.getByRole('list', { name: 'Words' }).count();
      const cols = page.locator('main .space-y-2\\.5');
      const lefts = labelled ? page.getByRole('list', { name: 'Words' }).getByRole('button') : cols.nth(0).locator('button');
      const rights = labelled ? page.getByRole('list', { name: 'Meanings' }).getByRole('button') : cols.nth(1).locator('button');
      const m = await lefts.count();
      for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
        if (await lefts.nth(a).isDisabled()) break;
        if (await rights.nth(b).isDisabled()) continue;
        await lefts.nth(a).click({ force: true }); await rights.nth(b).click({ force: true }); await page.waitForTimeout(450);
      }
      continue;
    }
    if (await page.locator('textarea').count()) { tag('type-meaning'); await page.locator('textarea').fill('x'); await btn('Check').click(); continue; }
    if (await btn('Show the word').count()) { tag('type-word'); await btn('Show the word').click(); continue; }
    const ynGroup = page.getByRole('group', { name: 'Your answer' }).getByRole('button');
    const yn = (await ynGroup.count()) ? ynGroup : page.locator('main .grid-cols-2 button.h-16');
    if (await yn.count()) { tag('yesno'); await shot(`s${n}-yesno`); await yn.first().click(); continue; }
    // Options are buttons in the "Answers" list; older builds marked each button role=listitem.
    const answers = page.getByRole('list', { name: 'Answers' }).getByRole('button');
    const opts = (await answers.count()) ? answers : page.locator('[role=listitem]');
    if (await opts.count()) { const v = label.startsWith('Root') ? 'root' : 'choice'; tag(v); await shot(`s${n}-${v}-${counts[v] > 3 ? 'x' : counts[v]}`); await opts.first().click(); continue; }
    const partsGroup = page.getByRole('group', { name: 'Word parts' }).getByRole('button');
    const grid = (await partsGroup.count()) ? partsGroup : page.locator('main .grid-cols-2 button');
    if (await grid.count()) { tag('build'); await shot(`s${n}-build`); await grid.first().click(); continue; }
    await page.screenshot({ path: `${out}/stuck-s${n}.png`, fullPage: true });
    console.log(`STUCK session ${n} at step ${i} label="${label}"`); break;
    } catch (err) {
      await page.screenshot({ path: `${out}/error-s${n}-${i}.png`, fullPage: true });
      console.log(`ERROR session ${n} step ${i}: ${String(err.message).slice(0, 900)}`);
      break;
    }
  }
  if (ok) { await page.waitForTimeout(300); await shot(`s${n}-results`); }
  summary.push(`S${n}: ${ok ? 'complete' : 'FAILED'} ${JSON.stringify(counts)}`);
  console.log(summary[summary.length - 1] + (forced ? `  [forced clicks so far: ${forced}]` : ''));
  if (!ok) break;
}
// persistence check: reload and read progress
await page.reload(); await page.waitForTimeout(300);
const done = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('wpme.progress.v1')).sessions).filter((k) => JSON.parse(localStorage.getItem('wpme.progress.v1')).sessions[k].completed).length);

console.log('completed after reload:', done, 'errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
