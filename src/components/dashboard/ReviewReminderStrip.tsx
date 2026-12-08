'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BellRing, Brain, ChevronLeft, X } from 'lucide-react';
import {
  formatDaysAgoArabic,
  getReportsNeedingReview,
} from '@/lib/review-utils';
import type { ReportItem } from '@/types';

export function ReviewReminderStrip({ reports }: { reports: ReportItem[] }) {
  const [dismissed, setDismissed] = useState(false);

  const dueEntries = useMemo(
    () => getReportsNeedingReview(reports, 7),
    [reports]
  );

  if (dismissed || dueEntries.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="تذكير المراجعة النشطة"
      className="rounded-2xl border border-amber-200 bg-amber-50/85 p-3.5 shadow-xs sm:p-4 dark:border-amber-800/55 dark:bg-amber-950/25"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-800 dark:text-amber-300">
            <BellRing className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
              تقارير بقالك أسبوع مراجعتهاش ({dueEntries.length})
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-[#D1D5DB]">
              مراجعة سريعة لـ 3 دقائق تثبّت المعلومات في ذاكرتك طويلة المدى.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="إخفاء تذكير المراجعة مؤقتًا"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#6B7280] hover:bg-amber-200/40 dark:text-[#9CA3AF] dark:hover:bg-amber-900/40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {dueEntries.slice(0, 6).map(({ report, daysSinceLastReview, cardsCount }) => (
          <Link
            key={report.clientId}
            href={`/reports/${report.clientId}#active-recall`}
            className="flex min-h-12 min-w-[220px] max-w-[280px] shrink-0 items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2.5 transition-colors hover:border-amber-400 dark:border-amber-800/40 dark:bg-[#12151C] dark:hover:border-amber-500"
          >
            <div className="min-w-0 flex-1">
              <p
                dir="auto"
                className="truncate text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
              >
                {report.title}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                <span>{formatDaysAgoArabic(daysSinceLastReview)}</span>
                {cardsCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <Brain className="h-3 w-3" />
                    <span>{cardsCount} بطاقات</span>
                  </span>
                )}
              </div>
            </div>
            <ChevronLeft className="h-4 w-4 shrink-0 text-[#6B7280]" />
          </Link>
        ))}
      </div>
    </section>
  );
}
