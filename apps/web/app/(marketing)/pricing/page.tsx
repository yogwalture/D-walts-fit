import type { Metadata } from 'next';
import Link from 'next/link';
import { listSignupPlans, FEATURE_LABEL, formatRupees, toPaise } from '@gym/core';
import { PublicShell } from '../shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Pricing',
  description: 'What the software costs, per month and per year, with what each plan includes.',
};

/**
 * What it costs.
 *
 * The front page has linked here since it was written and the page did not
 * exist, so every visitor who wanted the one fact that decides whether they
 * sign up got a 404 instead.
 *
 * Prices are read from the plan table, not typed in here. They are the same
 * rows the signup form offers and the same rows an upgrade prompt quotes,
 * so a price change is a data change and this page cannot drift into
 * advertising a number the product will not honour.
 */
export default async function PricingPage() {
  const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Management & Fitness Cloud';
  const plans = await listSignupPlans();

  // Everything the largest self-serve plan carries, so each card can show
  // what it does NOT include as well as what it does. A list of ticks with
  // nothing missing tells a buyer nothing about which plan to pick.
  const everything = [...new Set(plans.flatMap((plan) => plan.features))];

  return (
    <PublicShell appName={appName}>
      <main className="mx-auto max-w-6xl px-4 py-12 lg:px-6">
        <section className="text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">Pricing</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-ink-muted">
            One price per gym, not per member. Every plan starts with a free trial and no card.
          </p>
        </section>

        <section className="mt-10 grid gap-4 lg:grid-cols-3">
          {plans.map((plan, index) => {
            const monthly = toPaise(plan.monthlyPrice);
            const annual = toPaise(plan.annualPrice);

            // Stated as the saving in months rather than a percentage,
            // because "two months free" is the way a gym owner thinks
            // about it and is checkable against the two prices shown.
            const monthsSaved = Math.round((monthly * 12 - annual) / monthly);

            // The middle plan carries the most tiers below it without
            // being the dearest; nothing is marked popular on the basis
            // of a claim we cannot support.
            const highlighted = index === 1;

            return (
              <article
                key={plan.key}
                className={`card flex flex-col p-6 ${
                  highlighted ? 'border-accent ring-1 ring-accent' : ''
                }`}
              >
                <h2 className="text-lg font-semibold text-ink">{plan.name}</h2>
                {plan.tagline && <p className="mt-1 text-sm text-ink-muted">{plan.tagline}</p>}

                <p className="mt-5">
                  <span className="text-3xl font-semibold tracking-tight text-ink">
                    {formatRupees(monthly)}
                  </span>
                  <span className="text-base text-ink-muted"> / month</span>
                </p>
                <p className="mt-1 text-sm text-ink-muted">
                  or {formatRupees(annual)} a year
                  {monthsSaved > 0 && (
                    <span className="text-ink-subtle">
                      {' '}
                      — {monthsSaved} {monthsSaved === 1 ? 'month' : 'months'} free
                    </span>
                  )}
                </p>
                <p className="mt-1 text-sm text-ink-subtle">
                  {plan.trialDays} days free first. No card required.
                </p>

                <ul className="mt-5 flex-1 space-y-2">
                  {everything.map((feature) => {
                    const included = plan.features.includes(feature);
                    return (
                      <li
                        key={feature}
                        className={`flex items-start gap-2 text-sm ${
                          included ? 'text-ink' : 'text-ink-subtle'
                        }`}
                      >
                        <span aria-hidden className="mt-0.5 shrink-0">
                          {included ? '✓' : '—'}
                        </span>
                        <span className={included ? '' : 'line-through decoration-line'}>
                          {FEATURE_LABEL[feature] ?? feature}
                        </span>
                        <span className="sr-only">
                          {included ? 'included' : 'not included'}
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <Link
                  href="/register-gym"
                  className={`mt-6 min-h-11 text-center ${
                    highlighted ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  Start {plan.name}
                </Link>
              </article>
            );
          })}
        </section>

        {/*
          Enterprise is in the plan table but excluded from self-serve
          signup, so it is described here rather than offered with a button
          that would lead to a checkout that does not exist.
        */}
        <section className="card mt-4 flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-ink">More than one location?</h2>
            <p className="mt-1 text-base text-ink-muted">
              Chains, custom domains and API access are quoted per gym rather than sold from
              this page.
            </p>
          </div>
          <Link href="/contact" className="btn-secondary min-h-11">
            Talk to us
          </Link>
        </section>

        <section className="mt-12">
          <h2 className="text-xl font-semibold tracking-tight text-ink">The small print</h2>
          <dl className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="font-medium text-ink">Is it priced per member?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                No. One price for the gym, whether you have forty members or four thousand.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">What happens after the trial?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                Nothing is charged automatically — there is no card on file. You choose a plan
                when the trial ends, and your data is waiting either way.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Can I change plan later?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                Yes, in Settings → Billing. Moving up takes effect immediately; moving down
                takes effect at your next renewal.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Can I get my data out?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                At any time, from Settings → Export, as spreadsheets in a single download. No
                request to us and no waiting.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Are these prices inclusive of GST?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                Prices are exclusive of GST. Tax is shown separately on your invoice.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-ink">Is my gym&rsquo;s data separate?</dt>
              <dd className="mt-1 text-base text-ink-muted">
                Yes, and it is enforced by the database rather than by application code — a
                test suite exists purely to try to break that boundary.
              </dd>
            </div>
          </dl>
        </section>
      </main>

    </PublicShell>
  );
}
