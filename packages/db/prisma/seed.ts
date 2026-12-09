/**
 * Seeds the database.
 *
 *   - the permission registry and the seven system roles
 *   - SaaS plans and feature flags
 *   - the shared exercise library every gym can read
 *   - two complete demo gyms with DELIBERATELY IDENTICAL data, which is
 *     what makes the tenant isolation suite meaningful: same member names,
 *     same phone numbers, same member codes, same invoice numbers.
 *
 * Runs as the job role, which holds BYPASSRLS. Tenant provisioning is the
 * one legitimate cross-tenant write in the system, and it happens here and
 * in the platform's gym-creation service — nowhere else.
 */

import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLE_MATRIX } from './seed-data/permissions';
import { SHARED_EXERCISES } from './seed-data/exercises';

const url =
  process.env.SEED_DATABASE_URL ??
  process.env.JOBS_DATABASE_URL ??
  process.env.DIRECT_DATABASE_URL;

const prisma = new PrismaClient({ datasources: { db: { url } } });

/**
 * Mirrors financialYear() in packages/core/src/shared/dates.ts. Duplicated
 * rather than imported because core depends on this package, not the other
 * way round. The demo codes below must agree with what the app will allocate
 * next, so they are derived from the seeded dates, never hardcoded.
 */
function financialYear(date: Date): string {
  const year = date.getUTCFullYear();
  const startYear = date.getUTCMonth() + 1 >= 4 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/**
 * The demo gyms below are fabricated: invented members, invoices and
 * payments. They belong in a developer's database and in CI, where the
 * isolation suite needs two tenants holding deliberately identical data.
 * They do not belong in a database serving real gyms, where they would show
 * up as fake members and fake money in the platform's own reporting -- and
 * `pnpm db:seed` is one careless command away from putting them there.
 *
 * The signal worth trusting is the host, not NODE_ENV, which nobody
 * remembers to set when running a one-off script. A local database is a
 * developer's; anything else is somebody's live data until stated
 * otherwise. A connection string we cannot parse counts as not local, so
 * the unreadable case fails closed.
 *
 * Only the demo gyms are gated. The reference data above them -- the
 * permission registry, the system roles, the plans, the shared exercise
 * library -- is idempotent and is meant to be re-run against production
 * whenever it changes.
 */
const LOCAL_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  'host.docker.internal',
]);

function databaseHost(connectionString: string | undefined): string {
  if (!connectionString) return 'unknown';
  try {
    return new URL(connectionString).hostname.replace(/^\[|\]$/g, '') || 'unknown';
  } catch {
    return 'unknown';
  }
}

const host = databaseHost(url);
const hostIsLocal = LOCAL_HOSTS.has(host);
const demoTenantsAllowed = hostIsLocal || process.env.SEED_DEMO_TENANTS === 'yes';

const log = (msg: string) => process.stdout.write(`  ${msg}\n`);

async function seedPermissions() {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      create: {
        key: permission.key,
        domain: permission.domain,
        resource: permission.resource,
        action: permission.action,
        label: permission.label,
        isSensitive: permission.isSensitive ?? false,
      },
      update: {
        domain: permission.domain,
        resource: permission.resource,
        action: permission.action,
        label: permission.label,
        isSensitive: permission.isSensitive ?? false,
      },
    });
  }
  log(`${PERMISSIONS.length} permissions`);
}

async function seedSystemRoles() {
  for (const role of ROLE_MATRIX) {
    const existing = await prisma.role.findFirst({
      where: { organizationId: null, key: role.key },
    });

    const record = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: {
            name: role.name,
            description: role.description,
            rank: role.rank,
            isSystem: true,
            isPlatform: role.isPlatform ?? false,
          },
        })
      : await prisma.role.create({
          data: {
            organizationId: null,
            key: role.key,
            name: role.name,
            description: role.description,
            rank: role.rank,
            isSystem: true,
            isPlatform: role.isPlatform ?? false,
          },
        });

    await prisma.rolePermission.deleteMany({ where: { roleId: record.id } });
    await prisma.rolePermission.createMany({
      data: Object.entries(role.grants).map(([permissionKey, scope]) => ({
        organizationId: null,
        roleId: record.id,
        permissionKey,
        scope,
      })),
      skipDuplicates: true,
    });

    log(`role ${role.key.padEnd(14)} ${Object.keys(role.grants).length} permissions`);
  }
}

