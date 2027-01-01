import type { ReactNode } from 'react';

/**
 * The navigation icons.
 *
 * Drawn here as plain geometry rather than pulled from an icon package.
 * Three reasons. A dependency for thirty small shapes is thirty kilobytes
 * and a version to keep up with. These inherit `currentColor`, so the
 * active, muted and locked states need no second set. And an icon set that
 * ships with the app cannot quietly change under it the way a package can.
 *
 * Every shape is built from circles, rectangles, arcs and straight lines on
 * the same 24x24 grid at the same stroke weight, so they read as one family
 * rather than thirty separate drawings. They are deliberately plain objects
 * -- a card, a clock, a bag, a shield. None of them is anybody's logo or
 * brand mark, including the one beside the WhatsApp setting, which is an
 * ordinary speech bubble.
 *
 * An icon is never the only label. Each sits beside its text in the
 * sidebar, because a glyph on its own is a guess: the same bag means shop,
 * orders or stock depending on who is looking.
 */
export const NAV_ICONS: Record<string, ReactNode> = {
  /**
   * The five below belong to the bottom bar and the member app.
   *
   * They were missing for a while and the fallback is a plain dot, so the
   * bar a receptionist uses all day showed four identical circles. A bar
   * navigated by shape is worse than useless when every shape is the same.
   */
  home: (
    <>
      <path d="m3.2 10.6 8.8-7 8.8 7" />
      <path d="M5.4 9v10.5a1.2 1.2 0 0 0 1.2 1.2h10.8a1.2 1.2 0 0 0 1.2-1.2V9" />
      <path d="M9.8 20.7v-6h4.4v6" />
    </>
  ),
  checkin: (
    <>
      <path d="M14 3.4h4.4a1.8 1.8 0 0 1 1.8 1.8v13.6a1.8 1.8 0 0 1-1.8 1.8H14" />
      <path d="M3.8 12h10.4" />
      <path d="m10.6 8.4 3.6 3.6-3.6 3.6" />
    </>
  ),
  money: (
    <>
      <rect x="2.6" y="5.6" width="18.8" height="12.8" rx="2.2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6 9.4v5.2M18 9.4v5.2" />
    </>
  ),
  visits: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.2V12l3.2 1.9" />
    </>
  ),
  workout: (
    <>
      <path d="M3 9.6v4.8M21 9.6v4.8" />
      <rect x="5.6" y="7.8" width="3" height="8.4" rx="1.1" />
      <rect x="15.4" y="7.8" width="3" height="8.4" rx="1.1" />
      <path d="M8.6 12h6.8" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.6" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6" />
    </>
  ),
  members: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.6" />
      <path d="M17.5 20a6 6 0 0 0-2-4.4" />
    </>
  ),
  plans: (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2.2" />
      <path d="M6.5 7.5V5.6a1.6 1.6 0 0 1 1.6-1.6h7.8A1.6 1.6 0 0 1 17.5 5.6v1.9" />
      <path d="M3 12h18" />
    </>
  ),
  attendance: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
      <path d="M8 3v3M16 3v3M3.5 10h17" />
      <path d="m9 15 2 2 4-4" />
    </>
  ),
  checkinCode: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" />
      <path d="M13.5 13.5h3v3h-3zM19 19h1.5v1.5H19zM13.5 20.5h1.5M18 13.5h2.5" />
    </>
  ),
  subscriptions: (
    <>
      <path d="M20.5 11a8.5 8.5 0 0 0-14.6-5.4L3.5 8" />
      <path d="M3.5 13a8.5 8.5 0 0 0 14.6 5.4l2.4-2.4" />
      <path d="M3.5 3.5V8H8M20.5 20.5V16H16" />
    </>
  ),
  payments: (
    <>
      <rect x="2.5" y="6" width="19" height="12.5" rx="2.5" />
      <circle cx="12" cy="12.2" r="2.6" />
      <path d="M6 10v4.5M18 10v4.5" />
    </>
  ),
  invoices: (
    <>
      <path d="M6 3h8.5L19 7.5V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v5h5" />
      <path d="M8.5 13h7M8.5 16.5h4.5" />
    </>
  ),
  expenses: (
    <>
      <rect x="2.5" y="6" width="19" height="12.5" rx="2.5" />
      <path d="M12 9v6" />
      <path d="m9.4 12.4 2.6 2.6 2.6-2.6" />
    </>
  ),
  insights: (
    <>
      <path d="M4 20.5V4" />
      <path d="M4 20.5h16.5" />
      <path d="M7 16.5l4-4.5 3.5 2.5 5-6.5" />
      <circle cx="19.5" cy="8" r="1.6" />
    </>
  ),
  reports: (
    <>
      <path d="M4 20.5V4" />
      <path d="M4 20.5h16.5" />
      <rect x="7.5" y="12" width="3.2" height="5.5" rx="0.8" />
      <rect x="13" y="8" width="3.2" height="9.5" rx="0.8" />
      <rect x="18" y="5" width="3.2" height="12.5" rx="0.8" />
    </>
  ),
  enquiries: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2.4" />
      <path d="m3.5 7 8.5 6 8.5-6" />
    </>
  ),
  referrals: (
    <>
      <circle cx="6" cy="12" r="2.6" />
      <circle cx="18" cy="6" r="2.6" />
      <circle cx="18" cy="18" r="2.6" />
      <path d="m8.4 10.8 7.2-3.6M8.4 13.2l7.2 3.6" />
    </>
  ),
  banners: (
    <>
      <rect x="3" y="5.5" width="18" height="10" rx="2" />
      <path d="M3 9h18" />
      <path d="M7 19h10" />
    </>
  ),
  announcements: (
    <>
      <path d="M4 9.5v5a1.5 1.5 0 0 0 1.5 1.5H8l6.5 4V4L8 8H5.5A1.5 1.5 0 0 0 4 9.5z" />
      <path d="M18 9.5a4 4 0 0 1 0 5" />
    </>
  ),
  messages: (
    <>
      <path d="M20.5 11.5a7.6 7.6 0 0 1-8.2 7.6L6 21l1.4-4.1a7.6 7.6 0 1 1 13.1-5.4z" />
    </>
  ),
  team: (
    <>
      <circle cx="8" cy="8.5" r="2.8" />
      <circle cx="16.5" cy="9.5" r="2.3" />
      <path d="M2.8 19.5a5.4 5.4 0 0 1 10.4 0" />
      <path d="M15 15.4a4.6 4.6 0 0 1 6.2 4.1" />
    </>
  ),
  rota: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7v5.4l3.4 2" />
    </>
  ),
  payroll: (
    <>
      <path d="M3.5 8.5A2.5 2.5 0 0 1 6 6h12.5a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5z" />
      <path d="M3.5 8.5h14" />
      <circle cx="17" cy="13" r="1.3" />
    </>
  ),
  workouts: (
    <>
      <path d="M6.5 9v6M4 10.5v3M17.5 9v6M20 10.5v3" />
      <path d="M6.5 12h11" />
    </>
  ),
  diet: (
    <>
      <path d="M3.5 12.5h17a8.5 8.5 0 0 1-17 0z" />
      <path d="M9 8.5c0-1.4 1.5-1.6 1.5-3M13 8.5c0-1.4 1.5-1.6 1.5-3" />
      <path d="M3 20.5h18" />
    </>
  ),
  exercises: (
    <>
      <circle cx="14.5" cy="4.8" r="2" />
      <path d="M9 21l2.6-5 2.4-2 1-4" />
      <path d="m11.6 16-3.2-2.6 2.6-3.6 3-1.4 3.4 2.6H20" />
      <path d="M8.4 13.4 4.5 15" />
    </>
  ),
  classes: (
    <>
      <rect x="3" y="4.5" width="18" height="16" rx="2.5" />
      <path d="M8 3v3M16 3v3M3.5 10h17" />
      <path d="M8 13.5h2.5M13.5 13.5H16M8 17h2.5M13.5 17H16" />
    </>
  ),
  shop: (
    <>
      <path d="M5 7.5h14l-1.2 12a1.6 1.6 0 0 1-1.6 1.5H7.8a1.6 1.6 0 0 1-1.6-1.5z" />
      <path d="M8.8 7.5V6a3.2 3.2 0 0 1 6.4 0v1.5" />
    </>
  ),
  gym: (
    <>
      <path d="M3.5 20.5V9.2L12 4l8.5 5.2v11.3" />
      <path d="M2.5 20.5h19" />
      <path d="M9.5 20.5v-5.2h5v5.2" />
    </>
  ),
  access: (
    <>
      <circle cx="8.2" cy="8.2" r="4.2" />
      <path d="m11.4 11.4 8 8" />
      <path d="m16.6 16.6-2 2M18.8 18.8l-1.6 1.6" />
    </>
  ),
  branches: (
    <>
      <path d="M12 21.5s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z" />
      <circle cx="12" cy="10.2" r="2.6" />
    </>
  ),
  whatsapp: (
    <>
      <path d="M20.5 11.5a7.6 7.6 0 0 1-8.2 7.6L6 21l1.4-4.1a7.6 7.6 0 1 1 13.1-5.4z" />
      <path d="M9.5 11h5M9.5 14h3" />
    </>
  ),
  onlinePayments: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2.4" />
      <path d="M2.5 10h19" />
      <path d="M6 14.5h3.5" />
    </>
  ),
  billing: (
    <>
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-3-1.8-2.5 1.8L12 19.2 9.5 21 7 19.2 5 21V4a1 1 0 0 1 1-1z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </>
  ),
  audit: (
    <>
      <path d="M5 4.5h14M5 9.5h14M5 14.5h9" />
      <circle cx="17" cy="17.5" r="3.4" />
      <path d="m19.6 20.1 1.6 1.6" />
    </>
  ),
  export: (
    <>
      <path d="M12 3.5v10" />
      <path d="m8.2 10 3.8 3.8L15.8 10" />
      <path d="M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3" />
    </>
  ),
  security: (
    <>
      <path d="M12 3 5 5.8v5.4c0 4.4 2.9 8.3 7 9.6 4.1-1.3 7-5.2 7-9.6V5.8z" />
      <path d="m9.2 12 2 2 3.6-3.6" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </>
  ),
};

/** Falls back to a neutral dot rather than nothing, so a missing key is visible in review but never breaks a row. */
export function NavIcon({ name, className = 'h-[1.15rem] w-[1.15rem]' }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`${className} shrink-0`}
      aria-hidden="true"
    >
      {NAV_ICONS[name] ?? <circle cx="12" cy="12" r="3" />}
    </svg>
  );
}
