/**
 * The fitness module end to end, in a real browser at 390px.
 *
 * A trainer opens the library, writes a plan from it, assigns it; the
 * member opens their phone, runs the session and logs what they lifted.
 * That whole arc either works or the module is decoration, and no amount
 * of unit testing says which.
 *
 *   BASE_URL=http://127.0.0.1:3260 node tests/e2e/fitness-browser.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const resolvePlaywright = () => {
  for (const c of ['playwright', '/opt/npm-tools/node_modules/playwright', 'playwright-core']) {
    try { return require(c); } catch { /* next */ }
  }
  throw new Error('Playwright is not installed.');
};
const { chromium } = resolvePlaywright();

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3260';
const stamp = Date.now();
const gym = {
  name: `Fitness Shot ${stamp}`,
  owner: 'Rahul Kulkarni',
  email: `fit.${stamp}@example.com`,
  phone: `91${String(stamp).slice(-8)}`,
  password: 'correct horse battery staple 47',
};
const member = { first: 'Anjali', last: 'Rao', phone: `9826${String(stamp).slice(-6)}` };

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  extraHTTPHeaders: { 'x-forwarded-for': `10.0.0.1, 203.0.113.${(stamp % 150) + 60}` },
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

// ------------------------------------------------------------ the gym ---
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
const memberId = page.url().split('?')[0].split('/').pop();
check('a gym and a member exist', Boolean(memberId));

// --------------------------------------------------------- the library ---
section('The exercise library a trainer sees');
await page.goto(`${BASE}/fitness/exercises`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');

const heading = await page.locator('h1').first().textContent();
check('the library page opens', (heading ?? '').includes('Exercises'), (heading ?? '').trim());

const listed = await page.locator('details').count();
check('it arrives full, not empty', listed >= 100, `${listed} exercises on screen`);

// The whole point: real coaching notes, not a placeholder.
await page.locator('details').first().click();
await page.waitForTimeout(250);
const firstNotes = (await page.locator('details').first().innerText()).replace(/\s+/g, ' ');
check(
  'an entry carries real coaching notes',
  firstNotes.length > 120 && !/replace with your own/i.test(firstNotes),
  `${firstNotes.slice(0, 70)}…`,
);

// ------------------------------------------------------- the coaching ---
// What the member reads mid-set. The lists and the clip are the point of
// the exercise module; a card that shows neither is a name and a tag.
await page.fill('input[aria-label="Search exercises"]', 'Deadlift');
await page.waitForTimeout(400);
const deadlift = page.locator('details').first();
await deadlift.locator('summary').click();
await page.waitForTimeout(250);
const coachingText = (await deadlift.innerText()).replace(/\s+/g, ' ');
check(
  "the card shows do's and don'ts",
  /\bDo\b/.test(coachingText) && /Don.t/.test(coachingText) && /round/i.test(coachingText),
  `${coachingText.slice(0, 80)}…`,
);

// A gym attaches its own footage to a shared library row. The clip is the
// gym's; the exercise still belongs to nobody.
//
// The host is served by this test rather than reached over the network: the
// assertion is about our player and our content security policy, not about
// somebody else's CDN being up. Interception happens below CSP, so a policy
// that blocked the fetch would still show up as a blocked-media console
// error — which is exactly how the missing media-src was found.
const clipBytes = readFileSync(new URL('../support/one-second.mp4', import.meta.url));
await page.route('https://videos.example.com/**', (routed) =>
  routed.fulfill({ status: 200, contentType: 'video/mp4', body: clipBytes }),
);

await deadlift.locator('button', { hasText: /Add our video/ }).click();
await page.waitForTimeout(200);
await deadlift.locator('input[name="url"]').fill('https://videos.example.com/our-rack.mp4');
await deadlift.locator('input[name="title"]').fill('Our rack');
await deadlift.locator('button[type="submit"]').click();
await page.waitForTimeout(1200);

await page.fill('input[aria-label="Search exercises"]', 'Deadlift');
await page.waitForTimeout(400);
const withClip = page.locator('details').first();
await withClip.locator('summary').click();
await page.waitForTimeout(400);
const clipSrc = await withClip.locator('video').first().getAttribute('src').catch(() => null);
check(
  'the gym\u2019s own clip renders as a player',
  clipSrc === 'https://videos.example.com/our-rack.mp4',
  clipSrc ?? 'no video element',
);

// readyState > 0 means the browser got far enough to read the file's
// metadata. That is what distinguishes a working player from a black
// rectangle, and it is what the content security policy used to prevent.
const ready = await withClip
  .locator('video')
  .first()
  .evaluate(
    (el) =>
      new Promise((resolve) => {
        if (el.readyState > 0) return resolve(el.readyState);
        el.addEventListener('loadedmetadata', () => resolve(el.readyState), { once: true });
        el.addEventListener('error', () => resolve(0), { once: true });
        window.setTimeout(() => resolve(el.readyState), 5000);
      }),
  )
  .catch(() => 0);
check('the clip actually loads, not just renders', ready > 0, `readyState ${ready}`);
check(
  'the card offers to change or remove it once set',
  (await withClip.locator('button', { hasText: /Change our video/ }).count()) === 1,
);
await page.screenshot({ path: '/tmp/exercise-coaching.png', fullPage: true });

// Filtering happens in the browser, so it must not navigate.
await page.fill('input[aria-label="Search exercises"]', 'squat');
await page.waitForTimeout(400);
const squats = await page.locator('details').count();
check('search narrows the list without reloading', squats > 0 && squats < listed, `${squats} match "squat"`);

await page.fill('input[aria-label="Search exercises"]', '');
await page.locator('button', { hasText: /^Core$/ }).first().click();
await page.waitForTimeout(400);
const core = await page.locator('details').count();
check('filtering by muscle group works', core > 0 && core < listed, `${core} core exercises`);

const tight = await page.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('button, a[href], input, select, summary')) {
    const box = el.getBoundingClientRect();
    if (box.height === 0 || box.width === 0) continue;
    if (box.height < 44) out.push(`${(el.textContent || el.tagName).trim().slice(0, 24)} ${Math.round(box.height)}px`);
  }
  return [...new Set(out)];
});
check('every control is thumb-sized', tight.length === 0, tight.join(', ') || 'all comfortable');
await page.screenshot({ path: '/tmp/exercise-library.png', fullPage: true });

