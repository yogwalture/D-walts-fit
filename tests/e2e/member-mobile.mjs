/**
 * The member app on a phone, and whether a tap does anything.
 *
 * The bar listed five tabs and laid them out in four columns, so Payments
 * wrapped to a second row on every phone that ever opened it. And with no
 * loading state anywhere, a tap left the old page on screen for the best
 * part of a second with nothing acknowledging it — which is what "very
 * slow" turns out to mean most of the time.
 *
 * This measures both: the bar's geometry, and the gap between the tap and
 * the first thing that changes on screen.
 *
 *   BASE_URL=http://127.0.0.1:3230 node tests/e2e/member-mobile.mjs
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const resolvePlaywright = () => {
  for (const c of ['playwright', '/opt/npm-tools/node_modules/playwright', 'playwright-core']) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error('Playwright is not installed.');
};
const { chromium } = resolvePlaywright();

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3230';
const stamp = Date.now();
const gym = {
  name: `Member Shot ${stamp}`,
  owner: 'Sachin Kale',
  email: `memshot.${stamp}@example.com`,
  phone: `96${String(stamp).slice(-8)}`,
  password: 'correct horse battery staple 47',
};
const member = { first: 'Meera', last: 'Joshi', phone: `9825${String(stamp).slice(-6)}` };
const ip = `203.0.113.${(stamp % 150) + 60}`;

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  extraHTTPHeaders: { 'x-forwarded-for': `10.0.0.1, ${ip}` },
});
const page = await context.newPage();

const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('response', (r) => {
  if (r.status() >= 400 && !/favicon|icon\.svg|apple-icon/.test(r.url())) {
    problems.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`);
  }
});
const check = (label, ok, detail = '') => {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) problems.push(label);
};
const section = (n) => console.log(`\n${n}`);

// ------------------------------------------------------ a gym and a member ---
section('Setting up');
await page.goto(`${BASE}/register-gym`, { waitUntil: 'domcontentloaded' });
await page.fill('#gymName', gym.name);
await page.fill('#ownerName', gym.owner);
await page.fill('#email', gym.email);
await page.fill('#phone', gym.phone);
await page.fill('#password', gym.password);
await page.check('input[name="planKey"][value="PROFESSIONAL"]');
const terms = page.locator('input[type="checkbox"]:not([name="planKey"])').first();
if (await terms.count()) await terms.check();
await page.click('button[type="submit"]');
await page.waitForURL(/\/dashboard/, { timeout: 60_000 });

await page.goto(`${BASE}/members/new`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');
await page.waitForTimeout(500);
await page.fill('#field-firstName', member.first);
await page.fill('#field-lastName', member.last);
await page.fill('#field-phone', member.phone);
await page.click('button[type="submit"]');
await page.waitForURL(/\/members\/[0-9a-f-]{36}/, { timeout: 30_000 });
check('a gym and a member exist', true);

/** The bar's real shape on screen: rows, heights, icon count. */
async function barGeometry(selector) {
  return page.evaluate((sel) => {
    const bar = document.querySelector(sel);
    if (!bar) return null;
    const items = [...bar.querySelectorAll('li')];
    const tops = new Set(items.map((i) => Math.round(i.getBoundingClientRect().top)));
    const heights = items.map((i) => Math.round(i.getBoundingClientRect().height));
    return {
      items: items.length,
      rows: tops.size,
      height: Math.round(bar.getBoundingClientRect().height),
      shortest: heights.length ? Math.min(...heights) : 0,
      icons: bar.querySelectorAll('svg').length,
    };
  }, selector);
}

// ------------------------------------------------- the staff bar, mid-tap ---
section('A tap on the staff app does something at once');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#mobile-nav', { timeout: 20_000 });

/**
 * Time from the tap to the first visible change.
 *
 * Measured by watching the DOM rather than waiting for the page: the whole
 * point is that something happens long before the server answers.
 */
async function timeToFeedback(selector) {
  return page.evaluate(async (sel) => {
    const link = document.querySelector(sel);
    if (!link) return null;
    const started = window.performance.now();
    let seen = null;
    const observer = new window.MutationObserver(() => {
      if (seen === null) seen = window.performance.now() - started;
    });
    observer.observe(document.body, { subtree: true, attributes: true, childList: true });
    link.click();
    await new Promise((r) => setTimeout(r, 900));
    observer.disconnect();
    return seen === null ? null : Math.round(seen);
  }, selector);
}

const feedback = await timeToFeedback('#mobile-nav a[href="/members"]');
check(
  'the screen reacts to a tap within 150ms',
  feedback !== null && feedback < 150,
  feedback === null ? 'nothing changed at all' : `${feedback}ms`,
);
await page.waitForURL(/\/members/, { timeout: 20_000 });

