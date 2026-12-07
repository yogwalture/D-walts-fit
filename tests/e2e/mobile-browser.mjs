/**
 * The gym screens on a phone, in a real browser at 390px.
 *
 * The sidebar is `hidden lg:flex`. Below a laptop there was no navigation
 * at all, so whoever opened the dashboard on their phone could reach
 * nothing from it — every page rendered, every test passed, and the thing
 * was unusable on the device the front desk actually holds.
 *
 * This walks it the way a person would: lands on the dashboard, taps each
 * tab in the bottom bar, opens the full menu and follows every item in it,
 * and measures every target it meets. A button under 44px is reported by
 * name and size rather than left for somebody to discover with a thumb.
 *
 *   BASE_URL=http://127.0.0.1:3210 node tests/e2e/mobile-browser.mjs
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const resolvePlaywright = () => {
  for (const candidate of ['playwright', '/opt/npm-tools/node_modules/playwright', 'playwright-core']) {
    try {
      return require(candidate);
    } catch {
      // Try the next.
    }
  }
  throw new Error('Playwright is not installed.');
};
const { chromium } = resolvePlaywright();

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3210';
const stamp = Date.now();
const gym = {
  name: `Mobile Shot ${stamp}`,
  owner: 'Rohit Deshmukh',
  email: `mobshot.${stamp}@example.com`,
  phone: `98${String(stamp).slice(-8)}`,
  password: 'correct horse battery staple 47',
};
const ip = `203.0.113.${(stamp % 150) + 60}`;

const browser = await chromium.launch();
const context = await browser.newContext({
  // An iPhone 14, which is the narrow end of what a gym will hold.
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
const section = (name) => console.log(`\n${name}`);

/** Every tappable thing on screen that a thumb could not reliably hit. */
async function smallTargets() {
  return page.evaluate(() => {
    const MIN = 44;
    const out = [];
    const seen = new Set();
    for (const el of document.querySelectorAll('a[href], button, select, [role="tab"]')) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue; // not rendered
      const style = window.getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      // A link inside a paragraph of text is not a tap target to size.
      if (el.tagName === 'A' && el.closest('p') && box.height < 30) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .slice(0, 40);
      if (box.height < MIN && !seen.has(name)) {
        seen.add(name);
        out.push({ name, h: Math.round(box.height), w: Math.round(box.width) });
      }
    }
    return out;
  });
}

// ------------------------------------------------------------ a real gym ---
section('Setting up a gym with real records');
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
check('a gym can be registered from a phone', true);

// Two members, so the dashboard shows figures rather than the empty state.
for (const [first, last, phone] of [
  ['Asha', 'Patil', `9823${String(stamp).slice(-6)}`],
  ['Nikhil', 'Jadhav', `9824${String(stamp).slice(-6)}`],
]) {
  await page.goto(`${BASE}/members/new`, { waitUntil: 'domcontentloaded' });
  // The form hydrates and remounts; filling before that detaches the field.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await page.fill('#field-firstName', first);
  await page.fill('#field-lastName', last);
  await page.fill('#field-phone', phone);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/members\/[0-9a-f-]{36}/, { timeout: 30_000 });
}
check('members can be registered from a phone', true);

// ------------------------------------------------------------- dashboard ---
section('The dashboard at 390px');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#mobile-nav', { timeout: 20_000 });

check(
  'it is not the empty state',
  (await page.getByText('No members yet').count()) === 0,
);
check('the bottom bar is on screen', await page.locator('#mobile-nav').isVisible());

// The order a phone gets: act, then chase, then read.
const order = await page.evaluate(() => {
  const y = (sel) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().top + window.scrollY : null;
  };
  return {
    actions: y('nav[aria-label="Quick actions"]'),
    needs: y('section[aria-labelledby="needs-heading"]'),
    figures: y('dl'),
  };
});
check(
  'quick actions come before the figures on a phone',
  order.actions !== null && order.figures !== null && order.actions < order.figures,
  `actions ${order.actions}px, figures ${order.figures}px`,
);
check(
  'what needs chasing comes before the figures too',
  order.needs !== null && order.figures !== null && order.needs < order.figures,
  `needs ${order.needs}px`,
);

// Nothing may sit under the bar at the very bottom of the page.
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(400);
const clearance = await page.evaluate(() => {
  const bar = document.querySelector('#mobile-nav');
  const main = document.querySelector('main');
  if (!bar || !main) return null;
  const last = main.lastElementChild?.getBoundingClientRect();
  return last ? Math.round(bar.getBoundingClientRect().top - last.bottom) : null;
});
check(
  'the end of the page clears the bottom bar',
  clearance !== null && clearance >= 0,
  `${clearance}px of clearance`,
);
await page.screenshot({ path: '/tmp/mobile-dashboard.png', fullPage: true });

