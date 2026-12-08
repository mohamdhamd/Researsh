'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Download,
  HardDrive,
  Headphones,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  WifiOff,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import {
  type BackupRestoreMode,
  exportWorkspaceToJsonFile,
  restoreBackupJsonIntoDexie,
} from '@/lib/backup/full-backup';
import {
  clearSyncedMediaCache,
  formatBytes,
  useLocalStorageSummary,
  useR2CloudStatus,
} from '@/lib/offline/media-vault';
import { clearAllAudioCache } from '@/lib/audio/audio-vault';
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
    setUser,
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
  const r2Status = useR2CloudStatus(isOnline);
  const [clearingCache, setClearingCache] = useState(false);
  const [clearingAudio, setClearingAudio] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('merge_safe');
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  async function handleExportBackup() {
    if (!user?.id || exportingBackup) return;
    setExportingBackup(true);
    try {
      const counts = await exportWorkspaceToJsonFile(user.id);
      showToast(
        `تم تصدير النسخة الاحتياطية (${counts.reportsCount} تقرير، ${counts.foldersCount} مجلد، ${counts.inboxCount} وارد).`,
        'success'
      );
    } catch {
      showToast('تعذر تصدير النسخة الاحتياطية.', 'error');
    } finally {
      setExportingBackup(false);
    }
  }

  async function handleRestoreFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setRestoringBackup(true);
    try {
      const text = await file.text();
      const res = await restoreBackupJsonIntoDexie({
        userId: user.id,
        rawJson: text,
        mode: restoreMode,
      });
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      const { summary } = res;
      showToast(
        `تمت الاستعادة بنجاح ✓ (+${summary.reportsAdded} تقرير، +${summary.foldersAdded} مجلد، +${summary.inboxAdded} وارد).`,
        'success'
      );
    } catch {
      showToast('تعذر قراءة ملف النسخة الاحتياطية.', 'error');
    } finally {
      setRestoringBackup(false);
      if (backupFileRef.current) {
        backupFileRef.current.value = '';
      }
    }
  }

  async function handleClearAudio() {
    if (!user?.id || clearingAudio || storageStats.audioCacheBytes === 0) return;
    setClearingAudio(true);
    try {
      const removed = await clearAllAudioCache(user.id);
      showToast(`تم مسح كاش الصوتيات (${removed} مقطع) بنجاح.`, 'info');
    } finally {
      setClearingAudio(false);
    }
  }

  // Profile Edit State
  const [profileName, setProfileName] = useState(user?.name ?? '');
  const [profileUsername, setProfileUsername] = useState(user?.username ?? '');
  const [profileEmail, setProfileEmail] = useState(user?.email ?? '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!user) return;
    setProfileName(user.name ?? '');
    setProfileUsername(user.username ?? '');
    setProfileEmail(user.email ?? '');
  }, [user]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user || savingProfile) return;
    if (!isOnline) {
      showToast('يتطلب تعديل بيانات الحساب اتصالًا بالإنترنت.', 'info');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName.trim(),
          username: profileUsername.trim().toLowerCase(),
          email: profileEmail.trim().toLowerCase() || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        showToast(data.error ?? 'تعذر تحديث بيانات الحساب.', 'error');
        return;
      }
      setUser(data.user);
      showToast('تم حفظ وتحديث بيانات الحساب بنجاح ✓', 'success');
    } catch {
      showToast('تعذر الاتصال بالخادم لتحديث الحساب.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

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
            <div className="flex flex-wrap items-center gap-2 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              {user.username && (
                <span
                  dir="ltr"
                  className="inline-flex items-center rounded-md bg-[#F3F4F6] px-2 py-0.5 font-mono text-xs font-semibold text-[#111827] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  @{user.username}
                </span>
              )}
              {user.email && (
                <span className="truncate" dir="ltr">
                  {user.email}
                </span>
              )}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="space-y-3 border-t border-[#E5E7EB] pt-4 dark:border-[#262B38]"
        >
          <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
            تحديث بيانات الحساب والدخول السريع
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="profile-username"
                className="block text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]"
              >
                اسم المستخدم (username)
              </label>
              <input
                id="profile-username"
                type="text"
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                value={profileUsername}
                onChange={(e) => setProfileUsername(e.target.value)}
                placeholder="mohamed_h"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-start text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="profile-email"
                className="block text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]"
              >
                البريد الإلكتروني (اختياري)
              </label>
              <input
                id="profile-email"
                type="email"
                dir="ltr"
                autoCapitalize="none"
                autoCorrect="off"
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-start text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="profile-name"
                className="block text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]"
              >
                الاسم المعروض
              </label>
              <input
                id="profile-name"
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>حفظ التعديلات</span>
            </button>
          </div>
        </form>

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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <h2 className="text-base font-bold">إدارة مساحة الخزنة الأوفلاين</h2>
          </div>

          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              r2Status.r2Configured
                ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                : 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
            }`}
          >
            {r2Status.r2Configured
              ? 'متصل بـ R2 ✓'
              : 'وضع محلي فقط'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              مرفقات وصوتيات ({storageStats.totalFiles} ملف)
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
            يوجد {storageStats.pendingFiles} ملفات محلية بانتظار الرفع لـ R2 ولن تتأثر بتفريغ الكاش.
          </p>
        )}

        {storageStats.localOnlyFiles > 0 && (
          <p className="text-xs text-sky-800 dark:text-sky-300">
            يوجد {storageStats.localOnlyFiles} ملفات محفوظة على جهازك فقط (أضف مفاتيح Cloudflare R2 لمزامنتها سحابيًا).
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

        <button
          type="button"
          disabled={clearingAudio || storageStats.audioCacheBytes === 0}
          onClick={handleClearAudio}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
        >
          <Headphones className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
          <span>
            مسح كاش الصوتيات ({formatBytes(storageStats.audioCacheBytes)})
          </span>
        </button>
      </section>

      {/* Full Offline JSON Backup & Safe Merge Restore */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 dark:border-[#262B38] dark:bg-[#12151C]">
        <div>
          <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
            النسخ الاحتياطي والاستعادة (Backup)
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            صدّر كل تقاريرك ومجلداتك وصندوق الوارد وبطاقات المراجعة في ملف JSON واحد على جهازك، أو استعد نسخة سابقة بأمان تام.
          </p>
        </div>

        <button
          type="button"
          disabled={exportingBackup}
          onClick={handleExportBackup}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          {exportingBackup ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4 shrink-0" />
          )}
          <span>تحميل نسخة احتياطية كاملة (.json)</span>
        </button>

        <div className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
          <p className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
            وضع الاستعادة عند اختيار ملف:
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRestoreMode('merge_safe')}
              className={`min-h-11 rounded-xl border px-3 py-2 text-start text-xs transition-colors ${
                restoreMode === 'merge_safe'
                  ? 'border-[#0F766E] bg-[#0F766E]/10 font-bold text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]'
              }`}
            >
              <div>دمج آمن (بدون مسح الحالي)</div>
              <div className="mt-0.5 text-[11px] font-normal opacity-80">
                يضيف الناقص ويحدّث الأقدم فقط
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRestoreMode('duplicate_new')}
              className={`min-h-11 rounded-xl border px-3 py-2 text-start text-xs transition-colors ${
                restoreMode === 'duplicate_new'
                  ? 'border-[#0F766E] bg-[#0F766E]/10 font-bold text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]'
              }`}
            >
              <div>إضافة كنسخ جديدة مستقلة</div>
              <div className="mt-0.5 text-[11px] font-normal opacity-80">
                ينشئ معرفات جديدة لكل المحتوى المستعاد
              </div>
            </button>
          </div>

          <input
            ref={backupFileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={restoringBackup}
            onClick={() => backupFileRef.current?.click()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-60 dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
          >
            {restoringBackup ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4 shrink-0" />
            )}
            <span>استعادة من ملف Backup</span>
          </button>
        </div>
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
