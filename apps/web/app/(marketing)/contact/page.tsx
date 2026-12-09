import type { Metadata } from 'next';
import { COMPANY } from '@/lib/company';
import { PublicShell, Prose, Section } from '../shell';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Contact',
  description: 'How to reach us about the software, your account, or a complaint.',
};

/**
 * How to reach a human.
 *
 * Contact details rather than a form. A form needs somewhere to deliver to,
 * and nothing in this system receives inbound messages — so the form would
 * either silently discard what somebody typed or need an email integration
 * that has never been tested against a real provider. A tappable phone
 * number works today and cannot fail quietly.
 */
export default function ContactPage() {
  const appName = process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Management & Fitness Cloud';

  return (
    <PublicShell appName={appName}>
      <Prose
        title="Contact"
        intro="Questions about the software, your account, or a problem with it — these reach us directly."
      >
        <Section heading="Email">
          <p>
            <a className="text-accent hover:underline" href={`mailto:${COMPANY.supportEmail}`}>
              {COMPANY.supportEmail}
            </a>
          </p>
          <p>
            The fastest route for anything to do with your account, billing or a bug. Include
            your gym&rsquo;s name so we can find it.
          </p>
        </Section>

        <Section heading="Phone">
          <p>
            <a
              className="text-accent hover:underline"
              href={`tel:${COMPANY.phone.replace(/[^\d+]/g, '')}`}
            >
              {COMPANY.phone}
            </a>
          </p>
          <p>Monday to Saturday, 10am to 7pm IST.</p>
        </Section>

        {COMPANY.whatsapp && (
          <Section heading="WhatsApp">
            <p>
              <a
                className="text-accent hover:underline"
                href={`https://wa.me/${COMPANY.whatsapp}`}
                target="_blank"
                rel="noreferrer noopener"
              >
                Message us on WhatsApp
              </a>
            </p>
          </Section>
        )}

        <Section heading="Post">
          <address className="not-italic">
            {COMPANY.legalName}
            <br />
            {COMPANY.address.map((line) => (
              <span key={line}>
                {line}
                <br />
              </span>
            ))}
          </address>
          {COMPANY.gstin && <p className="text-sm">GSTIN {COMPANY.gstin}</p>}
        </Section>

        <Section heading="Complaints">
          <p>
            If something has gone wrong and the routes above have not resolved it, write to our
            grievance officer, {COMPANY.grievanceOfficer.name}, at{' '}
            <a
              className="text-accent hover:underline"
              href={`mailto:${COMPANY.grievanceOfficer.email}`}
            >
              {COMPANY.grievanceOfficer.email}
            </a>
            . We acknowledge within 24 hours and aim to resolve within 15 days.
          </p>
        </Section>

        <Section heading="If you are a gym member">
          <p>
            We build the software your gym uses; we are not your gym. For anything about your
            membership, your payments or your personal details, speak to the gym directly — they
            hold that information and can change it. If they are unable to help and the problem
            is with the software itself, write to us at the address above.
          </p>
        </Section>
      </Prose>
    </PublicShell>
  );
}
