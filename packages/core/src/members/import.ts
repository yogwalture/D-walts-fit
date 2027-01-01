import { withTenant } from '@gym/db';
import { AppError } from '../errors';
import { writeAudit } from '../audit/log';
import { can, requirePermission, type ResolvedPermissions } from '../rbac/engine';
import { allocateMemberCode } from '../shared/sequences';
import { isOnOrAfter, startOfDay, today } from '../shared/dates';
import { toRupees } from '../shared/money';
import { readSpreadsheet, SpreadsheetError, type SheetTable } from '../shared/spreadsheet';
import {
  createImportedMembership,
  parseMembershipCells,
  parsePlanLabel,
  planShapeFromDates,
  resolveImportPlan,
  type ParsedMembership,
  type PlanShape,
} from './import-membership';

/**
 * Bringing a gym's existing members in from a spreadsheet.
 *
 * This is the step that decides whether a gym can switch at all: nobody
 * retypes four hundred members, and a gym that cannot bring its list across
 * does not become a customer.
 *
 * So the design is built around the file being a mess, because it will be.
 * Headers are whatever the previous software exported. Phone numbers have
 * country codes, spaces and leading zeros. Some rows have no name. Some are
 * the same person twice. One column holds the full name and another holds
 * nothing at all.
 *
 * The shape of the answer to that:
 *
 *   1. Parse and stage to the database, never hold the file in memory across
 *      requests. Hostinger kills a request at 120 seconds and there is no
 *      Redis — staging is what lets a 2,000-row import preview in one
 *      request and commit in batches afterwards.
 *   2. Report every problem against the row number in the user's own file,
 *      so they can fix it in Excel rather than guess.
 *   3. Never import a bad row silently and never fail the whole file for
 *      one. Good rows go in; the rest come back as a list to fix.
 *   4. Flag duplicates rather than block them — within the file and against
 *      members already on the books — because families share phone numbers
 *      and a gym knows its own people better than this does.
 */

export interface ImportContext {
  organizationId: string;
  userId: string;
  branchIds?: string[];
}

/** The member fields a spreadsheet column can be mapped onto. */
export type ImportField =
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'phone'
  | 'altPhone'
  | 'email'
  | 'memberCode'
  | 'dateOfBirth'
  | 'gender'
  | 'joiningDate'
  | 'addressLine1'
  | 'city'
  | 'state'
  | 'postalCode'
  | 'emergencyContactName'
  | 'emergencyContactPhone'
  | 'occupation'
  | 'notes'
  // The membership the row already holds. See ./import-membership.
  | 'planName'
  | 'membershipStart'
  | 'membershipEnd'
  | 'amountTotal'
  | 'amountPaid'
  | 'amountDue';

/**
 * What a header has to look like for a column to be recognised.
 *
 * Drawn from what gym software and Excel templates actually export, in
 * India especially: "Mobile No", "Contact Number", "DOB", "Join Date".
 */
const HEADER_SYNONYMS: Record<ImportField, string[]> = {
  fullName: ['fullname', 'name', 'membername', 'customername', 'client', 'clientname'],
  firstName: ['firstname', 'first', 'fname', 'givenname'],
  lastName: ['lastname', 'last', 'lname', 'surname', 'familyname'],
  phone: [
    'phone', 'mobile', 'mobileno', 'mobilenumber', 'contact', 'contactno',
    'contactnumber', 'phoneno', 'phonenumber', 'cell', 'cellno', 'whatsapp',
    'whatsappno', 'primaryphone',
  ],
  altPhone: ['altphone', 'alternatephone', 'alternateno', 'secondaryphone', 'phone2', 'mobile2'],
  email: ['email', 'emailid', 'emailaddress', 'mail', 'mailid'],
  memberCode: ['membercode', 'memberid', 'code', 'id', 'regno', 'registrationno', 'membershipno'],
  dateOfBirth: ['dateofbirth', 'dob', 'birthdate', 'birthday'],
  gender: ['gender', 'sex'],
  joiningDate: ['joiningdate', 'joindate', 'joined', 'doj', 'dateofjoining', 'startdate', 'admissiondate'],
  addressLine1: ['address', 'addressline1', 'address1', 'street', 'residence'],
  city: ['city', 'town', 'district'],
  state: ['state', 'province'],
  postalCode: ['postalcode', 'pincode', 'pin', 'zip', 'zipcode'],
  emergencyContactName: ['emergencycontact', 'emergencycontactname', 'emergencyname', 'guardian', 'guardianname'],
  emergencyContactPhone: [
    'emergencycontactphone',
    'emergencycontactnumber',
    'emergencycontactno',
    'emergencyphone',
    'emergencynumber',
    'emergencyno',
    'guardianphone',
    'guardiannumber',
  ],
  occupation: ['occupation', 'profession', 'job', 'work'],
  notes: ['notes', 'note', 'remarks', 'comment', 'comments'],

  // --- the membership on the row ----------------------------------------
  // Declared before planName so that "Membership Start" cannot be taken by
  // planName's "membership" on the substring pass.
  membershipStart: [
    'membershipstart', 'membershipstartdate', 'membershipfrom', 'packagestart',
    'subscriptionstart', 'validfrom', 'fromdate', 'periodfrom',
  ],
  membershipEnd: [
    'membershipend', 'membershipenddate', 'membershipto', 'packageend',
    'subscriptionend', 'enddate', 'expiry', 'expirydate', 'expireson',
    'validtill', 'validupto', 'validuntil', 'todate', 'periodto',
  ],
  planName: ['plan', 'planname', 'package', 'packagename', 'membership', 'membershipplan', 'scheme'],
  amountTotal: [
    'total', 'totalamount', 'amount', 'totalfees', 'fees', 'fee', 'packageamount',
    'grandtotal', 'price', 'charges',
  ],
  amountPaid: ['paid', 'amountpaid', 'paidamount', 'received', 'receivedamount', 'collected'],
  amountDue: ['due', 'amountdue', 'dueamount', 'balance', 'outstanding', 'pending', 'remaining'],
};

