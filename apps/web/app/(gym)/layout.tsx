import Link from 'next/link';
import { requireSession, holds, planLock } from '@/lib/current-session';
import { SignOutButton } from '@/components/sign-out-button';
import { OrganizationSwitcher } from '@/components/organization-switcher';
import { NavIcon } from '@/components/nav-icons';
import { brandCss } from '@/lib/theme';

/**
 * The gym portal shell.
 *
 * One portal for all five staff roles. Navigation items appear only where
 * the resolved permission set allows them, so a receptionist sees four items
 * and an owner sees all of them — without a single role check in the markup.
 */

import { MobileNav } from './mobile-nav';

interface NavItem {
  href: string;
  label: string;
  /** Key into NAV_ICONS. Never the only label -- it sits beside the text. */
  icon: string;
  /** Omitted for a page any signed-in user may open, such as their own security settings. */
  permission?: string;
  /**
   * Whether the page behind this link exists yet.
   *
   * A navigation item for an unbuilt page is a button that does nothing: the
   * user clicks it, gets a 404, and learns not to trust the menu. Items are
   * flipped to `true` as their phase lands, so the sidebar always describes
   * what the product can actually do today.
   */
  built: boolean;
}

interface NavSection {
  heading: string | null;
  items: NavItem[];
}

const NAVIGATION: NavSection[] = [
  {
    heading: null,
    items: [
      {
        href: '/dashboard',
        icon: 'dashboard',
        label: 'Dashboard',
        permission: 'analytics.dashboard.read',
        built: true,
      },
    ],
  },
  {
    heading: 'Members',
    items: [
      { href: '/members', icon: 'members', label: 'Members', permission: 'members.member.read', built: true },
      {
        href: '/memberships/plans',
        icon: 'plans',
        label: 'Plans',
        permission: 'memberships.plan.read',
        built: true,
      },
      {
        href: '/attendance/today',
        icon: 'attendance',
        label: 'Attendance',
        permission: 'attendance.record.read',
        built: true,
      },
      {
        href: '/attendance/qr',
        icon: 'checkinCode',
        label: 'Check-in code',
        permission: 'attendance.checkin.create',
        built: true,
      },
      {
        href: '/memberships/subscriptions',
        icon: 'subscriptions',
        label: 'Subscriptions',
        permission: 'memberships.subscription.read',
        built: true,
      },
    ],
  },
  {
    heading: 'Money',
    items: [
      {
        href: '/finance/payments',
        icon: 'payments',
        label: 'Payments',
        permission: 'finance.payment.read',
        built: true,
      },
      {
        href: '/finance/invoices',
        icon: 'invoices',
        label: 'Invoices',
        permission: 'finance.invoice.read',
        built: true,
      },
      {
        href: '/finance/expenses',
        icon: 'expenses',
        label: 'Expenses',
        permission: 'finance.expense.read',
        built: true,
      },
      { href: '/reports', icon: 'reports', label: 'Reports', permission: 'finance.report.read', built: true },
      {
        href: '/insights',
        icon: 'insights',
        label: 'Insights',
        permission: 'analytics.report.read',
        built: true,
      },
    ],
  },
  {
    heading: 'Growth',
    items: [
      { href: '/crm/leads', icon: 'enquiries', label: 'Enquiries', permission: 'crm.lead.read', built: true },
      {
        href: '/crm/referrals',
        icon: 'referrals',
        label: 'Referrals',
        permission: 'crm.referral.read',
        built: true,
      },
      {
        href: '/crm/banners',
        icon: 'banners',
        label: 'Banners',
        permission: 'crm.banner.read',
        built: true,
      },
      {
        href: '/communication/announcements',
        icon: 'announcements',
        label: 'Announcements',
        permission: 'comms.campaign.create',
        built: true,
      },
      {
        href: '/communication/compose',
        icon: 'messages',
        label: 'Messages',
        permission: 'comms.message.send',
        built: true,
      },
    ],
  },
  {
    heading: 'Operations',
    items: [
      { href: '/staff', icon: 'team', label: 'Team', permission: 'staff.profile.read', built: true },
      { href: '/staff/rota', icon: 'rota', label: 'Rota', permission: 'staff.attendance.read', built: true },
      { href: '/staff/payroll', icon: 'payroll', label: 'Payroll', permission: 'staff.payroll.read', built: true },
      {
        href: '/fitness/workout-plans',
        icon: 'workouts',
        label: 'Workouts',
        permission: 'fitness.workout.read',
        built: true,
      },
      {
        href: '/fitness/diet-plans',
        icon: 'diet',
        label: 'Diet plans',
        permission: 'fitness.diet.read',
        built: true,
      },
      {
        href: '/fitness/exercises',
        icon: 'exercises',
        label: 'Exercises',
        permission: 'fitness.exercise.read',
        built: true,
      },
      {
        href: '/classes/schedule',
        icon: 'classes',
        label: 'Classes',
        permission: 'classes.class.read',
        built: true,
      },
      {
        href: '/inventory/products',
        icon: 'shop',
        label: 'Shop',
        permission: 'inventory.product.read',
        built: true,
      },
    ],
  },
  {
    heading: 'Settings',
    items: [
      {
        href: '/settings/gym',
        icon: 'gym',
        label: 'Gym details',
        permission: 'org.profile.read',
        built: true,
      },
      { href: '/settings/users', icon: 'access', label: 'Access', permission: 'org.user.read', built: true },
      {
        href: '/settings/branches',
        icon: 'branches',
        label: 'Branches',
        permission: 'org.branch.read',
        built: true,
      },
      {
        href: '/settings/whatsapp',
        icon: 'whatsapp',
        label: 'WhatsApp',
        permission: 'comms.template.read',
        built: true,
      },
      {
        href: '/settings/payments',
        icon: 'onlinePayments',
        label: 'Online payments',
        permission: 'org.integration.read',
        built: true,
      },
      {
        href: '/settings/billing',
        icon: 'billing',
        label: 'Subscription',
        permission: 'org.billing.read',
        built: true,
      },
      {
        href: '/settings/audit',
        icon: 'audit',
        label: 'Activity log',
        permission: 'org.audit.read',
        built: true,
      },
      {
        href: '/settings/export',
        icon: 'export',
        label: 'Export data',
        permission: 'org.export.create',
        built: true,
      },
      {
        href: '/settings/member-list',
        icon: 'members',
        label: 'Replace member list',
        permission: 'members.member.purge',
        built: true,
      },
      { href: '/settings/security', icon: 'security', label: 'Security', built: true },
    ],
  },
];


