/**
 * Drives the built app in a real browser against a throwaway database.
 * Uses the Chrome or Edge already on this computer. Run with `npm run test:e2e`.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');
const dir = mkdtempSync(join(tmpdir(), 'mpho-e2e-'));
const port = 3900 + Math.floor(Math.random() * 90);
const base = `http://localhost:${port}`;
// Empty credentials keep the run on the built-in library: no network, no cost.
const env = { ...process.env, PORT: String(port), MPHO_DB: join(dir, 'test.db'), ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', MPHO_AI: '' };
const launchServer = (signIn = 'on') => spawn(process.execPath, ['server/index.ts', '--production'], { cwd: root, env: { ...env, MPHO_SIGN_IN: signIn }, stdio: ['ignore', 'inherit', 'inherit'] });
let server = launchServer();

const problems: string[] = [];
let passed = 0;
async function step(name: string, work: () => Promise<void>) {
  try {
    await work();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (e) {
    console.log(`  FAIL  ${name}`);
    throw e;
  }
}
async function ready() {
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/api/me`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('The server did not start.');
}
async function openBrowser(): Promise<Browser> {
  for (const channel of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel }); } catch { /* Try the next one. */ }
  }
  throw new Error('Chrome or Edge is needed for this test.');
}
/** Errors the test provokes on purpose (a refused duplicate, a taken name) are network 4xx lines, not page faults. */
function watch(page: Page, who: string) {
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (4\d\d|503)/.test(m.text())) problems.push(`${who}: ${m.text()}`); });
}
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const sees = (p: Page, text: string | RegExp) => p.getByText(text).first().waitFor({ timeout: 8000 });
const dialog = (p: Page) => p.locator('dialog[open]').last();
const submit = async (p: Page, name: string) => {
  const count = await p.locator('dialog[open]').count();
  await dialog(p).getByRole('button', { name, exact: true }).click();
  await p.waitForFunction((n) => document.querySelectorAll('dialog[open]').length < n, count);
};
const figure = (p: Page, label: string) => p.locator('.figures .well').filter({ hasText: label }).locator('strong').innerText();
const digits = (t: string) => Number(t.replace(/[^\d,.]/g, '').replace(/[,.]00$/, '').replace(/[,.]/g, ''));

async function register(p: Page, name: string) {
  await p.getByLabel('Your name').fill(name);
  await p.getByLabel('Email').fill(`${name.toLowerCase()}@example.test`);
  await p.getByLabel('Password').fill('a-long-password');
  await button(p, 'Create my planner').click();
}