/** The columns that make a row carry a membership rather than just a member. */
export const MEMBERSHIP_FIELDS: ImportField[] = [
  'planName',
  'membershipStart',
  'membershipEnd',
  'amountTotal',
  'amountPaid',
  'amountDue',
];

const normaliseHeader = (header: string): string =>
  header.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The price to give a plan the import has to create.
 *
 * The most common amount charged for that plan in the file, not the average:
 * a register's averages are dragged around by the one member who paid a
 * special rate, while the number that appears most often is the counter
 * price. The plan's price is only a default for future sales anyway — every
 * imported membership records the amount its own row states.
 */
function modalPrice(prices: number[]): number {
  const counts = new Map<number, number>();
  for (const price of prices) counts.set(price, (counts.get(price) ?? 0) + 1);
  let best = prices[0] ?? 0;
  let bestCount = 0;
  for (const [price, count] of counts) {
    if (count > bestCount || (count === bestCount && price < best)) {
      best = price;
      bestCount = count;
    }
  }
  return best;
}

/**
 * How long a plan runs: from its name where the name says, from the dates on
 * its rows where it does not ("Gold" is a name, not a length).
 */
function planShapeFromLabelOrRows(
  label: string,
  rows: Array<{ parsed: ParsedRow }>,
): PlanShape {
  const fromLabel = parsePlanLabel(label);
  if (fromLabel) return fromLabel;

  const sample = rows.find(
    (row) => row.parsed.membership?.planName.toLowerCase() === label.toLowerCase(),
  )?.parsed.membership;

  if (!sample) return { durationUnit: 'MONTH', durationValue: 1 };
  return planShapeFromDates(startOfDay(sample.startDate), startOfDay(sample.endDate));
}

/**
 * Guesses which column is which, and is honest about guessing.
 *
 * Returns a map from column index to field. The caller shows it and lets the
 * user correct it, because a wrong guess that imports silently is worse than
 * no guess at all.
 */
export function guessColumnMap(headers: string[]): Record<number, ImportField> {
  const map: Record<number, ImportField> = {};
  const taken = new Set<ImportField>();

  headers.forEach((header, index) => {
    const normalised = normaliseHeader(header);
    if (!normalised) return;

    for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS) as Array<
      [ImportField, string[]]
    >) {
      if (taken.has(field)) continue;
      if (synonyms.includes(normalised)) {
        map[index] = field;
        taken.add(field);
        return;
      }
    }
  });

  /**
   * Only then: a header that merely contains a known word.
   *
   * The longest matching synonym wins, rather than whichever field happens
   * to be declared first. Declaration order sent "Emergency Contact Number"
   * to `emergencyContactName`, because "emergencycontact" is a substring of
   * it and that field comes first — so a gym's emergency phone number was
   * filed as the emergency contact's name. In the one field that exists for
   * an emergency.
   */
  headers.forEach((header, index) => {
    if (map[index]) return;
    const normalised = normaliseHeader(header);
    if (!normalised) return;

    let best: { field: ImportField; length: number } | null = null;

    for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS) as Array<
      [ImportField, string[]]
    >) {
      if (taken.has(field)) continue;
      for (const synonym of synonyms) {
        if (synonym.length < 4) continue;
        if (!normalised.includes(synonym)) continue;
        if (!best || synonym.length > best.length) best = { field, length: synonym.length };
      }
    }

    if (best) {
      map[index] = best.field;
      taken.add(best.field);
    }
  });

  return map;
}

// ---------------------------------------------------------------- parsing ---

export interface ParsedRow {
  firstName?: string;
  lastName?: string;
  phone?: string;
  altPhone?: string;
  email?: string;
  memberCode?: string;
  dateOfBirth?: string;
  gender?: string;
  joiningDate?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  occupation?: string;
  notes?: string;
  /**
   * The membership the row already holds, where the file carries one.
   *
   * Parsed at staging time and stored with the row, so the commit does not
   * re-read the spreadsheet — the file is gone by then.
   */
  membership?: ParsedMembership;
}

export interface RowIssue {
  field: string;
  issue: string;
  /**
   * Whether this stops the row being imported.
   *
   * A missing name or an unreadable mobile number is an error: there is no
   * member to create. A membership whose dates will not parse is a warning
   * — the person is still a member of this gym, and a gym would far rather
   * have them in the system with the dates to fix than lose the row
   * entirely. Absent means error, so every issue written before this
   * existed keeps behaving exactly as it did.
   */
  severity?: 'error' | 'warning';
}