// ------------------------------------------------------------- a plan ---
section('A trainer writes a plan from the library and assigns it');
const library = await api('/api/v1/fitness/exercises?limit=500', null, 'GET');
check('the library is readable over the API', library.status === 200, `${library.body?.data?.length ?? 0} rows`);

const picked = (library.body?.data ?? []).slice(0, 3);
const planned = await api('/api/v1/fitness/workouts', {
  name: 'Full Body A',
  goal: 'General strength',
  difficulty: 'BEGINNER',
  durationWeeks: 4,
  daysPerWeek: 1,
  days: [
    {
      dayIndex: 1,
      label: 'Day 1',
      focus: 'Full body',
      isRestDay: false,
      items: picked.map((exercise, order) => ({
        exerciseId: exercise.id,
        displayOrder: order,
        sets: 3,
        reps: '8',
        restSeconds: 60,
      })),
    },
  ],
});
check('the plan saves', planned.status === 201, `status ${planned.status}`);
const planId = planned.body?.data?.id;

const assigned = await api('/api/v1/fitness/assignments', {
  action: 'assign',
  memberId,
  planId,
  startDate: new Date().toISOString().slice(0, 10),
});
check('the plan is assigned to the member', assigned.status === 201 || assigned.status === 200, `status ${assigned.status}`);

// ---------------------------------------------------------- the member ---
section('The member runs the session on their phone');
const jobsUrl = execFileSync('bash', ['-c',
  `grep -m1 '^JOBS_DATABASE_URL=' ${process.cwd()}/.env | cut -d= -f2- | tr -d '"' | sed 's/?schema=public//'`,
], { encoding: 'utf8' }).trim();
const gymSlug = execFileSync('psql', [jobsUrl, '-t', '-A', '-c',
  `select slug from organizations where name = '${gym.name}' limit 1;`,
], { encoding: 'utf8' }).trim();