let browser: Browser | undefined;
try {
  await ready();
  browser = await openBrowser();
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 900 }, reducedMotion: 'reduce' });
  ctx.setDefaultTimeout(12_000);
  const p = await ctx.newPage();
  watch(p, 'Amara');

  await step('a visitor is asked to sign in, and mistakes are explained', async () => {
    await p.goto(`${base}/shopping`);
    await p.waitForURL(/\/welcome\?next=/);
    await button(p, 'Create my planner').click();
    await sees(p, 'Use at least 8 characters.');
  });
  await step('an account can be created and leads back to the page asked for', async () => {
    await register(p, 'Amara');
    await p.waitForURL(`${base}/shopping`);
    await sees(p, 'An empty bag');
  });

  await step('a recipient can be added and edited', async () => {
    await p.goto(`${base}/recipients`);
    await button(p, 'Add a person').first().click();
    await dialog(p).getByRole('button', { name: 'Add to journal' }).click();
    await sees(p, /is needed/);
    await dialog(p).getByLabel('Name', { exact: true }).fill('Nandi');
    const tags = dialog(p).getByLabel('Interests and hobbies');
    for (const t of ['Reading', 'Baking']) { await tags.fill(t); await tags.press('Enter'); }
    await dialog(p).getByLabel('Budget for them').fill('800');
    await submit(p, 'Add to journal');
    await p.waitForURL(/recipients\/.+/);
    await button(p, 'Edit profile').click();
    await dialog(p).getByLabel('Relationship').selectOption('Sister');
    await submit(p, 'Save changes');
    await sees(p, /Sister/);
  });
  await step('a memory can be saved and turned into a gift idea', async () => {
    await button(p, 'Save a memory').click();
    await dialog(p).getByLabel('What did you notice?').fill('She mentioned wanting a Kindle.');
    await dialog(p).locator('button[type=submit]').click();
    await sees(p, 'She mentioned wanting a Kindle.');
    await button(p, 'Make it a gift').click();
    assert.match(await dialog(p).getByLabel('Gift', { exact: true }).inputValue(), /Kindle/i);
    await dialog(p).locator('button[type=submit]').click();
    await sees(p, /Became:/);
  });

  let first = '';
  await step('ideas are generated with a reason, and can be added, saved and turned down', async () => {
    await p.getByRole('link', { name: 'Find gift ideas' }).click();
    await button(p, 'Find ideas').click();
    await p.locator('.idea').first().waitFor();
    await sees(p, 'From MPHO’s gift library');
    assert.ok(await p.locator('.idea .why').count() >= 3);
    const names = p.locator('.idea h3');
    first = await names.first().innerText();
    await p.locator('.idea').first().getByRole('button', { name: 'Add to list' }).click();
    await p.locator('.idea h3', { hasText: first }).waitFor({ state: 'detached' });
    const second = await names.first().innerText();
    await p.locator('.idea').first().getByRole('button', { name: 'Save', exact: true }).click();
    await p.locator('.line', { hasText: second }).waitFor();
    const third = await names.first().innerText();
    await p.locator('.idea').first().getByRole('button', { name: /^Not for/ }).click();
    await sees(p, /you turned down for Nandi/);
    const before = await names.allInnerTexts();
    await button(p, 'Show me more').click();
    await p.waitForFunction((old) => !document.querySelector('[aria-busy=true]') && document.querySelector('.idea h3') && !old.includes(document.querySelector('.idea h3')!.textContent!), before);
    assert.ok(!(await names.allInnerTexts()).some((n) => [first, second, third].includes(n)), 'nothing shown before comes back');
  });

  await step('gifts can be added by hand and bought, and the budget adds up', async () => {
    await p.goto(`${base}/shopping`);
    await p.locator('.shop', { hasText: first }).getByRole('button', { name: /^Remove/ }).click();
    await submit(p, 'Remove');
    await sees(p, 'An empty bag');
    for (const [name, price] of [['Linen apron', '300'], ['Cake stand', '450']] as const) {
      await button(p, 'Add a gift').first().click();
      await dialog(p).getByLabel('Gift', { exact: true }).fill(name);
      await dialog(p).getByLabel('For', { exact: true }).selectOption({ label: 'Nandi' });
      await dialog(p).getByLabel('Estimated price').fill(price);
      const submitButton = dialog(p).locator('button[type=submit]');
      await submitButton.click();
      await p.locator('.shop', { hasText: name }).waitFor();
    }
    await button(p, 'Set budgets').click();
    await dialog(p).getByLabel('Whole holiday').fill('1000');
    await submit(p, 'Save budgets');
    assert.equal(digits(await figure(p, 'Estimated')), 750);
    await p.locator('.shop', { hasText: 'Linen apron' }).getByRole('button', { name: 'Bought it' }).click();
    await dialog(p).getByLabel('What did it cost?').fill('349,50');
    await dialog(p).locator('button[type=submit]').click();
    await p.locator('.shop', { hasText: 'Linen apron' }).waitFor({ state: 'detached' });
    assert.match(await figure(p, 'Paid so far'), /349[.,]50/);
    assert.match(await figure(p, 'Left to spend'), /650[.,]50/);
    assert.match(await figure(p, 'Paid vs estimate'), /49[.,]50 more/);
  });
  await step('going over a person’s budget gives a warning', async () => {
    await p.locator('.shop', { hasText: 'Cake stand' }).getByRole('button', { name: /^Edit/ }).click();
    await dialog(p).getByLabel('Estimated price').fill('600');
    await dialog(p).locator('button[type=submit]').click();
    await p.locator('#budget .notice', { hasText: 'Nandi' }).waitFor();
  });
  await step('search and filters narrow the list', async () => {
    await p.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^All/ }).click();
    await p.locator('.toolbar input').fill('apron');
    await p.locator('.shop', { hasText: 'Cake stand' }).waitFor({ state: 'detached' });
    assert.equal(await p.locator('.shop').count(), 1);
  });

  await step('a gift is prepared step by step until it is ready', async () => {
    await p.goto(`${base}/preparation`);
    const card = p.locator('.prep', { hasText: 'Linen apron' });
    assert.equal(await card.getByRole('checkbox', { name: 'Purchased' }).getAttribute('aria-checked'), 'true');
    await card.getByRole('button', { name: 'Notes' }).click();
    await dialog(p).getByLabel('Card message').fill('For all the Sunday cakes.');
    await submit(p, 'Save notes');
    await card.getByText('For all the Sunday cakes.').waitFor();
    const boxes = card.getByRole('checkbox');
    for (let i = 0; i < 6; i++) {
      if (i === 5 || !(await card.count())) break;
      const box = boxes.nth(i);
      if ((await box.getAttribute('aria-checked')) !== 'true') await box.click();
      await p.waitForTimeout(200);
    }
    await sees(p, '1 ready to give');
  });
  await step('a refresh and a server restart keep everything', async () => {
    const gone = new Promise((r) => server.once('exit', r));
    server.kill();
    await gone;
    server = launchServer();
    await ready();
    await p.goto(`${base}/preparation`);
    await sees(p, '1 ready to give');
    await p.goto(`${base}/`);
    await sees(p, 'Linen apron');
    await p.goto(`${base}/recipients`);
    await sees(p, 'She mentioned wanting a Kindle.');
  });

  // --- Secret Santa
  let invite = '';
  const visited: string[] = [];
  await step('names are drawn with a pair kept apart', async () => {
    await p.goto(`${base}/secret-santa`);
    await button(p, 'Start a group').first().click();
    await dialog(p).getByLabel('Group name').fill('Office');
    const who = dialog(p).getByLabel('Who is taking part?');
    for (const n of ['Ben', 'Cleo', 'Dan']) { await who.fill(n); await who.press('Enter'); }
    await dialog(p).locator('button[type=submit]').click();
    await p.waitForURL(/secret-santa\/.+/);
    visited.push(new URL(p.url()).pathname);
    await p.getByLabel('First person').selectOption({ label: 'Amara' });
    await p.getByLabel('Second person').selectOption({ label: 'Ben' });
    await button(p, 'Keep these two apart').click();
    await sees(p, 'Amara and Ben');
    await button(p, 'Draw the names').click();
    await p.getByRole('link', { name: 'See who I got' }).waitFor();
    invite = await p.getByLabel('Secret Santa invite link').inputValue();
  });
  await step('each person sees only their own match, and nobody draws themselves', async () => {
    const pairs = new Map<string, string>();
    await p.getByRole('link', { name: 'See who I got' }).click();
    await button(p, 'Pull a name').click();
    pairs.set('Amara', await p.locator('.slip strong').innerText());
    for (const name of ['Ben', 'Cleo', 'Dan']) {
      const guestCtx = await browser!.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
      const guest = await guestCtx.newPage();
      watch(guest, name);
      await guest.goto(invite);
      assert.ok(await guest.locator('.pick button', { hasText: 'Amara' }).isDisabled(), 'a taken name cannot be picked');
      await guest.locator('.pick button', { hasText: name }).click();
      await dialog(guest).getByRole('button', { name: 'Yes, that’s me' }).click();
      await button(guest, 'Pull a name').click();
      pairs.set(name, await guest.locator('.slip strong').innerText());
      await guestCtx.close();
    }
    assert.equal(new Set(pairs.values()).size, 4, 'everyone is drawn once');
    for (const [a, b] of pairs) assert.notEqual(a, b);
    assert.notEqual(pairs.get('Amara'), 'Ben');
    assert.notEqual(pairs.get('Ben'), 'Amara');
  });

  // --- Shared planning, with a second account
  const ctx2 = await browser.newContext({ viewport: { width: 1380, height: 900 }, reducedMotion: 'reduce' });
  ctx2.setDefaultTimeout(12_000);
  const q = await ctx2.newPage();
  watch(q, 'Bongani');
  await step('a shared group warns about the same gift twice', async () => {
    await p.goto(`${base}/shared`);
    await button(p, 'Start a group').first().click();
    await dialog(p).getByLabel('Group name').fill('Siblings');
    await dialog(p).locator('button[type=submit]').click();
    await p.waitForURL(/shared\/.+/);
    visited.push(new URL(p.url()).pathname);
    await button(p, 'Share a person').first().click();
    await dialog(p).getByLabel('Who?').selectOption({ label: 'Nandi' });
    await submit(p, 'Share');
    const list = async (name: string) => {
      await button(p, 'List a gift for Nandi').click();
      await dialog(p).getByLabel('Gift', { exact: true }).fill(name);
      await dialog(p).getByRole('button', { name: 'List it' }).click();
    };
    await list('Kindle e-reader');
    await p.locator('.item', { hasText: 'Kindle' }).waitFor();
    await list('E-reader (Kindle)');
    await sees(p, 'Is this the same gift?');
    await dialog(p).getByRole('button', { name: 'Cancel' }).click();
    await dialog(p).getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await p.locator('.item').count(), 1);
  });
  await step('someone else joins by link, claims the gift, and the first person sees it live', async () => {
    await q.goto(await p.getByLabel('Planning group invite link').inputValue());
    await q.getByRole('link', { name: 'Create an account to join' }).click();
    await register(q, 'Bongani');
    await button(q, 'Join as Bongani').click();
    await button(q, 'I’ll buy it').click();
    await sees(q, 'You are buying');
    await sees(p, 'Bongani is buying');
    assert.equal(await button(p, 'I’ll buy it').count(), 0, 'a claimed gift cannot be claimed again');
    await q.goto(`${base}/shopping`);
    await q.locator('.shop', { hasText: 'Kindle e-reader' }).getByRole('button', { name: 'Bought it' }).click();
    await dialog(q).locator('button[type=submit]').click();
    await sees(p, 'Bongani bought it');
    assert.ok(!(await q.content()).includes('She mentioned wanting a Kindle'), 'memories stay private');
  });
  await step('comments reach the other person', async () => {
    await p.getByLabel('Message the group').fill('Thank you for getting that one!');
    await button(p, 'Send').click();
    await q.goto(p.url());
    await sees(q, 'Thank you for getting that one!');
  });

  await step('settings change the look and the currency, and stay changed', async () => {
    await p.goto(`${base}/settings`);
    await p.getByRole('radio', { name: 'Evening' }).click();
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'evening');
    await p.getByLabel('Currency').selectOption('USD');
    await submit(p, 'Switch');
    await sees(p, /shown in USD/);
    await p.goto(`${base}/shopping`);
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'evening');
    assert.match(await figure(p, 'Paid so far'), /\$349\.50/);
  });
  await step('a look applies at once, even when saving is slow, and goes back when it fails', async () => {
    await p.goto(`${base}/settings`);
    const look = () => p.evaluate(() => document.documentElement.dataset.theme);
    await p.route('**/api/me/settings', async (route) => { await new Promise((r) => setTimeout(r, 2500)); await route.continue(); });
    await p.getByRole('radio', { name: 'Daylight' }).click();
    await p.waitForTimeout(300);
    assert.equal(await look(), 'light');
    await sees(p, 'Daylight it is');
    await p.unroute('**/api/me/settings');
    await p.route('**/api/me/settings', (route) => route.fulfill({ status: 503, json: { error: 'Saving failed.' } }));
    await p.getByRole('radio', { name: 'Evening' }).click();
    await sees(p, 'Saving failed.');
    assert.equal(await look(), 'light');
    await p.unroute('**/api/me/settings');
    await p.getByRole('radio', { name: 'Evening' }).click();
    await sees(p, 'Evening it is');
    await p.reload({ waitUntil: 'commit' });
    await p.waitForFunction(() => document.documentElement.dataset.theme === 'evening');
    // The phone's or computer's own setting decides when the look follows the device.
    await p.getByRole('radio', { name: 'Match my device' }).click();
    for (const scheme of ['light', 'dark'] as const) {
      await p.emulateMedia({ colorScheme: scheme });
      await p.waitForFunction((t) => document.documentElement.dataset.theme === t, scheme === 'dark' ? 'evening' : 'light');
    }
    await p.getByRole('radio', { name: 'Evening' }).click();
  });
  await step('no page scrolls sideways on a phone, a tablet or a desktop', async () => {
    for (const [width, height] of [[360, 740], [820, 1100], [1100, 800], [1440, 900]] as const) {
      await p.setViewportSize({ width, height });
      for (const path of ['/', '/recipients', '/ideas', '/shopping', '/preparation', '/secret-santa', '/shared', '/settings', ...visited]) {
        await p.goto(base + path);
        await p.locator('main').waitFor();
        await p.waitForFunction(() => !document.querySelector('.skel'));
        const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(over <= 0, `${path} at ${width}px is ${over}px too wide`);
      }
    }
  });
  await step('the phone dock reaches every page', async () => {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`${base}/`);
    const dock = p.locator('.dock');
    await dock.getByRole('link', { name: 'Shopping' }).click();
    await p.waitForURL(/shopping/);
    await dock.getByRole('button', { name: /more/i }).click();
    await p.getByRole('link', { name: 'Secret Santa' }).last().click();
    await p.waitForURL(/secret-santa/);
  });
  await step('with sign-in off, a new visitor lands in the sample planner and stays there', async () => {
    await ctx.close();
    await ctx2.close();
    const gone = new Promise((r) => server.once('exit', r));
    server.kill();
    await gone;
    server = launchServer('off');
    await ready();
    const ctx3 = await browser!.newContext({ viewport: { width: 1380, height: 900 }, reducedMotion: 'reduce' });
    ctx3.setDefaultTimeout(12_000);
    const v = await ctx3.newPage();
    watch(v, 'Visitor');
    await v.goto(`${base}/recipients`);
    await sees(v, 'Gogo Nomsa');
    assert.equal(new URL(v.url()).pathname, '/recipients');
    await button(v, 'Your account').click();
    assert.equal(await button(v, 'Sign out').count(), 0);
    await v.goto(`${base}/settings`);
    await v.getByLabel('Name', { exact: true }).fill('Palesa');
    await button(v, 'Save profile').click();
    await sees(v, 'Hi, Palesa!');
    await v.reload();
    await sees(v, 'Hi, Palesa!');
    await v.goto(`${base}/welcome`);
    await v.waitForURL(`${base}/`);
    await sees(v, /Palesa!/);
    await v.goto(`${base}/settings`);
    await button(v, 'Start over with sample data').click();
    await dialog(v).getByRole('button', { name: 'Start over', exact: true }).click();
    await sees(v, 'Hi, Naledi!');
    await ctx3.close();
  });
  assert.deepEqual(problems, [], 'the browser reported errors');
  console.log(`\n${passed} steps passed, no errors in the browser.`);
} catch (e) {
  console.error(e);
  if (problems.length) console.error('Browser errors:', problems);
  process.exitCode = 1;
} finally {
  await browser?.close();
  const gone = new Promise((r) => server.once('exit', r));
  if (server.exitCode === null && server.kill()) await gone;
  rmSync(dir, { recursive: true, force: true });
}