/** Issues that stop a row. Everything else is reported and imported anyway. */
export const blockingIssues = (issues: RowIssue[]): RowIssue[] =>
  issues.filter((issue) => issue.severity !== 'warning');

/**
 * An Indian mobile number, however the spreadsheet wrote it.
 *
 * Excel turns a phone number into a float often enough that `9.82e9` has to
 * be handled, and a leading zero is lost the same way.
 */
export function normalisePhone(value: string): string | null {
  if (!value) return null;

  let text = value.trim();

  // Excel's scientific notation for a long number.
  if (/^\d(\.\d+)?e\+?\d+$/i.test(text)) {
    const expanded = Number(text);
    if (Number.isFinite(expanded)) text = expanded.toFixed(0);
  }

  const digits = text.replace(/\D/g, '');
  // Strip a country code or a trunk zero, then require a real mobile.
  const local = digits.replace(/^(?:0+|91)(?=\d{10}$)/, '');

  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

/** A date, in whichever of the four orders the file used. */
export function normaliseDate(value: string): string | null {
  if (!value) return null;
  const text = value.trim();

  // Already ISO.
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  // Excel serial: days since 1899-12-30.
  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial > 0 && serial < 80_000) {
      const date = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
      return date.toISOString().slice(0, 10);
    }
  }

  const parts = /^(\d{1,4})[/\-.](\d{1,2})[/\-.](\d{1,4})$/.exec(text);
  if (parts) {
    const [a, b, c] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];

    // yyyy/mm/dd
    if (a > 31) return validDate(a, b, c);

    const year = c < 100 ? (c > 50 ? 1900 + c : 2000 + c) : c;
    // Day-first, because that is how dates are written in India — and when
    // the first number is over 12 it cannot be a month anyway.
    if (a > 12) return validDate(year, b, a);
    return validDate(year, b, a);
  }

  // "15 March 2024" and similar.
  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) {
    const date = new Date(parsed);
    return date.toISOString().slice(0, 10);
  }

  return null;
}

function validDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year < 1900 || year > 2100) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function splitName(full: string): { firstName: string; lastName?: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '' };
  if (parts.length === 1) return { firstName: parts[0]! };
  return { firstName: parts[0]!, lastName: parts.slice(1).join(' ') };
}

const GENDERS: Record<string, string> = {
  m: 'MALE', male: 'MALE', man: 'MALE',
  f: 'FEMALE', female: 'FEMALE', woman: 'FEMALE',
  o: 'OTHER', other: 'OTHER',
};

/** Turns one spreadsheet row into member fields, and says what is wrong. */
export function parseRow(
  cells: string[],
  columnMap: Record<number, ImportField>,
): { parsed: ParsedRow; issues: RowIssue[] } {
  const raw: Partial<Record<ImportField, string>> = {};
  for (const [index, field] of Object.entries(columnMap)) {
    const value = cells[Number(index)]?.trim();
    if (value) raw[field] = value;
  }

  const issues: RowIssue[] = [];
  const parsed: ParsedRow = {};

  // --- name -------------------------------------------------------------
  if (raw.firstName || raw.lastName) {
    parsed.firstName = raw.firstName ?? '';
    parsed.lastName = raw.lastName;
    if (!parsed.firstName && raw.lastName) {
      const split = splitName(raw.lastName);
      parsed.firstName = split.firstName;
      parsed.lastName = split.lastName;
    }
  } else if (raw.fullName) {
    const split = splitName(raw.fullName);
    parsed.firstName = split.firstName;
    parsed.lastName = split.lastName;
  }

  if (!parsed.firstName) {
    issues.push({ field: 'name', issue: 'No name in this row' });
  }

  // --- phone ------------------------------------------------------------
  if (raw.phone) {
    const phone = normalisePhone(raw.phone);
    if (phone) parsed.phone = phone;
    else issues.push({ field: 'phone', issue: `"${raw.phone}" is not a 10-digit mobile number` });
  } else {
    issues.push({ field: 'phone', issue: 'No mobile number in this row' });
  }

  if (raw.altPhone) {
    const alt = normalisePhone(raw.altPhone);
    // A second number that will not parse is not worth rejecting a member for.
    if (alt) parsed.altPhone = alt;
  }

  if (raw.emergencyContactPhone) {
    const emergency = normalisePhone(raw.emergencyContactPhone);
    if (emergency) parsed.emergencyContactPhone = emergency;
  }

  // --- email ------------------------------------------------------------
  if (raw.email) {
    const email = raw.email.trim().toLowerCase();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) parsed.email = email;
    else issues.push({ field: 'email', issue: `"${raw.email}" is not an email address` });
  }

  // --- dates ------------------------------------------------------------
  for (const field of ['dateOfBirth', 'joiningDate'] as const) {
    const value = raw[field];
    if (!value) continue;
    const date = normaliseDate(value);
    if (date) parsed[field] = date;
    else issues.push({ field, issue: `"${value}" is not a date this can read` });
  }

  // --- the rest ---------------------------------------------------------
  if (raw.gender) {
    const gender = GENDERS[raw.gender.trim().toLowerCase()];
    if (gender) parsed.gender = gender;
  }
  if (raw.postalCode) {
    const pin = raw.postalCode.replace(/\D/g, '');
    if (/^\d{6}$/.test(pin)) parsed.postalCode = pin;
  }

  for (const field of [
    'memberCode',
    'addressLine1',
    'city',
    'state',
    'emergencyContactName',
    'occupation',
    'notes',
  ] as const) {
    const value = raw[field];
    if (value) parsed[field] = value.slice(0, 500);
  }

  // --- the membership it already holds ----------------------------------
  const membership = parseMembershipCells(
    {
      planName: raw.planName,
      membershipStart: raw.membershipStart,
      membershipEnd: raw.membershipEnd,
      amountTotal: raw.amountTotal,
      amountPaid: raw.amountPaid,
      amountDue: raw.amountDue,
    },
    normaliseDate,
  );
  if (membership.membership) parsed.membership = membership.membership;
  issues.push(...membership.issues);

  // A membership that cannot be read is not a reason to leave the member
  // out: the gym would rather have the person and fix the dates than lose
  // both. The issue is still reported against their row.
  if (!parsed.joiningDate && membership.membership) {
    parsed.joiningDate = membership.membership.startDate;
  }

  return { parsed, issues };
}

