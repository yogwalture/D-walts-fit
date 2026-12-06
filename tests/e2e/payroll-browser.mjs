/**
 * The payroll screens, end to end, in a real browser.
 *
 * Registers a gym, gives its owner a salary so there is somebody to pay,
 * then opens a month, edits a line, approves it and marks it paid -- the
 * whole arc, with a photograph at each state in /tmp. Fails on any console
 * error or any failed request, because a screen that throws still
 * screenshots fine.
 *
 *   BASE_URL=http://127.0.0.1:3100 node tests/e2e/payroll-browser.mjs
 *
 * The integration tests cover whether the figures are right. This covers
 * whether a person can reach them: that the save-on-blur actually saves,
 * that the totals above the table refresh with it, and that approving really
 * does take the input boxes away.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
/**
 * Playwright may be a project dependency or installed globally on the build
 * machine. ESM ignores NODE_PATH, so it is resolved through CommonJS, which
 * does not -- the check runs either way rather than only where it was
 * written.
 */
const resolvePlaywright = () => {
  for (const candidate of [
    'playwright',
    '/opt/npm-tools/node_modules/playwright',
    'playwright-core',
  ]) {
    try {
      return require(candidate);
    } catch {
      // Try the next.
    }
  }
  throw new Error('Playwright is not installed. `pnpm add -D playwright` or install it globally.');
};

const { chromium } = resolvePlaywright();

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3100';
const stamp = Date.now();
const gym = {
  name: `Payroll Shot ${stamp}`,
  owner: 'Vikram Shinde',
  email: `payshot.${stamp}@example.com`,
  phone: `97${String(stamp).slice(-8)}`,
  password: 'correct horse battery staple 47',
};
const ip = `203.0.113.${(stamp % 150) + 60}`;

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  deviceScaleFactor: 2,
  extraHTTPHeaders: { 'x-forwarded-for': `10.0.0.1, ${ip}` },
});
const page = await context.newPage();
const problems = [];
page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
page.on('response', (r) => {
  if (r.status() >= 400 && !/favicon|icon\.svg/.test(r.url())) {
    problems.push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`);
  }
});

const api = (path, body, method = 'POST') =>
  page.evaluate(
    async ([p, b, m]) => {
      const r = await fetch(p, {
        method: m,
        headers: { 'content-type': 'application/json' },
        body: b ? JSON.stringify(b) : undefined,
      });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [path, body, method],
  );

const check = (label, ok, detail = '') => {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) problems.push(label);
};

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

// Payroll needs somebody with a salary. The owner is on the team, so give
// the owner one -- exactly as a gym would through the staff screen.
await page.goto(`${BASE}/staff`, { waitUntil: 'domcontentloaded' });
const orgUserId = await page.evaluate(() => {
  const link = [...document.querySelectorAll('a[href^="/staff/"]')]
    .map((a) => a.getAttribute('href'))
    .find((href) => /^\/staff\/[0-9a-f-]{36}$/.test(href ?? ''));
  return link ? link.split('/').pop() : null;
});
check('the owner is on the team', Boolean(orgUserId), String(orgUserId));
const salary = await api(
  `/api/v1/staff/${orgUserId}`,
  { salaryAmount: '45000.00', designation: 'Owner' },
  'PATCH',
);
check('a salary can be recorded', salary.status < 400, JSON.stringify(salary).slice(0, 200));

await page.goto(`${BASE}/staff/payroll`, { waitUntil: 'domcontentloaded' });
check('Payroll is in the sidebar', (await page.getByRole('link', { name: 'Payroll' }).count()) > 0);
check('the empty state explains itself', (await page.getByText('No payroll runs yet').count()) > 0);
await page.screenshot({ path: '/tmp/payroll-empty.png', fullPage: true });

await page.getByRole('button', { name: 'Open this month' }).click();
await page.waitForURL(/\/staff\/payroll\/[0-9a-f-]+/, { timeout: 30_000 });
check('opening a month lands on the run', /\/staff\/payroll\//.test(page.url()));
check('the owner is on it', (await page.getByText(gym.owner).count()) > 0);

// Edit a line: a bonus, saved on blur.
const bonus = page.getByLabel(`bonus for ${gym.owner}`);
check('the bonus box is editable in a draft', (await bonus.count()) > 0);
await bonus.fill('5000');
await page.keyboard.press('Tab');
await page.waitForFunction(
  () => document.body.innerText.includes('₹50,000.00'),
  undefined,
  { timeout: 20_000 },
);
check('the payable figure follows the bonus', true);

// The four tiles are server-rendered from the run's own totals. If the
// refresh after an edit does not land, the page shows a gross that
// disagrees with the lines below it -- which is exactly the kind of wrong
// that makes somebody stop trusting the screen.
await page.waitForFunction(
  () => {
    const text = document.body.innerText;
    const gross = text.slice(text.indexOf('Gross'), text.indexOf('Deductions'));
    return gross.includes('50,000.00');
  },
  undefined,
  { timeout: 20_000 },
);
check('the gross tile agrees with the lines', true);
await page.screenshot({ path: '/tmp/payroll-draft.png', fullPage: true });

await page.getByRole('button', { name: 'Approve this run' }).click();
await page.getByRole('button', { name: 'Yes, go ahead' }).click();
await page.waitForFunction(
  () => document.body.innerText.includes('Approved'),
  undefined,
  { timeout: 20_000 },
);
check('approving freezes the run', (await page.getByLabel(`bonus for ${gym.owner}`).count()) === 0);
await page.screenshot({ path: '/tmp/payroll-approved.png', fullPage: true });

await page.getByRole('button', { name: 'Mark as paid' }).click();
await page.getByRole('button', { name: 'Yes, go ahead' }).click();
await page.waitForFunction(
  () => document.body.innerText.includes('recorded in expenses'),
  undefined,
  { timeout: 20_000 },
);
check('paying says where the money was recorded', true);
await page.screenshot({ path: '/tmp/payroll-paid.png', fullPage: true });

await page.goto(`${BASE}/finance/expenses`, { waitUntil: 'domcontentloaded' });
const ledger = await page.evaluate(() => document.body.innerText);
check('the salaries reach the expense ledger', /Salaries/.test(ledger) && /50,000/.test(ledger));

await browser.close();
console.log(problems.length ? `\nPROBLEMS:\n${problems.join('\n')}` : '\nclean');
process.exit(problems.length ? 1 : 0);
