'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, FileQuestion } from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { ResearchEditorWorkspace } from '@/components/editor/ResearchEditorWorkspace';
import {
  hydrateSingleReportIntoDexie,
  useLiveSingleReport,
  useLiveUserFolders,
} from '@/lib/offline/repository';
import type { FolderItem, ReportItem } from '@/types';

export function ReportDetailClient({
  reportId,
  initialReport,
  initialFolders,
  dbError,
}: {
  reportId: string;
  initialReport: ReportItem | null;
  initialFolders: FolderItem[];
  dbError: string | null;
}) {
  const pathname = usePathname();
  const { user, isOnline } = useAppContext();

  // Resolve clientId dynamically when opened from /reports/offline App Shell fallback
  const resolvedId =
    reportId === 'offline' && pathname
      ? pathname.split('/').filter(Boolean).pop() ?? reportId
      : reportId;

  useEffect(() => {
    if (user?.id && initialReport) {
      void hydrateSingleReportIntoDexie(user.id, initialReport, initialFolders);
    }
  }, [user?.id, initialReport, initialFolders]);

  const { report: liveReport } = useLiveSingleReport(user?.id, resolvedId);
  const { folders } = useLiveUserFolders(user?.id, initialFolders);

  const effectiveReport = liveReport !== undefined ? liveReport : initialReport;

  if (liveReport === undefined && !initialReport) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-28 rounded-2xl border border-[#E5E7EB] bg-white animate-pulse dark:border-[#262B38] dark:bg-[#12151C]" />
        <div className="h-72 rounded-2xl border border-[#E5E7EB] bg-white animate-pulse dark:border-[#262B38] dark:bg-[#12151C]" />
      </div>
    );
  }

  if (!effectiveReport) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center shadow-sm dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
          التقرير غير متاح حاليًا
        </h1>
        <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          {dbError && isOnline
            ? dbError
            : 'ربما تم حذف التقرير أو لم تتم مزامنته بعد على هذا الجهاز.'}
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة للمكتبة</span>
        </Link>
      </div>
    );
  }

  return (
    <ResearchEditorWorkspace
      key={effectiveReport.clientId}
      initialReport={effectiveReport}
      folders={folders}
    />
  );
}