// ---------------------------------------------------------------- staging ---

export interface ImportPreview {
  importId: string;
  filename: string;
  headers: string[];
  columnMap: Record<number, ImportField>;
  totalRows: number;
  validRows: number;
  duplicateRows: number;
  invalidRows: number;
  truncated: boolean;
  /**
   * What the file says about memberships, where it says anything.
   *
   * Shown before anything is created, because "263 members" and "263
   * members carrying 263 memberships worth ₹11,01,100, of which 74 are
   * still live" are very different imports, and the second one is the one
   * a gym needs to check.
   */
  membership: {
    rows: number;
    live: number;
    expired: number;
    totalAmount: string;
    paidAmount: string;
    dueAmount: string;
    /** Plans in the file that this gym does not have yet. */
    plansToCreate: Array<{ name: string; duration: string; price: string }>;
    /** Rows whose membership could not be read; the member still imports. */
    unreadable: number;
  };
  /** The first rows, as they would be imported, for the user to eyeball. */
  sample: Array<{
    rowNumber: number;
    status: string;
    parsed: ParsedRow;
    /** Lifted out of `parsed` so the preview table can show it directly. */
    membership: ParsedMembership | null;
    issues: RowIssue[];
    duplicateOf: { id: string; name: string; memberCode: string } | null;
  }>;
}

/**
 * Parses the file, stages every row, and reports what would happen.
 *
 * Nothing is created here. The user sees the counts and the problems first,
 * because an import that silently created four hundred half-right members
 * would be worse than no import at all.
 */
