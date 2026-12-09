import type { Metadata } from 'next';
import Link from 'next/link';
import { COMPANY } from '@/lib/company';
import { PublicShell, Prose, Section } from '../shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Terms of service',
  description: 'The terms on which gyms use this software, including billing, trials and cancellation.',
};

/**
 * The agreement with a gym.
 *
 * Written to match what the software actually does — the trial really is
 * cardless, the export really is self-serve, a payment really is recorded
 * only on the gateway's confirmation — because a term the product does not
 * honour is worse than no term.
 */
export default function TermsPage() {
  const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Management & Fitness Cloud';

  return (
    <PublicShell appName={appName}>
      <Prose
        title="Terms of service"
        intro={`The agreement between ${COMPANY.legalName} and the gym using ${appName}. Last updated ${COMPANY.lastUpdated}.`}
      >
        <Section heading="Who this is between">
          <p>
            These terms are between {COMPANY.legalName}
            {COMPANY.gstin ? `, GSTIN ${COMPANY.gstin},` : ','} of {COMPANY.address.join(', ')}{' '}
            (&ldquo;we&rdquo;), and the business that registers a gym on this software
            (&ldquo;you&rdquo;). They apply from the moment you create an account.
          </p>
          <p>
            Your gym&rsquo;s members are not party to these terms. Your relationship with them is
            yours.
          </p>
        </Section>

        <Section heading="The trial">
          <p>
            Every plan begins with a free trial. We do not ask for a card to start one, and
            nothing is charged when it ends — there is no card on file to charge. When the trial
            finishes you choose a plan and pay for it, or you do not, and the account becomes
            read-only rather than being deleted.
          </p>
        </Section>

        <Section heading="Paying">
          <p>
            Plans are billed in advance, monthly or annually, at the price shown on the{' '}
            <Link href="/pricing" className="text-accent hover:underline">
              pricing page
            </Link>{' '}
            when you subscribe. Prices are exclusive of GST, which is added at the rate in force
            and shown separately on your invoice.
          </p>
          <p>
            Moving to a larger plan takes effect immediately and is charged pro-rata. Moving to a
            smaller plan takes effect at your next renewal, so you keep what you have paid for.
          </p>
          <p>
            If we change a price, it applies to you from your next renewal and we will tell you
            at least 30 days beforehand. A price change never applies to a period you have
            already paid for.
          </p>
        </Section>

        <Section heading="Refunds and cancellation">
          <p>
            You can cancel at any time from Settings → Billing. Cancellation stops the next
            renewal; it does not end the period you have already paid for, and you keep full
            access until that period runs out.
          </p>
          <p>
            Because every plan can be trialled free before any money changes hands, fees already
            paid are not generally refundable. If the software was substantially unavailable for
            an extended period, or you were charged in error, write to us and we will put it
            right — including refunding the affected period.
          </p>
        </Section>

        <Section heading="Your data is yours">
          <p>
            Everything your gym records stays yours. We claim no ownership of it and we do not
            use it for any purpose other than running the software for you.
          </p>
          <p>
            You can export all of it at any time, yourself, from Settings → Export. That remains
            true if you have cancelled, if your plan has lapsed, or if you are in a dispute with
            us — we will not hold your records to get a bill paid.
          </p>
          <p>
            If you close your account, we delete your data after a short grace period in which it
            can be restored, apart from records we must keep for tax purposes.
          </p>
        </Section>

        <Section heading="What you are responsible for">
          <p>
            You decide what you record about your members and you are responsible for having a
            lawful basis to record it, for telling them what you hold, and for keeping it
            accurate. Where your members have rights over their data, those rights are exercised
            against you; we help you meet them.
          </p>
          <p>
            You are responsible for who you give access to, and for keeping their credentials
            safe. Actions taken by a signed-in user of your gym are treated as yours. The
            activity log in Settings shows who did what.
          </p>
          <p>
            You will not use the software to send messages people have not agreed to receive, to
            store data you have no right to hold, or to attempt to reach another gym&rsquo;s
            records.
          </p>
        </Section>

        <Section heading="What we are responsible for">
          <p>
            Running the software with reasonable skill and care, keeping your data separated from
            every other gym&rsquo;s, and keeping it available. We do not promise it will never be
            unavailable — no honest provider can — but we will tell you when it is, rather than
            waiting to be asked.
          </p>
          <p>
            Some parts depend on services we do not control: a payment provider, WhatsApp&rsquo;s
            messaging API, your own internet connection. When one of those fails, we will say so
            plainly.
          </p>
        </Section>

        <Section heading="Limits">
          <p>
            The software is a record-keeping tool. It is not financial, legal, medical or fitness
            advice, and a workout plan or coaching note in it is general information, not
            individual instruction. Decisions about a member&rsquo;s training or health remain
            yours and theirs.
          </p>
          <p>
            Where liability can lawfully be limited, ours to you for any claim is limited to the
            fees you paid us in the twelve months before it arose. Nothing here limits liability
            that cannot lawfully be limited.
          </p>
        </Section>

        <Section heading="Ending it">
          <p>
            You can leave whenever you like. We may suspend or end an account that goes unpaid
            after notice, or that is used to break the law or to attempt to reach another
            gym&rsquo;s data. Except where the law requires otherwise, we will give you notice
            and a chance to export your data first.
          </p>
        </Section>

        <Section heading="Changes to these terms">
          <p>
            If we change them in a way that affects you materially, we will tell gym owners by
            email at least 30 days before it takes effect. Continuing to use the software after
            that means you accept the change.
          </p>
        </Section>

        <Section heading="Law and disputes">
          <p>
            These terms are governed by the laws of India, and the courts of{' '}
            {COMPANY.jurisdiction} have jurisdiction. Before going to court, please write to us —
            most things are a misunderstanding and get fixed in a day.
          </p>
          <p>
            Contact details and our grievance officer are on the{' '}
            <Link href="/contact" className="text-accent hover:underline">
              contact page
            </Link>
            .
          </p>
        </Section>
      </Prose>
    </PublicShell>
  );
}