async function seedPlatformPlans() {
  const plans = [
    {
      key: 'STARTER', name: 'Starter', monthlyPrice: 1499, annualPrice: 14990,
      maxMembers: 200, maxBranches: 1, maxStaff: 5, maxStorageMb: 2048,
      whatsappCredits: 1000, trialDays: 7, displayOrder: 1,
      tagline: 'One branch, up to 200 members',
      features: ['members', 'memberships', 'attendance', 'billing', 'whatsapp', 'member_app'],
    },
    {
      key: 'GROWTH', name: 'Growth', monthlyPrice: 2999, annualPrice: 29990,
      maxMembers: 750, maxBranches: 2, maxStaff: 15, maxStorageMb: 10240,
      whatsappCredits: 5000, trialDays: 7, displayOrder: 2,
      tagline: 'Two branches, CRM and classes',
      features: ['members', 'memberships', 'attendance', 'billing', 'whatsapp', 'member_app',
                 'crm', 'classes', 'workouts', 'inventory', 'reports'],
    },
    {
      key: 'PROFESSIONAL', name: 'Professional', monthlyPrice: 5999, annualPrice: 59990,
      maxMembers: 2500, maxBranches: 5, maxStaff: 50, maxStorageMb: 51200,
      whatsappCredits: 20000, trialDays: 7, displayOrder: 3,
      tagline: 'Multi-branch, video library, white-label',
      features: ['members', 'memberships', 'attendance', 'billing', 'whatsapp', 'member_app',
                 'crm', 'classes', 'workouts', 'inventory', 'reports', 'video', 'payroll',
                 'white_label', 'advanced_analytics'],
    },
    {
      key: 'ENTERPRISE', name: 'Enterprise', monthlyPrice: 11999, annualPrice: 119990,
      maxMembers: null, maxBranches: null, maxStaff: null, maxStorageMb: 204800,
      whatsappCredits: 100000, trialDays: 7, displayOrder: 4,
      tagline: 'Unlimited scale, custom domain, priority support',
      features: ['members', 'memberships', 'attendance', 'billing', 'whatsapp', 'member_app',
                 'crm', 'classes', 'workouts', 'inventory', 'reports', 'video', 'payroll',
                 'white_label', 'advanced_analytics', 'custom_domain', 'api_access',
                 'priority_support'],
    },
  ];

  for (const plan of plans) {
    await prisma.platformPlan.upsert({
      where: { key: plan.key },
      create: plan,
      update: plan,
    });
  }
  log(`${plans.length} SaaS plans`);
}

async function seedFeatureFlags() {
  const flags = [
    { key: 'linkedin_integration', name: 'LinkedIn integration', defaultOn: false },
    { key: 'kiosk_mode', name: 'Reception kiosk mode', defaultOn: true },
    { key: 'member_self_renewal', name: 'Member self-service renewal', defaultOn: true },
    { key: 'progress_photos', name: 'Progress photographs', defaultOn: false },
    { key: 'bulk_whatsapp', name: 'Bulk WhatsApp campaigns', defaultOn: true },
  ];
  for (const flag of flags) {
    await prisma.featureFlag.upsert({ where: { key: flag.key }, create: flag, update: flag });
  }
  log(`${flags.length} feature flags`);
}