export async function stageImport(
  ctx: ImportContext,
  permissions: ResolvedPermissions,
  input: {
    bytes: Buffer;
    filename: string;
    branchId?: string;
    /** Overrides the guess, by column index. */
    columnMap?: Record<number, ImportField>;
  },
): Promise<ImportPreview> {
  requirePermission(permissions, 'members.member.create');

  let table: SheetTable;
  try {
    table = readSpreadsheet(input.bytes, input.filename);
  } catch (error) {
    if (error instanceof SpreadsheetError) {
      throw new AppError('VALIDATION_FAILED', error.message, [
        { field: 'file', issue: error.message },
      ]);
    }
    throw error;
  }

  const columnMap = input.columnMap ?? guessColumnMap(table.headers);

  const mapped = Object.values(columnMap);
  if (!mapped.includes('phone')) {
    throw new AppError(
      'VALIDATION_FAILED',
      'No column in that file looks like a mobile number. Pick one before importing.',
      [{ field: 'columnMap', issue: 'A mobile number column is required' }],
    );
  }
  if (!mapped.some((field) => ['fullName', 'firstName', 'lastName'].includes(field))) {
    throw new AppError(
      'VALIDATION_FAILED',
      'No column in that file looks like a name. Pick one before importing.',
      [{ field: 'columnMap', issue: 'A name column is required' }],
    );
  }

  /**
   * Selling is a separate permission from registering.
   *
   * A file that carries plans and amounts creates memberships, invoices and
   * payments — the same records a sale at the desk creates. Whoever may
   * import members is not automatically whoever may sell them memberships,
   * so the mapping decides which permission the import needs, and says so
   * before a file is staged rather than failing halfway through a commit.
   */
  if (mapped.some((field) => MEMBERSHIP_FIELDS.includes(field))) {
    requirePermission(permissions, 'memberships.subscription.create');
  }

  return withTenant(ctx, async (tx) => {
    const record = await tx.memberImport.create({
      data: {
        organizationId: ctx.organizationId,
        branchId: input.branchId ?? null,
        filename: input.filename.slice(0, 200),
        sheetName: table.sheetName,
        status: 'READY',
        columnMap,
        createdByUserId: ctx.userId,
      },
      select: { id: true },
    });

    // --- parse every row, then look for duplicates in one query ----------
    const prepared = table.rows.map((row) => {
      const { parsed, issues } = parseRow(row.cells, columnMap);
      return { rowNumber: row.rowNumber, cells: row.cells, parsed, issues };
    });

    const phones = [
      ...new Set(prepared.map((row) => row.parsed.phone).filter(Boolean) as string[]),
    ];

    const existing =
      phones.length > 0
        ? await tx.member.findMany({
          // Bounded: more than 5,000 members for one gym is a data
          // problem, and a truncated list beats a request that times out.
          take: 5000,
            where: { phone: { in: phones }, deletedAt: null },
            select: { id: true, phone: true, memberCode: true, firstName: true, lastName: true },
          })
        : [];

    const byPhone = new Map(existing.map((member) => [member.phone, member]));
    const seenInFile = new Map<string, number>();

    let validRows = 0;
    let duplicateRows = 0;
    let invalidRows = 0;

    const toInsert = prepared.map((row) => {
      const issues = [...row.issues];
      let status: 'VALID' | 'INVALID' | 'DUPLICATE' = 'VALID';
      let duplicateOfMemberId: string | null = null;

      if (blockingIssues(issues).length > 0) {
        status = 'INVALID';
      } else if (row.parsed.phone) {
        const already = byPhone.get(row.parsed.phone);
        const earlierRow = seenInFile.get(row.parsed.phone);

        if (already) {
          status = 'DUPLICATE';
          duplicateOfMemberId = already.id;
          issues.push({
            field: 'phone',
            issue: `Already a member — ${[already.firstName, already.lastName]
              .filter(Boolean)
              .join(' ')} (${already.memberCode})`,
          });
        } else if (earlierRow !== undefined) {
          status = 'DUPLICATE';
          issues.push({ field: 'phone', issue: `Same number as row ${earlierRow}` });
        } else {
          seenInFile.set(row.parsed.phone, row.rowNumber);
        }
      }

      if (status === 'VALID') validRows += 1;
      else if (status === 'DUPLICATE') duplicateRows += 1;
      else invalidRows += 1;

      return {
        organizationId: ctx.organizationId,
        importId: record.id,
        rowNumber: row.rowNumber,
        raw: row.cells,
        parsed: row.parsed as object,
        status,
        issues: issues.length > 0 ? issues : undefined,
        duplicateOfMemberId,
      };
    });

    // Chunked so a large file does not become one enormous statement.
    for (let i = 0; i < toInsert.length; i += 500) {
      await tx.memberImportRow.createMany({ data: toInsert.slice(i, i + 500) });
    }

    await tx.memberImport.update({
      where: { id: record.id },
      data: {
        totalRows: prepared.length,
        validRows,
        duplicateRows,
        invalidRows,
      },
    });

    const sample = await tx.memberImportRow.findMany({
      where: { importId: record.id },
      orderBy: { rowNumber: 'asc' },
      take: 25,
      select: {
        rowNumber: true,
        status: true,
        parsed: true,
        issues: true,
        duplicateOfMemberId: true,
      },
    });

    const duplicateIds = sample
      .map((row: { duplicateOfMemberId: string | null }) => row.duplicateOfMemberId)
      .filter(Boolean) as string[];

    const duplicates =
      duplicateIds.length > 0
        ? await tx.member.findMany({
          // Bounded: more than 5,000 members for one gym is a data
          // problem, and a truncated list beats a request that times out.
          take: 5000,
            where: { id: { in: duplicateIds } },
            select: { id: true, memberCode: true, firstName: true, lastName: true },
          })
        : [];
    const duplicateById = new Map(duplicates.map((member) => [member.id, member]));

    // --- what the file says about memberships ---------------------------
    const asOf = today();
    const withMembership = prepared.filter((row) => row.parsed.membership);
    const existingPlans = await tx.membershipPlan.findMany({
      where: { deletedAt: null },
      select: { name: true },
      take: 200,
    });
    const haveplan = new Set(existingPlans.map((plan: { name: string }) => plan.name.toLowerCase()));

    let liveCount = 0;
    let totalPaise = 0;
    let paidPaise = 0;
    const planPrices = new Map<string, number[]>();

    for (const row of withMembership) {
      const membership = row.parsed.membership!;
      if (isOnOrAfter(startOfDay(membership.endDate), asOf)) liveCount += 1;
      totalPaise += membership.totalPaise;
      paidPaise += membership.paidPaise;
      const key = membership.planName.toLowerCase();
      if (!haveplan.has(key)) {
        const prices = planPrices.get(membership.planName) ?? [];
        prices.push(membership.totalPaise);
        planPrices.set(membership.planName, prices);
      }
    }

    const plansToCreate = [...planPrices.entries()].map(([name, prices]) => {
      const shape = planShapeFromLabelOrRows(name, withMembership);
      return {
        name,
        duration: `${shape.durationValue} ${shape.durationUnit.toLowerCase()}${
          shape.durationValue === 1 ? '' : 's'
        }`,
        price: toRupees(modalPrice(prices)),
      };
    });

    const unreadable = prepared.filter(
      (row) =>
        !row.parsed.membership &&
        row.issues.some((issue) => issue.severity === 'warning'),
    ).length;

    return {
      importId: record.id,
      filename: input.filename,
      headers: table.headers,
      columnMap,
      totalRows: prepared.length,
      validRows,
      duplicateRows,
      invalidRows,
      truncated: table.truncated,
      membership: {
        rows: withMembership.length,
        live: liveCount,
        expired: withMembership.length - liveCount,
        totalAmount: toRupees(totalPaise),
        paidAmount: toRupees(paidPaise),
        dueAmount: toRupees(Math.max(0, totalPaise - paidPaise)),
        plansToCreate,
        unreadable,
      },
       
      sample: sample.map((row: any) => {
        const duplicate = row.duplicateOfMemberId
          ? duplicateById.get(row.duplicateOfMemberId)
          : null;
        return {
          rowNumber: row.rowNumber,
          status: row.status,
          parsed: (row.parsed ?? {}) as ParsedRow,
          membership: ((row.parsed ?? {}) as ParsedRow).membership ?? null,
          issues: (row.issues ?? []) as RowIssue[],
          duplicateOf: duplicate
            ? {
                id: duplicate.id,
                name: [duplicate.firstName, duplicate.lastName].filter(Boolean).join(' '),
                memberCode: duplicate.memberCode,
              }
            : null,
        };
      }),
    };
  });
}

