import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@/lib/company';
import { PublicShell, Prose, Section } from '../shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What data this software holds, where it is kept, and what you can do about it.',
};

/**
 * What the software actually does with data.
 *
 * Written from the schema and the code rather than from a template, because
 * a policy that describes a product we do not have is not a protection for
 * anybody. Where a claim could not be checked against the running system it
 * is not made.
 *
 * The distinction that shapes the whole page: a gym decides what to record
 * about its members and why. We hold it on their behalf. Saying otherwise
 * would misdescribe who a member should actually be asking.
 */
export default function PrivacyPolicyPage() {
  const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Management & Fitness Cloud';

  return (
    <PublicShell appName={appName}>
      <Prose
        title="Privacy policy"
        intro={`How ${COMPANY.legalName} handles personal data in ${appName}. Last updated ${COMPANY.lastUpdated}.`}
      >
        <Section heading="Who holds what">
          <p>
            Two different relationships run through this software, and which one applies decides
            who you should be asking.
          </p>
          <p>
            <strong className="text-ink">If you run a gym</strong>, we hold your business&rsquo;s
            data for you: your staff accounts, your billing with us, and everything your gym
            records. You decide what is recorded and why.
          </p>
          <p>
            <strong className="text-ink">If you are a member of a gym</strong>, your gym decided
            to record your details and chose this software to keep them in. We store and protect
            that information on the gym&rsquo;s instructions; we do not decide what they collect
            and we do not use it for our own purposes. To see, correct or remove your details,
            ask your gym first — they can do all three themselves.
          </p>
        </Section>

        <Section heading="What is held">
          <p>For gym staff and owners: name, email address, phone number, and a password that is
            stored only as an irreversible hash. If two-factor authentication is switched on, the
            secret that generates your codes.</p>
          <p>
            For members, whatever the gym chooses to record. Typically name, phone, email, date
            of birth, address, photograph, emergency contact, membership and payment history, and
            attendance. A gym may also record a medical declaration or health note — if yours
            does, that is health information and you can ask them what they hold and why.
          </p>
          <p>
            For the business relationship with us: your subscription, invoices and payment
            records, plus a log of significant actions taken in your account — who changed what,
            and when. That log is visible to you in Settings.
          </p>
        </Section>

        <Section heading="What is not held">
          <p>
            Card numbers, CVVs and UPI credentials never reach our servers. Online payments are
            handled entirely by our payment provider; we receive only a confirmation that a
            payment succeeded and a reference to it.
          </p>
          <p>
            We do not sell personal data, we do not share it with advertisers, and we do not use
            one gym&rsquo;s data to do anything for another gym.
          </p>
        </Section>

        <Section heading="Where it is kept">
          <p>
            In a managed PostgreSQL database hosted in {COMPANY.dataRegion}, with the application
            served from India. Keeping the database outside India is a cross-border transfer and
            we would rather say so plainly than bury it.
          </p>
          <p>
            Connections between the application and the database are encrypted in transit, and
            this is checked automatically before every deployment rather than assumed.
          </p>
        </Section>

        <Section heading="Keeping gyms apart">
          <p>
            Every gym&rsquo;s records are separated inside the database itself, not merely by the
            application remembering to filter. A query made on behalf of one gym cannot return
            another gym&rsquo;s rows even if the application asks it to. A dedicated test suite
            exists only to attempt that and fail.
          </p>
        </Section>

        <Section heading="Who else is involved">
          <p>We use a small number of outside services, each for one job:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>a payment provider, to take online payments and confirm them;</li>
            <li>WhatsApp&rsquo;s official Business API, to send the reminders a gym chooses to send;</li>
            <li>a database host and an application host, to run the software.</li>
          </ul>
          <p>
            None of them receive personal data for their own purposes, and we do not use
            unofficial automation for messaging.
          </p>
        </Section>

        <Section heading="How long it is kept">
          <p>
            For as long as the gym keeps using the software, because a gym needs its own history.
            When a gym closes its account, its data is removed after a short grace period in
            which it can be restored if the closure was a mistake. Records we must keep for tax
            and accounting — invoices and payments — are retained for the period Indian law
            requires.
          </p>
        </Section>

        <Section heading="What you can do">
          <p>
            <strong className="text-ink">Gyms</strong> can export everything held for them at any
            time from Settings → Export, as spreadsheets in a single download. No request to us,
            and no waiting.
          </p>
          <p>
            <strong className="text-ink">Members</strong> can ask their gym to show, correct or
            delete what it holds, and can download their own records from the member app. If your
            gym does not respond, write to us and we will help you reach them.
          </p>
          <p>
            You can also object to how your data is handled or withdraw consent you have given.
            Where the request concerns data a gym controls, we will pass it to them and tell you
            we have.
          </p>
        </Section>

        <Section heading="If something goes wrong">
          <p>
            If personal data is exposed in a way that is likely to affect the people it belongs
            to, we will tell the affected gyms without undue delay, tell them what happened and
            what we are doing, and notify the authorities where we are required to.
          </p>
        </Section>

        <Section heading="Complaints">
          <p>
            Write to {COMPANY.grievanceOfficer.name} at{' '}
            <a
              className="text-accent hover:underline"
              href={`mailto:${COMPANY.grievanceOfficer.email}`}
            >
              {COMPANY.grievanceOfficer.email}
            </a>
            , or by post to the address on our{' '}
            <Link href="/contact" className="text-accent hover:underline">
              contact page
            </Link>
            . We acknowledge within 24 hours and aim to resolve within 15 days.
          </p>
        </Section>

        <Section heading="Changes">
          <p>
            If this policy changes in a way that affects you materially, we will tell gym owners
            by email before it takes effect, rather than quietly changing the date at the top.
          </p>
        </Section>
      </Prose>
    </PublicShell>
  );
}
