'use client';

import Link from 'next/link';
import {
  BookOpenCheck,
  LogIn,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  User,
  Zap,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';

function formatSyncTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function HeaderBar() {
  const {
    user,
    theme,
    toggleTheme,
    isRefreshing,
    syncStatus,
    pendingCount,
    lastSyncedAt,
    syncNow,
    openQuickCapture,
    focusMode,
  } = useAppContext();

  if (focusMode) {
    return null;
  }

  const lastTimeLabel = formatSyncTime(lastSyncedAt);

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-[#E5E7EB] bg-white/90 px-3 sm:px-6 backdrop-blur-md dark:border-[#262B38] dark:bg-[#12151C]/90">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 min-w-0">
        {/* Brand Link */}
        <Link
          href="/"
          className="flex items-center gap-2 min-w-0 min-h-11 rounded-xl transition-colors hover:opacity-90"
        >
          <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]">
            <BookOpenCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-sm sm:text-base font-bold text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap">
              مفكرة الأبحاث
            </span>
            <span className="hidden sm:block truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              تنظيم التقارير والمراجع والملحوظات
            </span>
          </div>
        </Link>

        {/* Actions & Sync Control Row */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user && (
            <>
              {/* Sync Status Badge (Visible on Mobile & Desktop) */}
              <div
                role="status"
                title={
                  lastTimeLabel
                    ? `آخر تحديث: ${lastTimeLabel}`
                    : 'حالة المزامنة المحلية'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap ${
                  syncStatus === 'offline'
                    ? 'border-[#D1D5DB] bg-[#F3F4F6] text-[#4B5563] dark:border-[#374151] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                    : syncStatus === 'pending'
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200'
                    : syncStatus === 'syncing'
                    ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    syncStatus === 'offline'
                      ? 'bg-[#6B7280]'
                      : syncStatus === 'pending'
                      ? 'bg-amber-500'
                      : syncStatus === 'syncing'
                      ? 'bg-sky-500 animate-pulse'
                      : 'bg-emerald-500'
                  }`}
                />
                <span>
                  {syncStatus === 'offline'
                    ? 'أوفلاين'
                    : syncStatus === 'syncing'
                    ? 'مزامنة'
                    : syncStatus === 'pending'
                    ? `${pendingCount} غير متزامن`
                    : 'متزامن'}
                </span>
                {lastTimeLabel && syncStatus === 'synced' && (
                  <span className="hidden xl:inline opacity-75">
                    • {lastTimeLabel}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={openQuickCapture}
                aria-label="التقاط سريع"
                title="التقاط فكرة أو رابط خلال 5 ثوانٍ"
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#F0FDFA] px-2.5 sm:px-3 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/35 dark:bg-[#0F766E]/15 dark:text-[#14B8A6]"
              >
                <Zap className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">التقاط سريع</span>
              </button>

              <Link
                href="/reports/new"
                className="hidden sm:inline-flex items-center gap-1.5 min-h-11 rounded-xl bg-[#0F766E] px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11] dark:hover:bg-[#2DD4BF]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">تقرير جديد</span>
              </Link>

              {/* Explicit Manual Refresh / Sync Button */}
              <button
                type="button"
                onClick={() => void syncNow(true)}
                disabled={isRefreshing}
                aria-label="تحديث البيانات"
                title="تحديث البيانات والمزامنة"
                className="inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 rounded-xl border border-[#E5E7EB] bg-white px-2.5 sm:px-3 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:bg-[#222836]"
              >
                <RefreshCw
                  className={`h-4 w-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
                />
                <span className="hidden md:inline whitespace-nowrap">
                  تحديث البيانات
                </span>
              </button>
            </>
          )}

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === 'dark' ? 'التبديل للوضع الفاتح' : 'التبديل للوضع الداكن'
            }
            title={theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:bg-[#222836]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* User Profile or Login */}
          {user ? (
            <Link
              href="/account"
              className="hidden sm:inline-flex items-center gap-2 min-h-11 min-w-11 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:hover:bg-[#222836]"
              title={
                user.username
                  ? `@${user.username}`
                  : user.email || user.name
              }
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0F766E]/10 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                {user.name.slice(0, 1) || <User className="h-3.5 w-3.5" />}
              </span>
              <span className="max-w-[100px] truncate">{user.name}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="hidden sm:inline-flex items-center gap-1.5 min-h-11 rounded-xl bg-[#0F766E] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <LogIn className="h-4 w-4 shrink-0 rtl:rotate-180" />
              <span className="whitespace-nowrap">دخول</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
