/**
 * Who is actually selling this.
 *
 * The public pages — terms, privacy, contact — make statements about a real
 * business: its legal name, where it is, who to write to about a complaint.
 * Those are not things to approximate. They live here, in one place, so
 * there is exactly one file to correct when any of them changes and no
 * chance of the terms naming one entity while the invoice names another.
 *
 * Every value below starting with "TBC —" is a placeholder, and
 * tests/integration/public-pages.test.ts fails while any remains. That is
 * deliberate: a privacy policy carrying an invented address is worse than
 * no privacy policy at all, and a build that refuses to ship is the only
 * reliable way to stop one going live by accident.
 */

export interface Company {
  /** The legal entity that contracts with gyms and issues their invoices. */
  legalName: string;
  /** Registered address, as it appears on the GST registration. */
  address: string[];
  /** Where a customer writes for help. */
  supportEmail: string;
  /** Spoken to, in business hours. */
  phone: string;
  /**
   * The same number in wa.me form, or null when WhatsApp is not offered.
   * Digits and country code only — wa.me rejects spaces and symbols.
   */
  whatsapp: string | null;
  /**
   * GST registration number, shown on the terms and the contact page.
   * Empty when the business is not registered — in which case nothing
   * claims one, rather than printing a blank field.
   */
  gstin: string;
  /**
   * India's IT Rules require a named person to receive complaints, with a
   * contact that reaches them. Not a role address nobody reads.
   */
  grievanceOfficer: { name: string; email: string };
  /** Whose courts hear a dispute. */
  jurisdiction: string;
  /** Where the database physically sits. A cross-border transfer to disclose. */
  dataRegion: string;
  /** When the terms and privacy policy last changed. */
  lastUpdated: string;
}

export const COMPANY: Company = {
  legalName: 'WaltCorp Industries',
  address: [
    '20 & 22, Waheguru Complex',
    'Garkheda Parisar',
    'Chhatrapati Sambhajinagar, Maharashtra 431003',
    'India',
  ],
  supportEmail: 'waltcorpindustries@gmail.com',
  phone: '+91 99706 68457',
  whatsapp: '919970668457',
  // Empty until the registration number is to hand. Nothing claims a
  // GSTIN while this is blank; the pages leave the line out entirely.
  gstin: '',
  grievanceOfficer: { name: 'Yogeshwar Walture', email: 'waltcorpindustries@gmail.com' },
  jurisdiction: 'Chhatrapati Sambhajinagar, Maharashtra',
  dataRegion: 'Singapore',
  lastUpdated: '9 December 2026',
};

/** True while any detail is still a placeholder. */
export function hasPlaceholders(company: Company = COMPANY): boolean {
  return JSON.stringify(company).includes('TBC —');
}