/**
 * The four destinations that get their own place on the bottom bar.
 *
 * Chosen by what reception touches all day, not by what the sidebar lists
 * first. Anything a role cannot see is dropped and the bar closes up, so a
 * trainer sees three and an owner sees four — never a tab that refuses.
 */
const PRIMARY: Array<{ href: string; label: string; icon: string; permission?: string }> = [
  { href: '/dashboard', label: 'Home', icon: 'home', permission: 'analytics.dashboard.read' },
  { href: '/members', label: 'Members', icon: 'members', permission: 'members.member.read' },
  { href: '/attendance/today', label: 'Check in', icon: 'checkin', permission: 'attendance.record.read' },
  { href: '/finance/payments', label: 'Money', icon: 'money', permission: 'finance.payment.read' },
];

export default async function GymLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession('/dashboard');

  /**
   * Three states per item, not two.
   *
   * Hidden: the role does not allow it, or the page does not exist yet.
   * Open: allowed and built.
   * Locked: allowed by the role, built, and held back only by the plan — so
   * it stays in the sidebar with a lock, because a gym cannot ask for a
   * feature it has never seen, and the page itself explains the plan.
   */
  const sections = NAVIGATION.map((section) => ({
    ...section,
    items: section.items
      .filter((item) => item.built)
      .map((item) => ({
        ...item,
        locked: item.permission ? planLock(session, item.permission) !== null : false,
      }))
      .filter(
        (item) => item.locked || !item.permission || holds(session, item.permission),
      ),
  })).filter((section) => section.items.length > 0);

  const gymName = session.organization?.branding.displayName ?? session.organization?.name ?? '';

  /*
   * The gym's own colour, finally applied.
   *
   * org_branding has carried an accentColor since the first migration and
   * nothing ever read it onto the page, which made white-label a column
   * rather than a feature. It is injected as a style block rather than an
   * inline style because the dark variant needs its own rule: one accent
   * cannot serve both modes, since a colour dark enough to read on white is
   * too dark to read on black.
   *
   * Null for a gym on the default, so the usual case ships no extra bytes.
   */
  const brand = brandCss(session.organization?.branding.accentColor);
  const logoAt = session.organization?.branding.logoUpdatedAt ?? null;

  return (
    <div className="flex min-h-screen bg-canvas">
      {brand && <style dangerouslySetInnerHTML={{ __html: brand }} />}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-line px-4">
          {/*
            The gym's own logo where they have uploaded one, and the initial
            on the accent where they have not. The timestamp in the query
            busts the cache, so a replaced logo shows up at once instead of
            when somebody next clears their browser.
          */}
          {logoAt ? (
            <img
              src={`/api/v1/org/logo?v=${encodeURIComponent(logoAt)}`}
              alt={gymName}
              className="h-7 w-7 shrink-0 rounded-control object-contain"
            />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-accent text-sm font-semibold text-accent-ink">
              {gymName.charAt(0) || 'G'}
            </div>
          )}
          <span className="truncate text-base font-semibold text-ink">{gymName}</span>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto p-3" aria-label="Main">
          {sections.map((section, index) => (
            <div key={section.heading ?? `section-${index}`}>
              {section.heading && (
                <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  {section.heading}
                </p>
              )}
              <ul className="space-y-0.5">
                {section.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="nav-item flex items-center justify-between gap-2"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon name={item.icon} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.locked && (
                        <span
                          className="shrink-0 rounded-full bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-ink-subtle"
                          title="Included in a higher plan"
                        >
                          Locked
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-line p-3">
          <div className="px-3 py-2">
            <p className="truncate text-base font-medium text-ink">{session.user.fullName}</p>
            <p className="truncate text-sm text-ink-muted">{session.role?.name}</p>
          </div>

          {/*
            The platform console had no link anywhere in the product. It was
            reachable only by typing /admin, which meant the person it was
            built for had to already know it existed. Shown to platform
            staff alone — and the page checks for itself, because a hidden
            link is not a permission.
          */}
          {session.user.isPlatformAdmin && (
            <Link
              href="/admin"
              className="mb-1 flex min-h-11 items-center rounded-control px-3 text-base font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              Platform console
            </Link>
          )}

          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 lg:px-6">
          <OrganizationSwitcher
            memberships={session.memberships}
            currentId={session.organization?.id ?? null}
          />
          {session.organization?.status === 'TRIAL' && (
            <span className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
              Trial
            </span>
          )}
        </header>

        {/* Room for the bottom bar, which floats over the page. */}
        <main className="min-w-0 flex-1 p-4 pb-24 lg:p-6 lg:pb-6">{children}</main>
      </div>

      <MobileNav
        primary={PRIMARY.filter(
          (item) => !item.permission || holds(session, item.permission),
        ).map(({ href, label, icon }) => ({ href, label, icon }))}
        sections={sections.map((section) => ({
          heading: section.heading,
          items: section.items.map((item) => ({
            href: item.href,
            label: item.label,
            icon: item.icon,
            locked: item.locked,
          })),
        }))}
        gymName={gymName}
      />
    </div>
  );
}