await page.goto(`${BASE}/member-login`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');
await page.fill('#gym', gymSlug);
await page.fill('#identifier', member.phone);
await page.click('button[type="submit"]');
await page.waitForSelector('#code', { timeout: 20_000 });
const code = execFileSync('npx', ['tsx', 'tests/support/member-code.ts', member.phone, gymSlug], {
  cwd: process.cwd(), encoding: 'utf8',
}).trim().split('\n').pop();
await page.fill('#code', code);
await page.click('button[type="submit"]');
await page.waitForURL(/\/my/, { timeout: 30_000 });

await page.goto(`${BASE}/my/workout`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');
check('the member sees the plan the trainer assigned', (await page.locator('body').innerText()).includes('Full Body A'));

const startButton = page.locator('button', { hasText: /^Start Day 1/ });
check('there is a Start button', (await startButton.count()) === 1);
await startButton.first().click();
await page.waitForSelector('[role="dialog"]', { timeout: 10_000 });
check('the session opens', await page.locator('[role="dialog"]').isVisible());

const firstExercise = await page.locator('[role="dialog"] h3').first().textContent();
check('it opens on the first exercise', Boolean(firstExercise), (firstExercise ?? '').trim());

const setRows = await page.locator('[role="dialog"] ul[aria-label="Sets"] > li').count();
check('it shows one row per set', setRows === 3, `${setRows} sets`);

// Fill the first set and tick it — that is what starts the rest timer.
await page.locator('[role="dialog"] input[id^="w-"]').first().fill('40');
await page.locator('[role="dialog"] input[id^="r-"]').first().fill('8');
await page.locator('[role="dialog"] button[aria-label="Mark set 1 done"]').click();
await page.waitForTimeout(600);
const resting = (await page.locator('[role="dialog"]').innerText()).includes('Rest');
check('ticking a set starts the rest timer', resting);

await page.screenshot({ path: '/tmp/session-player.png' });

// The coaching panel inside the session. Collapsed by default on purpose —
// a member who knows the lift wants the set rows, not a wall of text — so
// the check is that one tap opens it and the content is actually there.
const coachingToggle = page
  .locator('[role="dialog"] summary')
  .filter({ hasText: /Watch and check your form|How it is done/ })
  .first();
check('the session offers the coaching panel', (await coachingToggle.count()) === 1);
if (await coachingToggle.count()) {
  await coachingToggle.click();
  await page.waitForTimeout(400);
  const panel = (await page.locator('[role="dialog"]').innerText()).replace(/\s+/g, ' ');
  check(
    "the member can read the do's and don'ts mid-set",
    /\bDo\b/.test(panel) && /Don.t/.test(panel),
    `${panel.slice(panel.search(/\bDo\b/), panel.search(/\bDo\b/) + 70)}…`,
  );
  await page.screenshot({ path: '/tmp/session-coaching.png' });
}

// Walk to the last exercise and finish.
for (let i = 0; i < picked.length - 1; i += 1) {
  await page.locator('[role="dialog"] button', { hasText: 'Next exercise' }).click();
  await page.waitForTimeout(300);
  await page.locator('[role="dialog"] input[id^="w-"]').first().fill('30');
  await page.locator('[role="dialog"] input[id^="r-"]').first().fill('10');
  await page.locator('[role="dialog"] button[aria-label="Mark set 1 done"]').click();
  await page.waitForTimeout(200);
}

const finish = page.locator('[role="dialog"] button', { hasText: /^Finish/ });
check('the last exercise offers Finish', (await finish.count()) === 1);
await finish.click();
await page.waitForTimeout(2500);
const after = await page.locator('[role="dialog"]').innerText().catch(() => '');
check('the session is logged', /Well done|logged/i.test(after), after.replace(/\s+/g, ' ').slice(0, 60));

await page.locator('[role="dialog"] button', { hasText: 'Done' }).click().catch(() => {});
await page.waitForTimeout(1200);

// The number to beat must now be on the screen.
await page.goto(`${BASE}/my/workout`, { waitUntil: 'domcontentloaded' });
await page.waitForLoadState('networkidle');
const body = await page.locator('body').innerText();
check('what was lifted comes back as the number to beat', /40/.test(body), 'last weight shown');
await page.screenshot({ path: '/tmp/member-workout.png', fullPage: true });

await browser.close();
console.log('');
if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exit(1);
}
console.log('Library, plan, assignment and a logged session all check out at 390px.');
