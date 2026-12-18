'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Bookmark,
  Brain,
  ExternalLink,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { AiReportStudioModal } from '@/components/ai/AiReportStudioModal';
import { ResumeCourseCard } from '@/components/dashboard/ResumeCourseCard';
import { ReviewReminderStrip } from '@/components/dashboard/ReviewReminderStrip';
import { ImportFileModal } from '@/components/files/ImportFileModal';
import { isReportArchived } from '@/lib/archive';
import type { ConvertedReportPayload } from '@/lib/import-to-tiptap';
import {
  createReportLocalFirst,
  hydrateWorkspaceIntoDexie,
  matchesOfflineSearch,
  patchReportLocalFirst,
  softDeleteReportLocalFirst,
  useLiveUserFolders,
  useLiveUserReports,
} from '@/lib/offline/repository';
import { formatArabicDate, REPORT_STATUS_META } from '@/lib/report-constants';
import type { FolderItem, InboxItem, ReportItem, ReportStatus } from '@/types';

interface DashboardClientProps {
  initialFolders: FolderItem[];
  initialReports: ReportItem[];
  initialInboxItems?: InboxItem[];
  dbError: string | null;
  initialFolderId?: string;
  initialStatus?: string;
  initialSearch?: string;
  initialView?: 'active' | 'archive';
}

