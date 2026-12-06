import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ServiceWorker } from '@/components/service-worker';

export const metadata: Metadata = {
  // The product name is configuration, never a literal in the code: a
  // white-label tenant renames the whole application from the environment.
  title: {
    default: process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Management & Fitness Cloud',
    template: `%s · ${process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Cloud'}`,
  },
  description:
    'Run your gym: members, memberships, attendance, payments and reminders in one place.',
  robots: { index: true, follow: true },
  applicationName: process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Cloud',
  formatDetection: { telephone: false },
  manifest: '/manifest.webmanifest',
  /**
   * The home-screen icons.
   *
   * The manifest has listed these since the member app was built and the
   * files were never there, so every one of them 404'd. Android will not
   * offer to install an app whose 192px icon is missing -- the Install
   * prompt simply never appears -- and iPhone, which ignores the manifest
   * and reads `apple-touch-icon` from the markup, fell back to putting a
   * blurry screenshot of the page on the home screen.
   */
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icon-192.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: process.env.NEXT_PUBLIC_APP_NAME ?? 'Gym Cloud',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <body className="min-h-screen">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