// --------------------------------------------------------------- committing ---

export interface CommitResult {
  importId: string;
  status: string;
  created: number;
  /** Memberships created alongside the members, from the file's own dates. */
  membershipsCreated: number;
  skipped: number;
  remaining: number;
  /** True when there is more to do and this should be called again. */
  hasMore: boolean;
}

/**
 * Creates the members, a batch at a time.
 *
 * Batched and resumable rather than one long transaction, for three reasons
 * that all point the same way on shared hosting:
 *
 *   - Hostinger kills a request at 120 seconds. A 2,000-member import in one
 *     transaction would be killed partway and roll back everything, every
 *     time, with no way for the user to make progress.
 *   - Each batch commits on its own, so a file that fails at row 1,500
 *     leaves the first 1,499 members imported rather than nothing.
 *   - It is idempotent per row: a row already marked CREATED is never
 *     created twice, so calling this again after a timeout resumes instead
 *     of duplicating.
 *
 * `skipRows` are the rows the user unticked in the preview; duplicates are
 * skipped unless `includeDuplicates` says otherwise, because a gym knows its
 * own families better than this does.
 */
/**
 * How long one commit call will spend creating members.
 *
 * Well inside the request limit of a shared host, with room for the
 * surrounding queries and for a row that happens to be slow. The client
 * keeps calling while `hasMore` is true, so a smaller budget only means
 * more requests, never a lost row.
 */
const COMMIT_BUDGET_MS = 25_000;

/**
 * How long the transaction around one commit call may live.
 *
 * This has to be comfortably longer than the work budget above, and it was
 * not: the budget was twenty seconds inside `withTenant`'s default fifteen,
 * so any batch that used its full budget was killed by Prisma partway
 * through with "Transaction not found" and rolled back whole.
 *
 * That went unnoticed while a row was three statements and a batch finished
 * long before either limit. A row that also creates a membership, an
 * invoice, a receipt and a payment is nearer ten, so the budget started
 * being reached — and a latent mismatch became a commit that could never
 * succeed on a real gym's file.
 *
 * Kept at more than twice the budget so that one slow row at the deadline
 * cannot overrun it, and well inside the host's 120-second request limit.
 */
const COMMIT_TRANSACTION_MS = 60_000;

/** Tested, so the two can never drift apart again. */
export const COMMIT_LIMITS = {
  budgetMs: COMMIT_BUDGET_MS,
  transactionMs: COMMIT_TRANSACTION_MS,
};

