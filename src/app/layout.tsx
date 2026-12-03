import React, { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
import { AppProviders } from '@/components/AppProviders';
import { DesktopSidebar } from '@/components/DesktopSidebar';
import { HeaderBar } from '@/components/HeaderBar';
import { InstallPwaPrompt } from '@/components/InstallPwaPrompt';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { getSessionUser } from '@/lib/auth';
import './globals.css';
import '@/styles/print.css';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'مفكرة الأبحاث | تنظيم التقارير والمراجع',
  description:
    'منصة عربية أوفلاين (Local-First PWA) لحفظ وتنظيم الأبحاث والتقارير العلمية والمراجع والملحوظات.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'مفكرة الأبحاث',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8F9FA' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0D11' },
  ],
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialUser = await getSessionUser();

  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={ibmPlexArabic.variable}
    >
      <body className="font-sans tracking-normal antialiased min-h-[100dvh] bg-[#F8F9FA] text-[#111827] dark:bg-[#0B0D11] dark:text-[#F3F4F6] overflow-x-clip">
        <AppProviders initialUser={initialUser}>
          <div className="flex min-h-[100dvh] flex-col">
            <HeaderBar />

            <div className="mx-auto flex w-full max-w-[1440px] flex-1 min-w-0">
              <Suspense fallback={null}>
                <DesktopSidebar />
              </Suspense>

              <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10">
                <InstallPwaPrompt />
                {children}
              </main>
            </div>

            <MobileBottomNav />
          </div>
        </AppProviders>
      </body>
    </html>
  );
}
