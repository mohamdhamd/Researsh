'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileCode,
  FileDown,
  FileJson,
  FileText,
  Printer,
  Share2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { findFolderNameForReport } from '@/components/export/PrintableReportDocument';
import { splitReportIntoSections } from '@/lib/export/section-splitter';
import {
  canShareFilesNatively,
  downloadExportedTextFile,
  estimateExportPageCount,
  sanitizeExportFilename,
  serializeReportToMarkdown,
  serializeReportToPortableJsonString,
  serializeReportToTxt,
  shareExportedTextFile,
} from '@/lib/files/export-serializers';
import type { TipTapNode } from '@/lib/tiptap-utils';
import type { FolderItem, ReportItem } from '@/types';

export interface ExportHubModalProps {
  open: boolean;
  onClose: () => void;
  report: ReportItem;
  folders: FolderItem[];
  fullDoc: TipTapNode;
  onOpenPdfStudio: (sectionIds?: string[]) => void;
}

export function ExportHubModal({
  open,
  onClose,
  report,
  folders,
  fullDoc,
  onOpenPdfStudio,
}: ExportHubModalProps) {
  const { showToast } = useAppContext();

  const [includeSummary, setIncludeSummary] = useState(true);
  const [includeDecision, setIncludeDecision] = useState(true);
  const [includeNotesAndRecall, setIncludeNotesAndRecall] = useState(true);
  const [includeReferences, setIncludeReferences] = useState(true);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [doneKey, setDoneKey] = useState<string | null>(null);

  const sections = useMemo(() => splitReportIntoSections(fullDoc), [fullDoc]);
  const estimatedPages = useMemo(
    () => estimateExportPageCount(report, fullDoc),
    [report, fullDoc]
  );
  const folderName = useMemo(
    () => findFolderNameForReport(folders, report.folderId),
    [folders, report.folderId]
  );

  const shareSupported = useMemo(() => canShareFilesNatively(), []);
  const baseFilename = useMemo(
    () => sanitizeExportFilename(report.title),
    [report.title]
  );

  const activeSectionIds =
    selectedSectionIds.length > 0 && selectedSectionIds.length < sections.length
      ? selectedSectionIds
      : undefined;

  const textOptions = useMemo(
    () => ({
      folderName,
      includeMetadata: true,
      includeSummary,
      includeDecision,
      includeNotes: includeNotesAndRecall,
      includeRecall: includeNotesAndRecall,
      includeReferences,
      sectionIds: activeSectionIds,
    }),
    [
      folderName,
      includeSummary,
      includeDecision,
      includeNotesAndRecall,
      includeReferences,
      activeSectionIds,
    ]
  );

  function buildPayloadForFormat(format: 'txt' | 'json' | 'md') {
    if (format === 'txt') {
      return {
        filename: `${baseFilename}.txt`,
        content: serializeReportToTxt(report, textOptions),
        mimeType: 'text/plain;charset=utf-8',
        addUtf8Bom: true,
      };
    }
    if (format === 'md') {
      return {
        filename: `${baseFilename}.md`,
        content: serializeReportToMarkdown(report, textOptions),
        mimeType: 'text/markdown;charset=utf-8',
        addUtf8Bom: true,
      };
    }
    return {
      filename: `${baseFilename}.json`,
      content: serializeReportToPortableJsonString(report),
      mimeType: 'application/json;charset=utf-8',
      addUtf8Bom: false,
    };
  }

  function handleDownload(format: 'txt' | 'json' | 'md') {
    const payload = buildPayloadForFormat(format);
    downloadExportedTextFile(payload);
    setDoneKey(`dl-${format}`);
    showToast(`تم تنزيل الملف ${payload.filename} بنجاح ✓`, 'success');
    window.setTimeout(() => setDoneKey(null), 2200);
  }

  async function handleShare(format: 'txt' | 'json' | 'md') {
    const payload = buildPayloadForFormat(format);
    const res = await shareExportedTextFile({
      ...payload,
      title: report.title,
    });
    if (res === 'shared') {
      showToast('تمت مشاركة الملف بنجاح ✓', 'success');
    } else if (res === 'unsupported') {
      downloadExportedTextFile(payload);
      showToast('المشاركة المباشرة غير مدعومة هنا — تم تنزيل الملف بدلًا منها.', 'info');
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="تصدير ومشاركة التقرير (100% أوفلاين)"
      badge={`~${estimatedPages} صفحة A4 تقريبًا`}
      maxWidthClass="sm:max-w-xl"
    >
      <div className="space-y-4">
        {/* 1. Primary Card: Phase 6 A4 Vector PDF Studio */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPdfStudio(activeSectionIds);
          }}
          className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border-2 border-[#0F766E]/40 bg-[#F0FDFA]/80 p-4 text-start transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA] dark:border-[#14B8A6]/40 dark:bg-[#0F766E]/15 dark:hover:border-[#14B8A6]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]">
              <Printer className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                PDF — طباعة وحفظ (كامل أو أجزاء محددة)
              </p>
              <p className="text-xs text-[#4B5563] dark:text-[#9CA3AF]">
                خط عربي متجه A4، روابط قابلة للضغط، وحفظ أوفلاين (~{estimatedPages} صفحة).
              </p>
            </div>
          </div>
          <FileDown className="h-5 w-5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
        </button>

        {/* Optional Filters for .txt / .md / Sections */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
          <p className="text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
            خيارات التصدير النصي (TXT / Markdown)
          </p>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]">
              <span>الملخص والزتونة</span>
              <input
                type="checkbox"
                checked={includeSummary}
                onChange={(e) => setIncludeSummary(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
            </label>

            <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]">
              <span>القرار العملي</span>
              <input
                type="checkbox"
                checked={includeDecision}
                onChange={(e) => setIncludeDecision(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
            </label>

            <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]">
              <span>الملاحظات والمراجعة</span>
              <input
                type="checkbox"
                checked={includeNotesAndRecall}
                onChange={(e) => setIncludeNotesAndRecall(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
            </label>

            <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]">
              <span>المصادر والروابط</span>
              <input
                type="checkbox"
                checked={includeReferences}
                onChange={(e) => setIncludeReferences(e.target.checked)}
                className="h-4 w-4 accent-[#0F766E]"
              />
            </label>
          </div>

          {sections.length >= 2 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setSectionsOpen((v) => !v)}
                className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
              >
                <span>
                  {activeSectionIds
                    ? `تصدير فصول محددة (${activeSectionIds.length} من ${sections.length})`
                    : `تصدير التقرير كامل — أو اختر فصولاً معينة (${sections.length})`}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    sectionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {sectionsOpen && (
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pe-1">
                  {sections.map((sec) => {
                    const checked = selectedSectionIds.includes(sec.id);
                    return (
                      <label
                        key={sec.id}
                        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs dark:border-[#262B38] dark:bg-[#12151C]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedSectionIds((prev) =>
                              e.target.checked
                                ? [...prev, sec.id]
                                : prev.filter((id) => id !== sec.id)
                            );
                          }}
                          className="h-4 w-4 accent-[#0F766E]"
                        />
                        <span dir="auto" className="truncate">
                          {sec.title}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Plain Text (.txt) + 3. Portable JSON (.json) + 4. Markdown (.md) */}
        <div className="space-y-2.5">
          {(
            [
              {
                key: 'txt' as const,
                title: 'ملف نصي نضيف (.txt)',
                desc: 'مرتب بعناوين وفواصل UTF-8 + BOM يفتح بوضوح على الموبايل والكمبيوتر.',
                icon: FileText,
              },
              {
                key: 'json' as const,
                title: 'ملف JSON قابل لإعادة الاستيراد (.json)',
                desc: 'نسخة محمولة كاملة يمكن إعادة استيرادها للتطبيق أو مراجعتها بالـ AI.',
                icon: FileJson,
              },
              {
                key: 'md' as const,
                title: 'ملف Markdown (.md)',
                desc: 'تنسيق Markdown قياسي بالعناوين والجداول والروابط.',
                icon: FileCode,
              },
            ] as const
          ).map((fmt) => {
            const Icon = fmt.icon;
            const isDone = doneKey === `dl-${fmt.key}`;
            return (
              <div
                key={fmt.key}
                className="flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#262B38] dark:bg-[#12151C]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#0F766E] dark:bg-[#1A1E28] dark:text-[#14B8A6]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                      {fmt.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                      {fmt.desc}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownload(fmt.key)}
                    className="inline-flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-3.5 text-xs font-bold text-white hover:bg-[#1F2937] dark:bg-[#F3F4F6] dark:text-[#111827]"
                  >
                    {isDone ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>{isDone ? 'تم التنزيل' : 'تنزيل'}</span>
                  </button>

                  {shareSupported && (
                    <button
                      type="button"
                      onClick={() => void handleShare(fmt.key)}
                      aria-label={`مشاركة ${fmt.title}`}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                    >
                      <Share2 className="h-4 w-4" />
                      <span>مشاركة</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
