'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  FileText,
  FolderOpen,
  PlusCircle,
  Sparkles,
  User,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAppContext();

  const items = [
    {
      href: '/',
      label: 'التقارير',
      icon: FileText,
      isActive: pathname === '/' || (pathname.startsWith('/reports/') && pathname !== '/reports/new'),
    },
    {
      href: '/folders',
      label: 'المجلدات',
      icon: FolderOpen,
      isActive: pathname === '/folders',
    },
    {
      href: '/?ai=1',
      label: 'بالـ AI',
      icon: Sparkles,
      isActive: false,
    },
    {
      href: '/reports/new',
      label: 'جديد',
      icon: PlusCircle,
      isActive: pathname === '/reports/new',
    },
    {
      href: user ? '/account' : '/login',
      label: user ? 'حسابي' : 'الدخول',
      icon: User,
      isActive: pathname === '/account' || pathname === '/login' || pathname === '/signup',
    },
  ];

  return (
    <nav
      aria-label="التنقل السفلي"
      className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] dark:border-[#262B38] dark:bg-[#12151C]/95"
    >
      <div className="grid grid-cols-5 gap-1 px-1.5 py-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => {
                if (
                  item.href === '/?ai=1' &&
                  typeof window !== 'undefined' &&
                  pathname === '/'
                ) {
                  window.dispatchEvent(
                    new CustomEvent('open-ai-report-studio')
                  );
                }
              }}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-medium transition-colors ${
                item.isActive
                  ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28] dark:hover:text-[#F3F4F6]'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