export async function commitImport(
  ctx: ImportContext,
  permissions: ResolvedPermissions,
  input: {
    importId: string;
    skipRows?: number[];
    includeDuplicates?: boolean;
    /** Rows per call. Kept well inside the request budget. */
    batchSize?: number;
  },
  meta: { ipAddress?: string } = {},
): Promise<CommitResult> {
  requirePermission(permissions, 'members.member.create');
  const maySell = can(permissions, 'memberships.subscription.create');

  /**
   * Fewer rows per call than the old default of 200.
   *
   * A row that brings a membership with it is about ten round trips to the
   * database rather than three, so two hundred of them cannot finish inside
   * one transaction however long the limit is. The deadline below is the
   * real control; this only keeps the upper end sane. The wizard calls
   * again while `hasMore` is true, so a smaller batch costs another request
   * and never a lost row.
   */
  const batchSize = Math.min(Math.max(input.batchSize ?? 50, 1), 500);
  const skip = new Set(input.skipRows ?? []);

  return withTenant(ctx, async (tx) => {
    const record = await tx.memberImport.findFirst({
      where: { id: input.importId },
      select: {
        id: true,
        status: true,
        branchId: true,
        createdCount: true,
        skippedCount: true,
        membershipCount: true,
      },
    });
    if (!record) throw new AppError('NOT_FOUND', 'That import was not found.');
    if (record.status === 'COMPLETED') {
      throw new AppError('CONFLICT', 'That import has already been committed.');
    }

    /**
     * Every member needs a branch.
     *
     * Not cosmetic: a staff member whose read scope is branch-limited sees
     * members by branch, so a member with none is invisible to them. An
     * import that left this null produced four hundred members the gym
     * could not see on its own members screen — the worst possible first
     * five minutes with the product.
     *
     * Falls back to the primary branch, exactly as registering a member by
     * hand does.
     */
    const branchId =
      record.branchId ??
      (
        await tx.branch.findFirst({
          where: { isActive: true, deletedAt: null },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          select: { id: true },
        })
      )?.id ??
      null;

    const wanted: Array<'VALID' | 'DUPLICATE'> = input.includeDuplicates
      ? ['VALID', 'DUPLICATE']
      : ['VALID'];

    const batch = await tx.memberImportRow.findMany({
      where: { importId: record.id, status: { in: wanted } },
      orderBy: { rowNumber: 'asc' },
      take: batchSize,
      select: { id: true, rowNumber: true, parsed: true },
    });

    /**
     * Who is already a member, checked again now rather than at upload.
     *
     * Duplicates are worked out when the file is staged, against the
     * members who existed at that moment. A staged import can sit for days
     * — and this one did — so by the time it is committed those decisions
     * can be stale. A phone number is indexed but not unique, so nothing
     * underneath would refuse the second copy: the gym would simply end up
     * with every member twice and no error anywhere.
     *
     * One query for the batch, not one per row: the rows about to be
     * written are the only numbers worth asking about.
     */
    const phonesInBatch = batch
      .map((row) => ((row.parsed ?? {}) as ParsedRow).phone)
      .filter((phone): phone is string => Boolean(phone));

    const taken = new Set(
      phonesInBatch.length === 0
        ? []
        : (
            await tx.member.findMany({
              where: { phone: { in: phonesInBatch }, deletedAt: null },
              select: { phone: true },
              // Bounded by the batch itself: it can match at most one
              // member per number asked about.
              take: phonesInBatch.length,
            })
          ).map((member) => member.phone),
    );

    let created = 0;
    let skipped = 0;
    let memberships = 0;

    /**
     * Plans resolved once per call, not once per row.
     *
     * Four hundred rows naming five plans would otherwise be four hundred
     * lookups to a database in Singapore — and worse, two rows naming the
     * same new plan in the same batch would each create it.
     */
    const planCache = new Map<
      string,
      { planId: string; planName: string; graceDays: number; created: boolean }
    >();

    // One clock for the whole batch: a membership imported at midnight
     
    // must not be live in one row and expired in the next.
    const asOf = today();

    /**
     * Stop on the clock, not just on the row count.
     *
     * A batch size alone cannot be safe, because the time a row takes is
     * not a property of this code -- it is three round trips to whichever
     * region the database happens to live in. At 500ms a row, the default
     * batch of 200 needed about a hundred and five seconds and the host
     * killed the request at a hundred and twenty. The import then returned
     * 500, every time, on a file that was perfectly good: 221 members
     * parsed, zero imported, twice.
     *
     * A deadline holds whatever the latency turns out to be. Rows past it
     * are simply left for the next call, which already recounts what is
     * outstanding, so stopping early costs nothing but another request.
     */
    const deadline = Date.now() + COMMIT_BUDGET_MS;

    for (const row of batch) {
      if (created + skipped > 0 && Date.now() > deadline) break;

      if (skip.has(row.rowNumber)) {
        await tx.memberImportRow.update({
          where: { id: row.id },
          data: { status: 'SKIPPED' },
        });
        skipped += 1;
        continue;
      }

      const parsed = (row.parsed ?? {}) as ParsedRow;
      if (!parsed.firstName || !parsed.phone) {
        await tx.memberImportRow.update({
          where: { id: row.id },
          data: { status: 'INVALID' },
        });
        skipped += 1;
        continue;
      }

      // Already a member, whatever this row was marked as when the file
      // was read. Including duplicates is still a deliberate choice the
      // gym can make; arriving at one by accident is not.
      if (!input.includeDuplicates && taken.has(parsed.phone)) {
        await tx.memberImportRow.update({
          where: { id: row.id },
          data: { status: 'DUPLICATE' },
        });
        skipped += 1;
        continue;
      }

      // A code from the file is kept when it is free, so a gym's own
      // numbering survives the move; otherwise the next one is allocated.
      let memberCode: string | undefined = parsed.memberCode
        ?.trim()
        .toUpperCase()
        .slice(0, 40);

      if (memberCode) {
        const clash = await tx.member.findFirst({
          where: { memberCode },
          select: { id: true },
        });
        if (clash) memberCode = undefined;
      }

      const finalCode = memberCode ?? (await allocateMemberCode(tx, ctx.organizationId));

      const member = await tx.member.create({
        data: {
          organizationId: ctx.organizationId,
          branchId,
          memberCode: finalCode,
          firstName: parsed.firstName.slice(0, 80),
          lastName: parsed.lastName?.slice(0, 80) ?? null,
          phone: parsed.phone,
          altPhone: parsed.altPhone ?? null,
          email: parsed.email ?? null,
          dateOfBirth: parsed.dateOfBirth ? startOfDay(parsed.dateOfBirth) : null,
          gender: (parsed.gender as never) ?? undefined,
          joiningDate: parsed.joiningDate ? startOfDay(parsed.joiningDate) : new Date(),
          addressLine1: parsed.addressLine1 ?? null,
          city: parsed.city ?? null,
          state: parsed.state ?? null,
          postalCode: parsed.postalCode ?? null,
          emergencyContactName: parsed.emergencyContactName ?? null,
          emergencyContactPhone: parsed.emergencyContactPhone ?? null,
          occupation: parsed.occupation ?? null,
          notes: parsed.notes ?? null,
          // Inactive until a membership says otherwise. Where the file
          // carries one it is created immediately below and this becomes
          // ACTIVE; where it does not, the file said who they are and not
          // what they paid for, and the dashboard stays honest rather than
          // showing four hundred active members who are not.
          status: 'INACTIVE',
        },
        select: { id: true },
      });

      // --- the membership the row already holds --------------------------
      if (parsed.membership && maySell) {
        const membership = parsed.membership;
        const start = startOfDay(membership.startDate);
        const end = startOfDay(membership.endDate);

        const cached = planCache.get(membership.planName.toLowerCase());
        const plan =
          cached ??
          (await resolveImportPlan(tx, {
            organizationId: ctx.organizationId,
            userId: ctx.userId,
            label: membership.planName,
            shape: parsePlanLabel(membership.planName) ?? planShapeFromDates(start, end),
            pricePaise: membership.totalPaise,
          }));
        planCache.set(membership.planName.toLowerCase(), plan);

        const result = await createImportedMembership(tx, {
          organizationId: ctx.organizationId,
          userId: ctx.userId,
          memberId: member.id,
          branchId,
          planId: plan.planId,
          planName: plan.planName,
          startDate: start,
          endDate: end,
          totalPaise: membership.totalPaise,
          paidPaise: membership.paidPaise,
          graceDays: plan.graceDays,
          asOf,
        });

        await tx.member.update({
          where: { id: member.id },
          data: {
            activeSubscriptionId: result.status === 'ACTIVE' ? result.subscriptionId : null,
            membershipExpiresAt: end,
            status: result.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
            outstandingAmount: toRupees(result.duePaise),
          },
        });

        await tx.memberTimelineEntry.create({
          data: {
            organizationId: ctx.organizationId,
            memberId: member.id,
            entryType: 'MEMBERSHIP_STARTED',
            title: `${plan.planName} — imported`,
            body: `${membership.startDate} to ${membership.endDate}`,
            sourceType: 'Subscription',
            sourceId: result.subscriptionId,
            actorUserId: ctx.userId,
          },
        });

        memberships += 1;
      }

      await tx.memberImportRow.update({
        where: { id: row.id },
        data: { status: 'CREATED', memberId: member.id },
      });

      // So two rows of the same file cannot both get through either.
      taken.add(parsed.phone);
      created += 1;
    }

    const remaining = await tx.memberImportRow.count({
      where: { importId: record.id, status: { in: wanted } },
    });

    const totals = {
      createdCount: record.createdCount + created,
      skippedCount: record.skippedCount + skipped,
      membershipCount: record.membershipCount + memberships,
    };
    const done = remaining === 0;

    await tx.memberImport.update({
      where: { id: record.id },
      data: {
        ...totals,
        status: done ? 'COMPLETED' : 'COMMITTING',
        committedAt: done ? new Date() : null,
      },
    });

    if (done) {
      await writeAudit(tx, {
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        action: 'members.imported',
        entityType: 'MemberImport',
        entityId: record.id,
        summary:
          `Imported ${totals.createdCount} members, skipped ${totals.skippedCount}` +
          (totals.membershipCount > 0
            ? `, with ${totals.membershipCount} memberships`
            : ''),
        ipAddress: meta.ipAddress,
      });
    }

    return {
      importId: record.id,
      status: done ? 'COMPLETED' : 'COMMITTING',
      created: totals.createdCount,
      membershipsCreated: totals.membershipCount,
      skipped: totals.skippedCount,
      remaining,
      hasMore: !done,
    };
  }, { timeoutMs: COMMIT_TRANSACTION_MS, maxWaitMs: 10_000 });
}

