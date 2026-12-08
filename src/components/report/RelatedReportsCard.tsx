'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Link2, Plus, Search, Unlink } from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import { REPORT_STATUS_META } from '@/lib/report-constants';
import type { ReportItem } from '@/types';

export interface RelatedReportsCardProps {
  currentReport: ReportItem;
  allReports: ReportItem[];
  onLinkReport: (targetClientId: string) => Promise<void> | void;
  onUnlinkReport: (targetClientId: string) => Promise<void> | void;
}

export function RelatedReportsCard({
  currentReport,
  allReports,
  onLinkReport,
  onUnlinkReport,
}: RelatedReportsCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const relatedSet = useMemo(
    () => new Set(currentReport.relatedReportIds ?? []),
    [currentReport.relatedReportIds]
  );

  const linkedReports = useMemo(() => {
    return allReports.filter(
      (r) =>
        !r.isDeleted &&
        r.clientId !== currentReport.clientId &&
        (relatedSet.has(r.clientId) || relatedSet.has(r._id))
    );
  }, [allReports, currentReport.clientId, relatedSet]);

  const candidateReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allReports.filter((r) => {
      if (r.isDeleted || r.clientId === currentReport.clientId) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allReports, currentReport.clientId, query]);

  const handleToggleLink = async (target: ReportItem) => {
    setBusyId(target.clientId);
    try {
      const alreadyLinked =
        relatedSet.has(target.clientId) || relatedSet.has(target._id);
      if (alreadyLinked) {
        await onUnlinkReport(target.clientId);
      } else {
        await onLinkReport(target.clientId);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      aria-labelledby="related-reports-heading"
      className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
            <Link2 className="h-4 w-4" />
          </span>
          <div>
            <h2
              id="related-reports-heading"
              className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]"
            >
              تقارير مرتبطة ({linkedReports.length})
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              اربط هذا البحث بتقارير مكملة في مكتبتك (الربط متبادل تلقائيًا).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setQuery('');
            setPickerOpen(true);
          }}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>ربط بتقرير تاني</span>
        </button>
      </div>

      {linkedReports.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-3 text-xs sm:text-sm text-[#6B7280] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
          لا توجد تقارير مرتبطة حتى الآن.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {linkedReports.map((rel) => {
            const statusMeta = REPORT_STATUS_META[rel.status];
            return (
              <div
                key={rel.clientId}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]/80 p-3 dark:border-[#262B38] dark:bg-[#1A1E28]/70"
              >
                <Link
                  href={`/reports/${rel.clientId}`}
                  className="min-w-0 flex-1 space-y-1 hover:opacity-85"
                >
                  <p
                    dir="auto"
                    className="truncate text-sm font-bold text-[#0F766E] dark:text-[#14B8A6]"
                  >
                    {rel.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-[#4B5563] dark:bg-[#12151C] dark:text-[#9CA3AF]">
                      {statusMeta.label}
                    </span>
                    {rel.tags.slice(0, 2).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-[#E5E7EB]/60 px-2 py-0.5 text-xs text-[#4B5563] dark:bg-[#262B38] dark:text-[#9CA3AF]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </Link>

                <button
                  type="button"
                  disabled={busyId === rel.clientId}
                  onClick={() => onUnlinkReport(rel.clientId)}
                  aria-label={`فك ارتباط ${rel.title}`}
                  title="فك الربط"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#6B7280] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9CA3AF] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Unlink className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="اختيار تقرير للربط المتبادل"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              dir="auto"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالعنوان أو الوسم..."
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] ps-10 pe-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          {candidateReports.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              لا توجد تقارير أخرى مطابقة لبحثك.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pe-1">
              {candidateReports.map((cand) => {
                const isLinked =
                  relatedSet.has(cand.clientId) || relatedSet.has(cand._id);
                return (
                  <button
                    key={cand.clientId}
                    type="button"
                    disabled={busyId === cand.clientId}
                    onClick={() => handleToggleLink(cand)}
                    className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition-colors ${
                      isLinked
                        ? 'border-[#0F766E] bg-[#0F766E]/10 dark:border-[#14B8A6] dark:bg-[#14B8A6]/15'
                        : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28] dark:hover:bg-[#222836]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        dir="auto"
                        className="truncate text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
                      >
                        {cand.title}
                      </p>
                      {cand.summary && (
                        <p
                          dir="auto"
                          className="truncate text-xs text-[#6B7280] dark:text-[#9CA3AF]"
                        >
                          {cand.summary}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold ${
                        isLinked
                          ? 'bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                          : 'bg-[#F3F4F6] text-[#374151] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                      }`}
                    >
                      {isLinked ? 'مرتبط ✓' : 'ربط +'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </BottomSheet>
    </section>
  );
}
