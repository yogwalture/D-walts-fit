/**
 * The pages a buyer sees before they trust us with anything.
 *
 * The front page linked to four of them and all four returned 404 — pricing
 * included, from a button reading "See pricing". Nothing failed, because
 * the navigation test only read the signed-in sidebar and only matched the
 * object-property form of a link. Both gaps are closed in navigation.test.ts;
 * these cover what the pages themselves must not get wrong.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { COMPANY, hasPlaceholders } from '../../apps/web/lib/company';

const APP = join(process.cwd(), 'apps/web/app/(marketing)');
const read = (page: string) => readFileSync(join(APP, page, 'page.tsx'), 'utf8');

describe('the public pages exist', () => {
  for (const page of ['pricing', 'privacy-policy', 'terms', 'contact']) {
    it(`/${page} is a real page`, () => {
      expect(existsSync(join(APP, page, 'page.tsx')), `/${page} is missing`).toBe(true);
    });
  }
});

describe('the company details', () => {
  /**
   * The one that matters.
   *
   * These pages make statements about a real business — its legal name,
   * its address, who receives a complaint. A policy carrying an invented
   * address is worse than no policy, so the build refuses to ship while
   * any detail is still a placeholder.
   */
  it('are filled in, not placeholders', () => {
    const unfilled = Object.entries({
      legalName: COMPANY.legalName,
      address: COMPANY.address.join(', '),
      supportEmail: COMPANY.supportEmail,
      phone: COMPANY.phone,
      grievanceOfficerName: COMPANY.grievanceOfficer.name,
      grievanceOfficerEmail: COMPANY.grievanceOfficer.email,
      jurisdiction: COMPANY.jurisdiction,
    })
      .filter(([, value]) => value.includes('TBC —'))
      .map(([field]) => field);

    expect(
      unfilled,
      `still placeholders — fill these in apps/web/lib/company.ts before this ships: ${unfilled.join(', ')}`,
    ).toEqual([]);
    expect(hasPlaceholders()).toBe(false);
  });

  it('claims a GSTIN only if there is one', () => {
    // Not every business is registered, and a blank "GSTIN" on the terms
    // of a company that has one is worse than no line at all. Either it is
    // a real registration number or the pages leave it out.
    if (COMPANY.gstin !== '') {
      expect(COMPANY.gstin).toMatch(/^[0-3][0-9][A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/);
    }
  });

  it('give a support email and a grievance email that look like addresses', () => {
    for (const address of [COMPANY.supportEmail, COMPANY.grievanceOfficer.email]) {
      expect(address, `${address} is not an email address`).toMatch(/^[^@\s]+@[^@\s]+\.[^@\s]+$/);
    }
  });

  it('give a WhatsApp number wa.me will accept, or none at all', () => {
    // wa.me rejects spaces, plus signs and dashes outright, and the link
    // fails silently in the browser rather than erroring here.
    if (COMPANY.whatsapp !== null) {
      expect(COMPANY.whatsapp, 'wa.me takes digits only, including the country code').toMatch(
        /^\d{10,15}$/,
      );
    }
  });
});

describe('what the public pages claim', () => {
  it('never promises a refund policy the terms contradict', () => {
    const terms = read('terms');
    // The trial is genuinely cardless, so "no refunds" is defensible —
    // but only while the page also says what happens when we are at fault.
    expect(terms).toMatch(/not generally refundable/i);
    expect(terms, 'a blanket no-refund term with no exception').toMatch(/charged in error/i);
  });

  it('does not claim a payment is taken before the gateway confirms it', () => {
    const privacy = read('privacy-policy');
    expect(privacy).toMatch(/never reach our servers/i);
  });

  it('discloses where the database actually is', () => {
    // A cross-border transfer is a disclosure, not a detail to omit.
    const privacy = read('privacy-policy');
    expect(privacy).toContain('COMPANY.dataRegion');
    expect(COMPANY.dataRegion.trim().length).toBeGreaterThan(0);
  });

  it('tells a member to ask their gym first', () => {
    // The gym decides what is collected. A policy that invites members to
    // write to us for their own records sends them to the wrong place.
    const privacy = read('privacy-policy');
    expect(privacy).toMatch(/ask your gym first/i);
  });

  it('prices nothing in the page itself', () => {
    // Prices live in the plan table. A number typed into this page is one
    // that can disagree with what the product will actually charge.
    const pricing = read('pricing');
    expect(pricing, 'a rupee figure is hardcoded on the pricing page').not.toMatch(/₹\s?\d/);
    expect(pricing).toContain('listSignupPlans');
  });
});