export function DashboardClient({
  initialFolders,
  initialReports,
  initialInboxItems = [],
  dbError,
  initialFolderId = 'all',
  initialStatus = 'all',
  initialSearch = '',
  initialView = 'active',
}: DashboardClientProps) {
  const router = useRouter();
  const { user, isOnline, showToast } = useAppContext();

  useEffect(() => {
    if (
      user?.id &&
      (initialFolders.length > 0 ||
        initialReports.length > 0 ||
        initialInboxItems.length > 0)
    ) {
      void hydrateWorkspaceIntoDexie(
        user.id,
        initialFolders,
        initialReports,
        initialInboxItems
      );
    }
  }, [user?.id, initialFolders, initialReports, initialInboxItems]);

  const { folders } = useLiveUserFolders(user?.id, initialFolders);
  const { reports } = useLiveUserReports(user?.id, initialReports);

  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [folderFilter, setFolderFilter] = useState(initialFolderId);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [archiveView, setArchiveView] = useState<'active' | 'archive'>(
    initialView
  );
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [fileImportModalOpen, setFileImportModalOpen] = useState(false);
  const [aiPrefillText, setAiPrefillText] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ReportItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setFolderFilter(initialFolderId);
  }, [initialFolderId]);

  useEffect(() => {
    setStatusFilter(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    setArchiveView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('ai') === '1') {
      setImportModalOpen(true);
      params.delete('ai');
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        nextSearch ? `${window.location.pathname}?${nextSearch}` : window.location.pathname
      );
    }

    const onOpenStudio = () => setImportModalOpen(true);
    window.addEventListener('open-ai-report-studio', onOpenStudio);
    return () => {
      window.removeEventListener('open-ai-report-studio', onOpenStudio);
    };
  }, []);

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderItem>();
    for (const folder of folders) {
      map.set(folder.clientId, folder);
      map.set(folder._id, folder);
    }
    return map;
  }, [folders]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let studying = 0;
    let archivedCount = 0;
    for (const rep of reports) {
      const archived = isReportArchived(rep);
      if (archived) {
        archivedCount += 1;
      } else {
        activeCount += 1;
        if (rep.status === 'studying') studying += 1;
      }
    }
    return {
      total: reports.length,
      activeCount,
      studying,
      archivedCount,
      foldersCount: folders.length,
    };
  }, [reports, folders.length]);

  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      const archived = isReportArchived(rep);
      if (archiveView === 'active' && archived) return false;
      if (archiveView === 'archive' && !archived) return false;

      if (folderFilter !== 'all') {
        if (folderFilter === 'unfiled') {
          if (rep.folderId) return false;
        } else if (rep.folderId !== folderFilter) {
          const matchedFolder = folderMap.get(folderFilter);
          if (
            !matchedFolder ||
            (rep.folderId !== matchedFolder.clientId &&
              rep.folderId !== matchedFolder._id)
          ) {
            return false;
          }
        }
      }

      if (statusFilter !== 'all' && rep.status !== statusFilter) {
        return false;
      }

      if (!matchesOfflineSearch(rep, searchQuery)) {
        return false;
      }

      return true;
    });
  }, [reports, archiveView, folderFilter, statusFilter, searchQuery, folderMap]);

  async function handleToggleArchiveReport(report: ReportItem) {
    if (!user?.id) return;
    const nextArchived = !isReportArchived(report);
    const updated = await patchReportLocalFirst({
      userId: user.id,
      clientId: report.clientId,
      patch: { isArchived: nextArchived },
    });
    if (updated) {
      showToast(
        nextArchived
          ? 'تم نقل التقرير إلى الأرشيف ✓'
          : 'تم إرجاع التقرير لقائمة المذاكرة النشطة ✓',
        'success'
      );
    }
  }

  const hasActiveFilters =
    folderFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== '';

  function resetFilters() {
    setFolderFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    router.replace('/');
  }

  async function handleImportCreate(
    payload: ConvertedReportPayload & { folderId: string | null }
  ): Promise<boolean> {
    if (!user?.id) {
      showToast('يرجى تسجيل الدخول أولًا.', 'error');
      return false;
    }

    try {
      const created = await createReportLocalFirst({
        userId: user.id,
        title: payload.title,
        summary: payload.summary,
        structuredSummary: payload.structuredSummary ?? null,
        tags: payload.tags,
        status: payload.status,
        folderId: payload.folderId,
        contentJson: payload.contentJson,
        plainText: payload.plainText,
        references: payload.references,
        notes: payload.notes,
        attachments: payload.attachments,
        recallCards: payload.recallCards,
        personalDecision: payload.personalDecision ?? '',
      });

      setImportModalOpen(false);
      showToast(
        isOnline
          ? 'تم استيراد التقرير محليًا وجارٍ المزامنة.'
          : 'تم استيراد التقرير أوفلاين — سيُرفع عند عودة الاتصال.',
        'success'
      );
      router.push(`/reports/${encodeURIComponent(created.clientId)}`);
      return true;
    } catch {
      showToast('تعذر حفظ التقرير محليًا.', 'error');
      return false;
    }
  }

  async function confirmSoftDelete() {
    if (!user?.id || !deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await softDeleteReportLocalFirst({
        userId: user.id,
        clientId: deleteTarget.clientId,
      });
      showToast('تم نقل التقرير إلى سجل المحذوفات محليًا.', 'success');
      setDeleteTarget(null);
    } catch {
      showToast('تعذر حذف التقرير محليًا.', 'error');
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#111827] dark:text-[#F3F4F6]">
            مكتبة الأبحاث والتقارير
          </h1>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            نظّم أبحاثك ومصادرك وملاحظاتك البحثية في مجلدات مصنفة وحالات متابعة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/folders"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
          >
            <FolderOpen className="h-4 w-4 shrink-0" />
            <span>المجلدات</span>
          </Link>
          <button
            type="button"
            onClick={() => setFileImportModalOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
          >
            <FileUp className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>استيراد ملف (.txt / .json)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAiPrefillText(undefined);
              setImportModalOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-4 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>إنشاء بالـ AI</span>
          </button>
          <Link
            href="/reports/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11] dark:hover:bg-[#2DD4BF]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>تقرير جديد</span>
          </Link>
        </div>
      </div>

      {/* DB Warning State if any */}
      {dbError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">تنبيه اتصال قاعدة البيانات</p>
              <p className="mt-0.5 opacity-90">{dbError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="min-h-11 shrink-0 rounded-xl border border-amber-300 bg-white px-4 text-sm font-medium text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-100"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Calm KPI Summary Strip */}
      <section aria-label="ملخص الأبحاث" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setArchiveView('active');
            setStatusFilter('all');
          }}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-start transition-colors hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#12151C] dark:hover:border-[#14B8A6]/40"
        >
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            تقارير نشطة للمذاكرة
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
            {stats.activeCount}
          </p>
        </button>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            قيد الدراسة الآن
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {stats.studying}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setArchiveView('archive');
            setStatusFilter('all');
          }}
          className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-start transition-colors hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#12151C] dark:hover:border-[#14B8A6]/40"
        >
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            في الأرشيف (المكتملة)
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#0F766E] dark:text-[#14B8A6]">
            {stats.archivedCount}
          </p>
        </button>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
          <p className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            المجلدات النشطة
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#111827] dark:text-[#F3F4F6]">
            {stats.foldersCount}
          </p>
        </div>
      </section>

      {/* Quick Resume Active Course Lesson */}
      <ResumeCourseCard userId={user?.id} />

      {/* 7-Day Active Recall Reminder Strip */}
      <ReviewReminderStrip reports={reports} />

      {/* Active vs Archive Segmented Tabs */}
      <div
        role="tablist"
        aria-label="تصفية النشطة والأرشيف"
        className="inline-flex w-full sm:w-auto rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6] p-1 dark:border-[#262B38] dark:bg-[#1A1E28]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={archiveView === 'active'}
          onClick={() => {
            setArchiveView('active');
            if (statusFilter === 'completed') setStatusFilter('all');
          }}
          className={`flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            archiveView === 'active'
              ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
              : 'text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" />
          <span>قيد المذاكرة والنشطة</span>
          <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-xs tabular-nums dark:bg-[#14B8A6]/15">
            {stats.activeCount}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={archiveView === 'archive'}
          onClick={() => {
            setArchiveView('archive');
            setStatusFilter('all');
          }}
          className={`flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            archiveView === 'archive'
              ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
              : 'text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
          }`}
        >
          <Archive className="h-4 w-4 shrink-0" />
          <span>الأرشيف</span>
          <span className="rounded-full bg-[#E5E7EB] px-2 py-0.5 text-xs tabular-nums text-[#374151] dark:bg-[#262B38] dark:text-[#D1D5DB]">
            {stats.archivedCount}
          </span>
        </button>
      </div>

      {/* Search & Filters Bar */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في العناوين والملخصات والوسوم..."
              aria-label="البحث في التقارير"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] ps-10 pe-3.5 text-base text-[#111827] outline-none transition-colors focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
            />
          </div>

          {/* Mobile Filter Trigger */}
          <button
            type="button"
            onClick={() => setMobileFilterOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium text-[#111827] lg:hidden dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>تصفية حسب المجلد والحالة</span>
          </button>

          {/* Desktop Inline Filters */}
          <div className="hidden lg:flex lg:items-center lg:gap-2.5 shrink-0">
            <select
              aria-label="تصفية حسب المجلد"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="min-h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-sm text-[#111827] outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <option value="all">كل المجلدات</option>
              <option value="unfiled">غير مصنف</option>
              {folders.map((folder) => (
                <option key={folder.clientId} value={folder.clientId}>
                  {folder.name}
                </option>
              ))}
            </select>

            <select
              aria-label="تصفية حسب الحالة"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-11 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-sm text-[#111827] outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <option value="all">كل الحالات</option>
              <option value="new">جديد</option>
              <option value="studying">قيد الدراسة</option>
              <option value="completed">مكتمل</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 rounded-xl px-3 text-sm font-medium text-[#0F766E] hover:bg-[#0F766E]/10 dark:text-[#14B8A6]"
              >
                مسح الفلاتر
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Reports Grid or Empty State */}
      {filteredReports.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-14 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <FileText className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
            {reports.length === 0
              ? 'لا توجد تقارير محفوظة بعد'
              : hasActiveFilters
              ? 'لا توجد نتائج مطابقة للبحث'
              : archiveView === 'archive'
              ? 'الأرشيف فارغ حاليًا'
              : 'رائع! خلّصت كل تقاريرك النشطة'}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            {reports.length === 0
              ? 'ابدأ بإضافة أول تقرير بحثي لتنظيم محتواه ومراجعه وملاحظاتك في مكان واحد.'
              : hasActiveFilters
              ? 'جرّب تعديل كلمات البحث أو إزالة فلاتر المجلد والحالة لعرض باقي التقارير.'
              : archiveView === 'archive'
              ? 'أي تقرير تعلّم عليه "مكتمل" أو تضغط على زر الأرشفة سينتقل هنا تلقائيًا للرجوع له في أي وقت.'
              : 'كل تقاريرك المكتملة محفوظة بأمان في الأرشيف، وتقدر تبدأ تقرير جديد أو تسترجع تقرير للمراجعة.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {!hasActiveFilters && archiveView === 'active' && stats.archivedCount > 0 ? (
              <button
                type="button"
                onClick={() => setArchiveView('archive')}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <Archive className="h-4 w-4" />
                <span>فتح الأرشيف ({stats.archivedCount})</span>
              </button>
            ) : null}
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                عرض كل التقارير
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-4 text-sm font-semibold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
            >
              <Sparkles className="h-4 w-4" />
              <span>إنشاء بالـ AI</span>
            </button>
            <Link
              href="/reports/new"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء تقرير جديد</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredReports.map((report) => {
            const folder = report.folderId
              ? folderMap.get(report.folderId)
              : undefined;
            const statusMeta =
              REPORT_STATUS_META[report.status as ReportStatus] ??
              REPORT_STATUS_META.new;

            return (
              <article
                key={report.clientId}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5 shadow-xs transition-colors hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#12151C] dark:hover:border-[#14B8A6]/40"
              >
                <div>
                  {/* Top Badges */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 text-xs font-medium text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: folder?.color ?? '#9CA3AF' }}
                      />
                      <span className="max-w-[130px] truncate">
                        {folder?.name ?? 'غير مصنف'}
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {report.syncStatus === 'pending' && (
                        <span
                          title="بانتظار الرفع للخادم"
                          className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                        >
                          معلق
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>
                  </div>

                  {/* Title & Summary */}
                  <Link href={`/reports/${encodeURIComponent(report.clientId)}`}>
                    <h2 className="line-clamp-2 text-base font-bold leading-snug text-[#111827] hover:text-[#0F766E] dark:text-[#F3F4F6] dark:hover:text-[#14B8A6]">
                      {report.title}
                    </h2>
                  </Link>

                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                    {report.summary || 'لا يوجد ملخص مضاف لهذا التقرير حتى الآن.'}
                  </p>

                  {/* Tags */}
                  {report.tags.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {report.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-lg bg-[#F3F4F6] px-2 py-0.5 text-xs text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Metadata + Visible Touch Actions */}
                <div className="mt-4 border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Bookmark className="h-3.5 w-3.5" />
                        {report.references.length} مرجع
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <StickyNote className="h-3.5 w-3.5" />
                        {report.notes.length} ملاحظة
                      </span>
                      {(report.recallCards?.length ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <Brain className="h-3.5 w-3.5" />
                          {report.recallCards.length} بطاقة
                        </span>
                      )}
                    </div>
                    <time className="tabular-nums">
                      {formatArabicDate(report.updatedAt)}
                    </time>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/reports/${encodeURIComponent(report.clientId)}`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E]/10 px-3 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/15 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6] dark:hover:bg-[#14B8A6]/25"
                    >
                      <ExternalLink className="h-4 w-4 shrink-0" />
                      <span>فتح التقرير</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => void handleToggleArchiveReport(report)}
                      aria-label={
                        archiveView === 'archive'
                          ? `إرجاع تقرير ${report.title} للمذاكرة`
                          : `أرشفة تقرير ${report.title}`
                      }
                      title={
                        archiveView === 'archive'
                          ? 'إرجاع لقائمة المذاكرة'
                          : 'نقل للأرشيف'
                      }
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF] dark:hover:text-[#14B8A6]"
                    >
                      {archiveView === 'archive' ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(report)}
                      aria-label={`حذف تقرير ${report.title}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-rose-700 transition-colors hover:bg-rose-50 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Mobile BottomSheet Filters */}
      <BottomSheet
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title="تصفية التقارير"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="mobile-folder-filter"
              className="block text-sm font-medium"
            >
              المجلد
            </label>
            <select
              id="mobile-folder-filter"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <option value="all">كل المجلدات</option>
              <option value="unfiled">غير مصنف</option>
              {folders.map((folder) => (
                <option key={folder.clientId} value={folder.clientId}>
                  {folder.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="mobile-status-filter"
              className="block text-sm font-medium"
            >
              حالة القراءة والدراسة
            </label>
            <select
              id="mobile-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <option value="all">كل الحالات</option>
              <option value="new">جديد</option>
              <option value="studying">قيد الدراسة</option>
              <option value="completed">مكتمل</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  setMobileFilterOpen(false);
                }}
                className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
              >
                مسح الكل
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileFilterOpen(false)}
              className="min-h-11 flex-1 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              تطبيق
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Upgraded AI Report Studio Modal */}
      <AiReportStudioModal
        open={importModalOpen}
        mode="create"
        folders={folders}
        initialRawText={aiPrefillText}
        onClose={() => {
          setImportModalOpen(false);
          setAiPrefillText(undefined);
        }}
        onConfirmCreate={handleImportCreate}
      />

      {/* Universal Client-Side File Importer (.txt, .json, .md) */}
      <ImportFileModal
        open={fileImportModalOpen}
        mode="create"
        folders={folders}
        onClose={() => setFileImportModalOpen(false)}
        onConfirmCreate={handleImportCreate}
        onHandoffToAiStudio={(raw) => {
          setAiPrefillText(raw);
          setImportModalOpen(true);
        }}
      />

      {/* Soft Delete Confirmation Modal */}
      <BottomSheet
        open={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title="تأكيد حذف التقرير"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#D1D5DB]">
            هل تريد حذف التقرير{' '}
            <strong className="text-[#111827] dark:text-[#F3F4F6]">
              «{deleteTarget?.title}»
            </strong>
            ؟ سيتم وضعه في حالة محذوف مبدئيًا (Soft Delete) لضمان سلامة
            المزامنة.
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={confirmSoftDelete}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              <span>نعم، احذف التقرير</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