async function seedSharedExercises() {
  /**
   * Keyed by name within the shared set, and updated rather than skipped.
   *
   * The first version of this seeded twelve rows whose instructions read
   * "Replace with your own coaching notes", and because it only ever
   * created what was missing, re-running it never fixed them. A gym that
   * had already been seeded would have kept that placeholder for ever.
   */
  let created = 0;
  let updated = 0;

  for (const exercise of SHARED_EXERCISES) {
    const slug = exercise.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const existing = await prisma.exercise.findFirst({
      where: { organizationId: null, name: exercise.name },
      select: {
        id: true,
        instructions: true,
        cautions: true,
        category: true,
        dos: true,
        donts: true,
      },
    });

    if (!existing) {
      await prisma.exercise.create({
        data: {
          organizationId: null,
          name: exercise.name,
          slug,
          muscleGroup: exercise.muscleGroup,
          secondaryMuscles: exercise.secondaryMuscles,
          equipment: exercise.equipment,
          difficulty: exercise.difficulty,
          category: exercise.category,
          instructions: exercise.instructions,
          cautions: exercise.cautions,
          dos: exercise.dos,
          donts: exercise.donts,
        },
      });
      created += 1;
      continue;
    }

    const sameLines = (stored: string[], wanted: string[]) =>
      stored.length === wanted.length && stored.every((line, i) => line === wanted[i]);

    const stale =
      existing.instructions !== exercise.instructions ||
      existing.cautions !== exercise.cautions ||
      existing.category !== exercise.category ||
      !sameLines(existing.dos, exercise.dos) ||
      !sameLines(existing.donts, exercise.donts);

    if (stale) {
      await prisma.exercise.update({
        where: { id: existing.id },
        data: {
          muscleGroup: exercise.muscleGroup,
          secondaryMuscles: exercise.secondaryMuscles,
          equipment: exercise.equipment,
          difficulty: exercise.difficulty,
          category: exercise.category,
          instructions: exercise.instructions,
          cautions: exercise.cautions,
          dos: exercise.dos,
          donts: exercise.donts,
        },
      });
      updated += 1;
    }
  }

  /**
   * Shared rows this library no longer lists are retired, not deleted.
   *
   * The first stub seeded a "Barbell Squat" and a "Bicep Curl" that the
   * real library names differently. Deleting them would break any plan a
   * gym had already built on them; leaving them alone would leave two
   * entries reading "Replace with your own coaching notes" in everybody's
   * library for ever. Retiring hides them from the picker and keeps every
   * existing plan intact.
   */
  const keep = SHARED_EXERCISES.map((exercise) => exercise.name);
  const { count: retired } = await prisma.exercise.updateMany({
    where: { organizationId: null, isActive: true, name: { notIn: keep } },
    data: { isActive: false },
  });

  log(
    `${SHARED_EXERCISES.length} shared exercises (${created} new, ${updated} refreshed` +
      `${retired > 0 ? `, ${retired} retired` : ''})`,
  );
}

// ---------------------------------------------------------- demo tenants --

interface DemoGymSpec {
  slug: string;
  name: string;
  ownerEmail: string;
  branchName: string;
}

/**
 * Both demo gyms get the SAME member name, phone, member code, plan name and
 * invoice number. If anything leaks between tenants, the isolation tests see
 * two rows where there must be one.
 */