/** The rows that need a human to look at them, for the fix-it list. */
export async function getImportProblems(
  ctx: ImportContext,
  permissions: ResolvedPermissions,
  importId: string,
  options: { page?: number; pageSize?: number } = {},
): Promise<{
  rows: Array<{
    rowNumber: number;
    status: string;
    parsed: ParsedRow;
    issues: RowIssue[];
  }>;
  total: number;
}> {
  requirePermission(permissions, 'members.member.read');

  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(options.pageSize ?? 50, 200);

  return withTenant(ctx, async (tx) => {
    const where = {
      importId,
      status: { in: ['INVALID' as const, 'DUPLICATE' as const] },
    };

    const [rows, total] = await Promise.all([
      tx.memberImportRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { rowNumber: true, status: true, parsed: true, issues: true },
      }),
      tx.memberImportRow.count({ where }),
    ]);

    return {
      total,
       
      rows: rows.map((row: any) => ({
        rowNumber: row.rowNumber,
        status: row.status,
        parsed: (row.parsed ?? {}) as ParsedRow,
        issues: (row.issues ?? []) as RowIssue[],
      })),
    };
  });
}

/** Recent imports, so a gym can see what it has already brought in. */
export async function listImports(
  ctx: ImportContext,
  permissions: ResolvedPermissions,
  options: { limit?: number } = {},
) {
  requirePermission(permissions, 'members.member.read');

  return withTenant(ctx, (tx) =>
    tx.memberImport.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(options.limit ?? 20, 50),
      select: {
        id: true,
        filename: true,
        status: true,
        totalRows: true,
        validRows: true,
        duplicateRows: true,
        invalidRows: true,
        createdCount: true,
        skippedCount: true,
        createdAt: true,
        committedAt: true,
      },
    }),
  );
}
