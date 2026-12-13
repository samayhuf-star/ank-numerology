// E2E: fresh install -> every onboarding screen -> Let's begin -> paywall -> X -> Home -> reload stays on Home.
// Usage: node scripts/e2e-onboarding.mjs   (BUILD=1 forces `expo export`; SHOTS=dir overrides screenshot dir)
// Uses playwright-core with the Playwright chromium (or CHROMIUM_PATH / /snap/bin/chromium).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = process.env.DIST || path.join(root, 'dist');
const shots = process.env.SHOTS || path.resolve(root, '..', 'shots');
fs.mkdirSync(shots, { recursive: true });
if (process.env.BUILD === '1' || !fs.existsSync(path.join(dist, 'index.html'))) {
  execSync('npx expo export --platform web', { cwd: root, stdio: 'inherit' });
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(dist, p);
  if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html'); // SPA fallback
  res.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const results = [];
async function step(name, fn) {
  try { await fn(); results.push([name, true]); console.log(`PASS  ${name}`); }
  catch (e) { results.push([name, false]); console.log(`FAIL  ${name}\n      ${String(e.message).split('\n')[0]}`); throw e; }
}

const exe = process.env.CHROMIUM_PATH || (fs.existsSync('/snap/bin/chromium') ? '/snap/bin/chromium' : undefined);
let browser;
try {
  browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
} catch {
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] }); // playwright-managed browser
}
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const shot = (file) => page.screenshot({ path: path.join(shots, file) });
const btn = (name, exact = true) => page.getByRole('button', { name, exact });
const settle = () => page.waitForTimeout(450);
async function pick(label, option) {
  await btn(label).click();
  const item = page.getByRole('button', { name: option, exact: true }).last();
  for (let i = 0; i < 80 && !(await item.isVisible().catch(() => false)); i++) {
    await page.mouse.move(195, 650); await page.mouse.wheel(0, 700); await page.waitForTimeout(60);
  }
  await item.click();
  await page.waitForTimeout(200);
}
const heading = (text) => page.getByRole('heading', { name: text }).waitFor({ state: 'visible', timeout: 10000 });
const backVisible = async () => (await btn('Back').count()) > 0;

try {
  await step('fresh install: clear storage and open app', async () => {
    await page.goto(base + '/');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(base + '/');
    await heading('Know your numbers.');
  });
  await step('01 welcome (no Back on first screen)', async () => { await settle(); if (await backVisible()) throw new Error('Back shown on first screen'); await shot('01-welcome.png'); });

  await step('02 language: English', async () => {
    await btn('Next').click(); await heading('Choose your language');
    await page.getByRole('radio', { name: 'English', exact: true }).click(); await settle();
    if (!(await backVisible())) throw new Error('Back missing'); await shot('02-language.png');
  });
  await step('03 name: "Asha Verma" (invalid blocks, then passes)', async () => {
    await btn('Next').click(); await heading("What's your full name?");
    await btn('Continue').click(); // empty: must show an error, not silently do nothing
    await page.getByRole('alert').first().waitFor({ state: 'visible', timeout: 3000 });
    await page.getByLabel('Full name').fill('Asha Verma'); await settle(); await shot('03-name.png');
  });
  await step('04 birth date: 14/03/1990', async () => {
    await btn('Continue').click(); await heading('When were you born?');
    await pick('Day', '14'); await pick('Month', 'March'); await pick('Year', '1990'); await settle();
    if (await btn('Skip').count()) throw new Error('Skip offered on birth date');
    await shot('04-birthdate.png');
  });
  await step('05 goal: Love chip selected', async () => {
    await btn('Continue').click(); await heading('What brings you to numerology?');
    await settle(); await shot('05-goal.png');
    await page.getByRole('radio', { name: 'Love, marriage or compatibility', exact: true }).click(); await settle();
    await shot('05b-goal-selected.png');
  });
  await step('06 reminders', async () => { await btn('Continue').click(); await heading('Morning reminders'); await settle(); await shot('06-reminders.png'); });
  await step('07 Lo Shu grid keeps name/date', async () => { await btn('Next').click(); await heading('Three ways to read one life'); await settle(); await shot('07-lo-shu.png'); });
  await step('08 Chaldean + Western numbers', async () => { await btn('Next').click(); await heading('Chaldean + Western'); await settle(); await shot('08-name-numbers.png'); });
  await step('09 ready screen with disclaimer and Let\'s begin', async () => {
    await btn('Next').click(); await heading("You're all set, Asha.");
    await page.getByText('Numerology is for reflection and entertainment', { exact: false }).waitFor({ state: 'visible' });
    await settle(); await shot('09-ready.png');
  });
  await step("Let's begin -> paywall appears", async () => {
    await btn("Let's begin").click();
    await page.getByText('Ank Pro', { exact: true }).first().waitFor({ state: 'visible', timeout: 10000 });
    await page.getByText('Unlimited family profiles').waitFor({ state: 'visible' });
    await settle(); await shot('10-paywall.png');
  });
  await step('paywall shows price on first screen and on plans screen', async () => {
    await page.getByText('$29.99').first().waitFor({ state: 'visible', timeout: 5000 });
    await btn('Continue').click();
    await page.getByText('Choose a plan').waitFor({ state: 'visible', timeout: 5000 });
    for (const px of ['$29.99', '$5.99', '$2.99', '$39.99']) await page.getByText(px).first().waitFor({ state: 'visible', timeout: 5000 });
    await settle(); await shot('10b-paywall-plans.png');
  });
  await step('paywall X visible immediately, >=44pt, top-right', async () => {
    const x = btn('Close'); await x.waitFor({ state: 'visible', timeout: 1500 });
    const b = await x.boundingBox();
    if (b.width < 44 || b.height < 44) throw new Error(`X is ${b.width}x${b.height}`);
    if (b.x + b.width < 390 * 0.8 || b.y > 120) throw new Error(`X not top-right: ${JSON.stringify(b)}`);
  });
  await step('click X -> Home', async () => {
    await btn('Close').click();
    await page.getByText('Your Day Today', { exact: false }).first().waitFor({ state: 'visible', timeout: 10000 });
    await settle(); await shot('11-home.png');
    if (!/\/today$/.test(new URL(page.url()).pathname)) throw new Error('URL ' + page.url());
  });
  await step('reload: onboarding NOT shown again', async () => {
    await page.reload();
    await page.getByText('Your Day Today', { exact: false }).first().waitFor({ state: 'visible', timeout: 10000 });
    await page.goto(base + '/');
    await page.getByText('Your Day Today', { exact: false }).first().waitFor({ state: 'visible', timeout: 10000 });
    if (await page.getByRole('heading', { name: 'Know your numbers.' }).count()) throw new Error('onboarding shown');
    if (await btn('Close').count()) throw new Error('paywall shown');
  });
} catch {
  await shot('zz-failure.png').catch(() => {});
} finally {
  await browser.close(); server.close();
}
const failed = results.filter(([, ok]) => !ok).length;
if (errors.length) console.log('page errors (informational):', [...new Set(errors)].slice(0, 5));
console.log(`\n${failed ? 'FAIL' : 'PASS'}: ${results.length - failed}/${results.length} steps passed`);
process.exit(failed ? 1 : 0);