async function seedDemoGym(spec: DemoGymSpec) {
  const existing = await prisma.organization.findUnique({ where: { slug: spec.slug } });
  if (existing) {
    log(`gym ${spec.slug} already present, skipping`);
    return existing.id;
  }

  const starter = await prisma.platformPlan.findUniqueOrThrow({ where: { key: 'GROWTH' } });

  const org = await prisma.organization.create({
    data: {
      name: spec.name,
      slug: spec.slug,
      legalName: `${spec.name} Private Limited`,
      status: 'ACTIVE',
      ownerEmail: spec.ownerEmail,
      settings: {
        create: {
          gstin: '27AAAAA0000A1Z5',
          contactEmail: spec.ownerEmail,
          contactPhone: '02412345678',
          memberCodePrefix: 'M',
          memberCodeNextNumber: 2,
        },
      },
      branding: { create: { displayName: spec.name } },
      tenantSubscription: {
        create: {
          platformPlanId: starter.id,
          status: 'ACTIVE',
          billingCycle: 'MONTHLY',
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 864e5),
        },
      },
    },
  });

  const branch = await prisma.branch.create({
    data: {
      organizationId: org.id,
      name: spec.branchName,
      code: 'MAIN',
      city: 'Chhatrapati Sambhajinagar',
      state: 'Maharashtra',
      isPrimary: true,
    },
  });

  const taxRate = await prisma.taxRate.create({
    data: {
      organizationId: org.id,
      name: 'GST 18%',
      percentage: 18,
      components: { cgst: 9, sgst: 9 },
      isDefault: true,
    },
  });

  // --- staff, one per system role ---------------------------------------
  const roleKeys = ['GYM_OWNER', 'GYM_MANAGER', 'RECEPTIONIST', 'TRAINER', 'ACCOUNTANT'] as const;
  const orgUserByRole = new Map<string, string>();

  for (const roleKey of roleKeys) {
    const role = await prisma.role.findFirstOrThrow({
      where: { organizationId: null, key: roleKey },
    });
    const email =
      roleKey === 'GYM_OWNER'
        ? spec.ownerEmail
        : `${roleKey.toLowerCase()}@${spec.slug}.example.com`;

    const user = await prisma.user.create({
      data: {
        email,
        fullName: `${roleKey.replace('_', ' ').toLowerCase()} (${spec.slug})`,
        status: 'ACTIVE',
        // No password is seeded. Accounts are activated through the invitation
        // flow, so no demo credential can ever reach production.
      },
    });

    const orgUser = await prisma.orgUser.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        roleId: role.id,
        status: 'ACTIVE',
        acceptedAt: new Date(),
        branches: { create: { organizationId: org.id, branchId: branch.id } },
        staffProfile: {
          create: {
            organizationId: org.id,
            designation: role.name,
            employeeCode: `E-${roleKey}`,
            joiningDate: new Date('2026-01-15'),
            salaryAmount: roleKey === 'GYM_OWNER' ? null : 25000,
          },
        },
      },
    });
    orgUserByRole.set(roleKey, orgUser.id);
  }

  // --- plan, member, subscription, invoice, payment, attendance ----------
  const plan = await prisma.membershipPlan.create({
    data: {
      organizationId: org.id,
      name: 'Monthly Membership',
      description: 'Full gym access, one month',
      category: 'GENERAL',
      durationUnit: 'MONTH',
      durationValue: 1,
      price: 1500,
      taxRateId: taxRate.id,
      graceDays: 3,
      planBranches: { create: { organizationId: org.id, branchId: branch.id } },
    },
  });

  const member = await prisma.member.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      memberCode: 'M00001',
      firstName: 'Rahul',
      lastName: 'Sharma',
      phone: '9876543210',
      email: `rahul.sharma@${spec.slug}.example.com`,
      gender: 'MALE',
      dateOfBirth: new Date('1994-06-12'),
      joiningDate: new Date('2026-10-01'),
      status: 'ACTIVE',
      fitnessGoals: ['Weight loss', 'General fitness'],
      assignedTrainerOrgUserId: orgUserByRole.get('TRAINER'),
      emergencyContactName: 'Priya Sharma',
      emergencyContactPhone: '9876543211',
    },
  });

  const startDate = new Date('2026-11-01');
  const fy = financialYear(startDate);
  const endDate = new Date('2026-11-30');

  const subscription = await prisma.subscription.create({
    data: {
      organizationId: org.id,
      memberId: member.id,
      planId: plan.id,
      branchId: branch.id,
      status: 'ACTIVE',
      startDate,
      endDate,
      graceUntil: new Date('2026-12-03'),
      listPrice: 1500,
      taxableAmount: 1271.19,
      taxAmount: 228.81,
      totalAmount: 1500,
      paidAmount: 1500,
      events: {
        create: {
          organizationId: org.id,
          eventType: 'CREATED',
          effectiveDate: startDate,
          amountDelta: 1500,
        },
      },
    },
  });

  await prisma.member.update({
    where: { id: member.id },
    data: { activeSubscriptionId: subscription.id, membershipExpiresAt: endDate },
  });

  // Both counters start at 2 because the demo invoice and the demo receipt
  // below consume 00001 of their series. Seeding a consumed code without
  // advancing its counter makes the gym's FIRST real payment re-allocate
  // 00001 and collide on payments_organizationId_receiptCode_key (P2002) —
  // which is exactly what happened before this block covered RCP.
  await prisma.invoiceSequence.createMany({
    data: [
      {
        organizationId: org.id,
        series: 'INV',
        financialYear: fy,
        prefix: 'INV',
        nextNumber: 2,
      },
      {
        organizationId: org.id,
        series: 'RCP',
        financialYear: fy,
        prefix: 'RCP',
        nextNumber: 2,
      },
    ],
  });

  const invoice = await prisma.invoice.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      memberId: member.id,
      series: 'INV',
      financialYear: fy,
      invoiceNumber: 1,
      invoiceCode: `INV/${fy}/00001`,
      status: 'PAID',
      issueDate: startDate,
      subtotal: 1271.19,
      taxAmount: 228.81,
      total: 1500,
      amountPaid: 1500,
      amountDue: 0,
      lines: {
        create: {
          organizationId: org.id,
          description: 'Monthly Membership — November 2026',
          itemType: 'MEMBERSHIP',
          planId: plan.id,
          subscriptionId: subscription.id,
          quantity: 1,
          unitPrice: 1271.19,
          taxRateId: taxRate.id,
          taxPercentage: 18,
          taxAmount: 228.81,
          lineTotal: 1500,
        },
      },
    },
  });

  await prisma.payment.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      memberId: member.id,
      invoiceId: invoice.id,
      subscriptionId: subscription.id,
      receiptCode: `RCP/${fy}/00001`,
      amount: 1500,
      method: 'UPI',
      status: 'CAPTURED',
      referenceNumber: '432198765432',
      receivedAt: startDate,
    },
  });

  await prisma.attendance.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      memberId: member.id,
      subscriptionId: subscription.id,
      attendanceDate: new Date('2026-11-16'),
      method: 'MEMBER_QR',
      subscriptionStatusAtEntry: 'ACTIVE',
    },
  });

  await prisma.lead.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      fullName: 'Anita Deshmukh',
      phone: '9123456780',
      source: 'INSTAGRAM',
      status: 'FOLLOW_UP',
      nextFollowUpAt: new Date('2026-11-19'),
      assignedToOrgUserId: orgUserByRole.get('RECEPTIONIST'),
      interestedPlanId: plan.id,
    },
  });

  log(`gym ${spec.slug.padEnd(14)} org=${org.id}`);
  return org.id;
}

async function main() {
  process.stdout.write('\nSeeding gym-cloud\n\n');

  process.stdout.write('platform\n');
  await seedPermissions();
  await seedSystemRoles();
  await seedPlatformPlans();
  await seedFeatureFlags();
  await seedSharedExercises();

  process.stdout.write('\ndemo tenants\n');
  if (!demoTenantsAllowed) {
    log(`skipped — ${host} is not a local database`);
    log('set SEED_DEMO_TENANTS=yes to seed fabricated gyms there anyway');
    process.stdout.write('\nDone.\n\n');
    return;
  }

  if (!hostIsLocal) {
    log(`WARNING: writing fabricated gyms to ${host}`);
  }

  await seedDemoGym({
    slug: 'iron-temple',
    name: 'Iron Temple Fitness',
    ownerEmail: 'owner@iron-temple.example.com',
    branchName: 'Iron Temple — Main',
  });
  await seedDemoGym({
    slug: 'pulse-fitness',
    name: 'Pulse Fitness Studio',
    ownerEmail: 'owner@pulse-fitness.example.com',
    branchName: 'Pulse — Main',
  });

  process.stdout.write('\nDone.\n\n');
}

main()
  .catch((error) => {
    process.stderr.write(`\nSeed failed: ${String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