// Geometry is the bug that shipped: five tabs, four columns, two rows.
section('The staff bar');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#mobile-nav');
const staffBar = await barGeometry('#mobile-nav');
check(
  'the staff bar is a single row',
  staffBar.rows === 1,
  `${staffBar.items} tabs, ${staffBar.rows} row, ${staffBar.height}px tall`,
);

// --------------------------------------------------------- the member app ---
section('The member app at 390px');

/**
 * The gym's slug, read from the database the registration just wrote to.
 *
 * It is generated server-side and may carry a suffix for uniqueness, so
 * guessing it by slugifying the name would be a test that passes until it
 * silently does not.
 */
const jobsUrl = execFileSync('bash', [
  '-c',
  `grep -m1 '^JOBS_DATABASE_URL=' ${process.cwd()}/.env | cut -d= -f2- | tr -d '"' | sed 's/?schema=public//'`,
], { encoding: 'utf8' }).trim();

const gymSlug = execFileSync('psql', [jobsUrl, '-t', '-A', '-c',
  `select slug from organizations where name = '${gym.name}' limit 1;`,
], { encoding: 'utf8' }).trim();
check('the gym has a slug', gymSlug.length > 0, gymSlug);

await page.goto(`${BASE}/member-login`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');
await page.fill('#gym', gymSlug);
await page.fill('#identifier', member.phone);
await page.click('button[type="submit"]');
await page.waitForSelector('#code', { timeout: 20_000 });

/**
 * The code, issued after the form has asked for its own.
 *
 * Each request supersedes the last, so this has to come second or the
 * form's request would invalidate it and the walk would fail on a code
 * that was perfectly real a moment earlier.
 */
const code = execFileSync('npx', ['tsx', 'tests/support/member-code.ts', member.phone, gymSlug], {
  cwd: process.cwd(),
  encoding: 'utf8',
}).trim().split('\n').pop();
await page.fill('#code', code);
await page.click('button[type="submit"]');
await page.waitForTimeout(4000);
if (!/\/my/.test(page.url())) {
  const shown = await page.locator('body').innerText();
  console.log(`  (after the code: ${page.url()})`);
  console.log(`  (page said: ${shown.replace(/\s+/g, ' ').slice(0, 220)})`);
}
check('a member can sign in on their phone', /\/my/.test(page.url()), page.url());

const memberBar = await barGeometry('#member-nav');
check(
  'the member bar is a single row, not two',
  memberBar.rows === 1,
  `${memberBar.items} tabs, ${memberBar.rows} row, ${memberBar.height}px tall`,
);
check(
  'every member tab is at least 44px tall',
  memberBar.shortest >= 44,
  `shortest ${memberBar.shortest}px`,
);
check('the member bar has icons', memberBar.icons === memberBar.items, `${memberBar.icons} icons`);

const memberFeedback = await timeToFeedback('#member-nav a[href="/my/visits"]');
check(
  'a member tap reacts within 150ms',
  memberFeedback !== null && memberFeedback < 150,
  memberFeedback === null ? 'nothing changed at all' : `${memberFeedback}ms`,
);
await page.waitForURL(/\/my\/visits/, { timeout: 20_000 });
check('the tapped tab is marked current', (await page.locator('#member-nav a[href="/my/visits"][aria-current="page"]').count()) === 1);

// Every member tab must land somewhere real.
await page.goto(`${BASE}/my`, { waitUntil: 'domcontentloaded' });
const memberTabs = await page.$$eval('#member-nav a[href]', (els) =>
  els.map((el) => ({ href: el.getAttribute('href'), label: el.textContent.trim() })),
);
let memberDead = 0;
for (const tab of memberTabs) {
  const response = await page.goto(`${BASE}${tab.href}`, { waitUntil: 'domcontentloaded' });
  const ok = (response?.status() ?? 0) < 400 && (await page.locator('h1').count()) > 0;
  if (!ok) memberDead += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${tab.label} → ${tab.href}`);
}
check('every member tab lands on a real page', memberDead === 0, `${memberTabs.length - memberDead}/${memberTabs.length}`);

await page.goto(`${BASE}/my`, { waitUntil: 'domcontentloaded' });
await page.screenshot({ path: '/tmp/member-home.png', fullPage: true });

// --------------------------------------------------------------- verdict ---
await page.screenshot({ path: '/tmp/member-check.png', fullPage: true });
await browser.close();
console.log('');
if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exit(1);
}
console.log('Tap feedback and bar geometry both check out at 390px.');
