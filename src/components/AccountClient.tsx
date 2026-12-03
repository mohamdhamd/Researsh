'use client';

import React, { useEffect, useState } from 'react';
import {
  Cloud,
  HardDrive,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  User,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import {
  clearSyncedMediaCache,
  formatBytes,
  useLocalStorageSummary,
} from '@/lib/offline/media-vault';
import { hydrateWorkspaceIntoDexie } from '@/lib/offline/repository';
import type { AuthUser, FolderItem } from '@/types';

export function AccountClient({
  serverUser,
  folders,
}: {
  serverUser: AuthUser | null;
  folders: FolderItem[];
}) {
  const {
    user: contextUser,
    theme,
    toggleTheme,
    logout,
    isOnline,
    isRefreshing,
    pendingCount,
    lastSyncedAt,
    syncNow,
    showToast,
  } = useAppContext();

  const user = contextUser ?? serverUser;
  const storageStats = useLocalStorageSummary(user?.id);
  const [clearingCache, setClearingCache] = useState(false);

  async function handleClearCache() {
    if (!user?.id || clearingCache || storageStats.clearableBytes === 0) return;
    setClearingCache(true);
    try {
      const cleared = await clearSyncedMediaCache(user.id);
      showToast(
        `تم تفريغ كاش ${cleared} ملف متزامن دون حذف أي تعديلات أو ملفات معلقة.`,
        'success'
      );
    } finally {
      setClearingCache(false);
    }
  }

  useEffect(() => {
    if (user?.id && folders.length > 0) {
      void hydrateWorkspaceIntoDexie(user.id, folders, []);
    }
  }, [user?.id, folders]);

  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-[#F3F4F6]">
          إعدادات الحساب والمزامنة
        </h1>
        <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          حالة التخزين المحلي والمزامنة الثنائية وإدارة الجلسة.
        </p>
      </div>

      {/* User Card */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <User className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
              {user.name}
            </p>
            <p
              className="truncate text-sm text-[#6B7280] dark:text-[#9CA3AF]"
              dir="ltr"
            >
              {user.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            محرك Local-First نشط عبر IndexedDB مع حماية تلقائية ضد فقدان التعديلات.
          </span>
        </div>
      </section>

      {/* Sync & Preferences */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3 dark:border-[#262B38] dark:bg-[#12151C]">
        <h2 className="text-base font-bold">المزامنة وتفضيلات العرض</h2>

        <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-sm dark:border-[#262B38] dark:bg-[#1A1E28]">
          <span className="flex items-center gap-2.5 font-medium">
            {isOnline ? (
              <Cloud className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            ) : (
              <WifiOff className="h-4 w-4 text-[#6B7280]" />
            )}
            <span>حالة الاتصال</span>
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
            {isOnline
              ? pendingCount > 0
                ? `${pendingCount} تعديل بانتظار الرفع`
                : 'متصل ومتزامن'
              : `أوفلاين (${pendingCount} معلق)`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void syncNow(true)}
          disabled={isRefreshing}
          className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium hover:bg-[#F3F4F6] disabled:opacity-60 dark:border-[#262B38] dark:bg-[#1A1E28] dark:hover:bg-[#222836]"
        >
          <span className="flex items-center gap-2.5">
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>تحديث ومزامنة كاملة الآن</span>
          </span>
          <span className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
            {lastSyncedAt
              ? new Intl.DateTimeFormat('ar-EG', {
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(lastSyncedAt))
              : 'مزامنة شاملة'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:hover:bg-[#222836]"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
            <span>مظهر الواجهة</span>
          </span>
          <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            {theme === 'dark' ? 'الوضع الداكن' : 'الوضع الفاتح'}
          </span>
        </button>
      </section>

      {/* Offline Media Storage Management */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
          <h2 className="text-base font-bold">إدارة مساحة الخزنة الأوفلاين</h2>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              مرفقات محفوظة ({storageStats.totalFiles})
            </p>
            <p className="mt-1 font-bold tabular-nums">
              {formatBytes(storageStats.totalBytes)}
            </p>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              استهلاك المتصفح الكلي
            </p>
            <p className="mt-1 font-bold tabular-nums">
              {storageStats.browserUsageBytes !== undefined
                ? formatBytes(storageStats.browserUsageBytes)
                : '—'}
            </p>
          </div>
        </div>

        {storageStats.pendingFiles > 0 && (
          <p className="text-xs text-amber-800 dark:text-amber-300">
            يوجد {storageStats.pendingFiles} ملفات محلية بانتظار الرفع للخادم
            ولن تتأثر بتفريغ الكاش.
          </p>
        )}

        <button
          type="button"
          disabled={clearingCache || storageStats.clearableBytes === 0}
          onClick={handleClearCache}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
        >
          <Trash2 className="h-4 w-4" />
          <span>
            تفريغ كاش الملفات المتزامنة ({formatBytes(storageStats.clearableBytes)})
          </span>
        </button>
      </section>

      {/* Sign out */}
      <button
        type="button"
        onClick={() => void logout()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-base font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200"
      >
        <LogOut className="h-4 w-4 rtl:rotate-180" />
        <span>تسجيل الخروج</span>
      </button>
    </div>
  );
}