const tight = await smallTargets();
check(
  'every target on the dashboard is at least 44px tall',
  tight.length === 0,
  tight.map((t) => `${t.name} ${t.h}px`).join(', ') || 'all comfortable',
);

// ------------------------------------------------------- the bottom tabs ---
section('Every tab in the bottom bar');
const tabs = await page.$$eval('#mobile-nav a[href]', (els) =>
  els.map((el) => ({ href: el.getAttribute('href'), label: el.textContent.trim() })),
);
check('the bar carries the shortcuts', tabs.length >= 4, `${tabs.length} tabs`);

for (const tab of tabs) {
  await page.goto(`${BASE}${tab.href}`, { waitUntil: 'domcontentloaded' });
  const heading = await page.locator('h1').first().textContent().catch(() => null);
  const current = await page
    .locator(`#mobile-nav a[href="${tab.href}"][aria-current="page"]`)
    .count();
  check(
    `${tab.label} → ${tab.href}`,
    Boolean(heading) && current === 1,
    `“${(heading ?? 'no heading').trim().slice(0, 32)}”, marked current`,
  );
}

// --------------------------------------------------------- the full menu ---
section('The full menu, and every item in it');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /more/i }).click();
await page.waitForSelector('[role="dialog"]', { timeout: 10_000 });
check('the menu opens', await page.locator('[role="dialog"]').isVisible());
await page.screenshot({ path: '/tmp/mobile-menu.png' });

const menuTight = await smallTargets();
check(
  'every target in the menu is at least 44px tall',
  menuTight.length === 0,
  menuTight.map((t) => `${t.name} ${t.h}px`).join(', ') || 'all comfortable',
);

const menu = await page.$$eval('[role="dialog"] a[href]', (els) =>
  els.map((el) => ({ href: el.getAttribute('href'), label: el.textContent.trim().slice(0, 28) })),
);
check('the menu lists the sections', menu.length > 0, `${menu.length} items`);

// Closing on navigation is the difference between a menu and a trap.
await page.locator('[role="dialog"] a[href]').first().click();
await page.waitForTimeout(900);
check(
  'the menu closes itself once it has taken you somewhere',
  (await page.locator('[role="dialog"]').count()) === 0,
);

let dead = 0;
for (const item of menu) {
  const response = await page.goto(`${BASE}${item.href}`, { waitUntil: 'domcontentloaded' });
  const status = response?.status() ?? 0;
  const heading = await page.locator('h1').first().textContent().catch(() => null);
  const ok = status < 400 && Boolean(heading);
  if (!ok) dead += 1;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${item.label} → ${item.href} (${status})`);
}
check('every item in the menu lands on a real page', dead === 0, `${menu.length - dead}/${menu.length}`);

// ------------------------------------------------------------- the lists ---
section('Acting from the dashboard on a phone');
await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded' });
const tablist = page.locator('[role="tablist"][aria-label="Which list"] [role="tab"]');
const listTabs = await tablist.count();
check('the call list has its tabs', listTabs > 0, `${listTabs} tabs`);
for (let i = 0; i < listTabs; i += 1) {
  const label = (await tablist.nth(i).textContent())?.trim() ?? '';
  await tablist.nth(i).click();
  await page.waitForTimeout(250);
  check(
    `the “${label}” list opens`,
    (await tablist.nth(i).getAttribute('aria-selected')) === 'true',
  );
}

const chart = page.locator('[aria-label="Which figure to chart"] button');
const chartButtons = await chart.count();
for (let i = 0; i < chartButtons; i += 1) {
  const label = (await chart.nth(i).textContent())?.trim() ?? '';
  await chart.nth(i).click();
  await page.waitForTimeout(250);
  check(`the chart switches to ${label}`, (await chart.nth(i).getAttribute('aria-pressed')) === 'true');
}

// Changing the range must not reload the page.
const marked = await page.evaluate(() => {
  window.__stayed = true;
  return window.performance.getEntriesByType('navigation').length;
});
await page.selectOption('select[aria-label="Date range"]', 'thisMonth');
await page.waitForTimeout(1500);
const stayed = await page.evaluate(() => ({
  same: window.__stayed === true,
  navs: window.performance.getEntriesByType('navigation').length,
  url: window.location.search,
}));
check(
  'picking a range updates in place, without a reload',
  stayed.same && stayed.navs === marked,
  `${stayed.url}`,
);
await page.screenshot({ path: '/tmp/mobile-dashboard-range.png', fullPage: true });

// ---------------------------------------------------------------- verdict ---
await browser.close();
console.log('');
if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exit(1);
}
console.log('Every tab, every menu item and every target checked at 390px.');
