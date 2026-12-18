'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Archive,
  BookMarked,
  FileText,
  FolderOpen,
  GraduationCap,
  Inbox,
  Layers,
  LogOut,
  PlusCircle,
  Sparkles,
  User,
  Zap,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';

const STATUS_ITEMS = [
  { key: 'all', label: 'النشطة الآن' },
  { key: 'new', label: 'جديد' },
  { key: 'studying', label: 'قيد الدراسة' },
  { key: 'archive', label: 'الأرشيف (المكتملة)' },
];

export function DesktopSidebar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, logout, sidebarFolders, openQuickCapture, openInboxCount, focusMode } =
    useAppContext();

  if (!user || focusMode) {
    return null;
  }

  const activeFolder = searchParams.get('folderId') ?? 'all';
  const activeStatus = searchParams.get('status') ?? 'all';
  const activeView = searchParams.get('view') ?? 'active';

  return (
    <aside
      aria-label="القائمة الجانبية"
      className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-e border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C] sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto p-4 gap-6"
    >
      {/* Primary Navigation */}
      <nav className="flex flex-col gap-1">
        <Link
          href="/"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname === '/' && activeFolder === 'all' && activeStatus === 'all'
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" />
          <span>مكتبة التقارير</span>
        </Link>

        <Link
          href="/topics"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname.startsWith('/topics')
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <BookMarked className="h-4 w-4 shrink-0" />
          <span>مواضيع المذاكرة</span>
        </Link>

        <Link
          href="/courses"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname.startsWith('/courses')
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <GraduationCap className="h-4 w-4 shrink-0" />
          <span>الكورسات</span>
        </Link>

        <Link
          href="/reports/new"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname === '/reports/new'
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <PlusCircle className="h-4 w-4 shrink-0" />
          <span>إنشاء تقرير جديد</span>
        </Link>

        <Link
          href="/?ai=1"
          onClick={() => {
            if (typeof window !== 'undefined' && pathname === '/') {
              window.dispatchEvent(new CustomEvent('open-ai-report-studio'));
            }
          }}
          className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/10 dark:text-[#14B8A6] dark:hover:bg-[#14B8A6]/15"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>إنشاء بالـ AI</span>
        </Link>

        <Link
          href="/folders"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname === '/folders'
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <FolderOpen className="h-4 w-4 shrink-0" />
          <span>إدارة المجلدات</span>
        </Link>

        <Link
          href="/inbox"
          className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-sm font-medium transition-colors ${
            pathname === '/inbox'
              ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Inbox className="h-4 w-4 shrink-0" />
            <span>صندوق الوارد</span>
          </span>
          {openInboxCount > 0 && (
            <span className="rounded-full bg-[#0F766E] px-2 py-0.5 text-xs font-bold tabular-nums text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]">
              {openInboxCount}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={openQuickCapture}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-dashed border-[#0F766E]/40 bg-[#F0FDFA]/60 px-3 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#0F766E]/10 dark:text-[#14B8A6]"
        >
          <Zap className="h-4 w-4 shrink-0" />
          <span>التقاط سريع</span>
        </button>
      </nav>

      {/* Status Filter Quick Links */}
      <div className="flex flex-col gap-1.5">
        <p className="px-3 text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
          حسب الحالة
        </p>
        {STATUS_ITEMS.map((item) => {
          const href =
            item.key === 'all'
              ? '/'
              : item.key === 'archive'
              ? '/?view=archive'
              : `/?status=${encodeURIComponent(item.key)}`;
          const active =
            item.key === 'archive'
              ? pathname === '/' && activeView === 'archive' && activeFolder === 'all'
              : pathname === '/' &&
                activeView !== 'archive' &&
                activeStatus === item.key &&
                activeFolder === 'all';
          return (
            <Link
              key={item.key}
              href={href}
              className={`flex min-h-10 items-center justify-between rounded-xl px-3 text-sm transition-colors ${
                active
                  ? 'bg-[#F3F4F6] font-semibold text-[#111827] dark:bg-[#1A1E28] dark:text-[#F3F4F6]'
                  : 'text-[#4B5563] hover:bg-[#F3F4F6] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]'
              }`}
            >
              <span className="flex items-center gap-2">
                {item.key === 'archive' && <Archive className="h-3.5 w-3.5 shrink-0 opacity-75" />}
                <span>{item.label}</span>
              </span>
            </Link>
          );
        })}
      </div>

      {/* Folders Quick List */}
      <div className="flex flex-1 flex-col gap-1.5 min-h-0">
        <div className="flex items-center justify-between px-3">
          <p className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
            المجلدات
          </p>
          <Link
            href="/folders"
            className="text-xs font-medium text-[#0F766E] hover:underline dark:text-[#14B8A6]"
          >
            إدارة
          </Link>
        </div>

        <Link
          href="/?folderId=unfiled"
          className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm transition-colors ${
            pathname === '/' && activeFolder === 'unfiled'
              ? 'bg-[#0F766E]/10 font-medium text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#4B5563] hover:bg-[#F3F4F6] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0 opacity-75" />
          <span className="truncate">غير مصنف</span>
        </Link>

        {sidebarFolders.length === 0 ? (
          <p className="px-3 py-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            لا توجد مجلدات مخصصة بعد
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {sidebarFolders.map((folder) => {
              const active = pathname === '/' && activeFolder === folder.clientId;
              return (
                <Link
                  key={folder.clientId}
                  href={`/?folderId=${encodeURIComponent(folder.clientId)}`}
                  className={`flex min-h-10 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors ${
                    active
                      ? 'bg-[#0F766E]/10 font-medium text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                      : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: folder.color || '#0F766E' }}
                  />
                  <span className="truncate">{folder.name}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Account Footer */}
      <div className="mt-auto border-t border-[#E5E7EB] pt-3 dark:border-[#262B38] flex flex-col gap-1">
        <Link
          href="/account"
          className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm transition-colors ${
            pathname === '/account'
              ? 'bg-[#0F766E]/10 font-medium text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
              : 'text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
          }`}
        >
          <User className="h-4 w-4 shrink-0" />
          <span className="truncate">{user.name}</span>
        </Link>

        <button
          type="button"
          onClick={logout}
          className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
        >
          <LogOut className="h-4 w-4 shrink-0 rtl:rotate-180" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </aside>
  );
}
