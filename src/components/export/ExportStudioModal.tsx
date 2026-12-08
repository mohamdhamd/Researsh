'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Layers,
  Loader2,
  Printer,
  Scissors,
  Square,
} from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import {
  findFolderNameForReport,
  PrintableReportContent,
  PrintableReportPortal,
  type PrintableReportConfig,
} from '@/components/export/PrintableReportDocument';
import {
  buildPdfFilenameTitle,
  resolveExportMediaUrls,
  waitForPrintAssetsReady,
} from '@/lib/export/media-preloader';
import {
  collectInlineAttachmentIds,
  splitReportIntoSections,
} from '@/lib/export/section-splitter';
import { estimateExportPageCount } from '@/lib/files/export-serializers';
import { extractTocHeadings, type TipTapNode } from '@/lib/tiptap-utils';
import type { FolderItem, ReportItem } from '@/types';

export type ExportStudioMode = 'full' | 'sections' | 'selection';

interface ExportStudioModalProps {
  open: boolean;
  onClose: () => void;
  report: ReportItem;
  folders: FolderItem[];
  fullDoc: TipTapNode;
  initialMode?: ExportStudioMode;
  initialSectionIds?: string[];
  selectionDoc?: TipTapNode | null;
  selectionPreviewText?: string;
}

export function ExportStudioModal({
  open,
  onClose,
  report,
  folders,
  fullDoc,
  initialMode = 'full',
  initialSectionIds,
  selectionDoc = null,
  selectionPreviewText = '',
}: ExportStudioModalProps) {
  const sections = useMemo(() => splitReportIntoSections(fullDoc), [fullDoc]);
  const fullHeadingsCount = useMemo(
    () => extractTocHeadings(fullDoc).length,
    [fullDoc]
  );

  const [mode, setMode] = useState<ExportStudioMode>(initialMode);
  const [selectedSectionIds, setSelectedSectionIds] = useState<string[]>([]);
  const [showMobilePreview, setShowMobilePreview] = useState(false);

  const [config, setConfig] = useState<Omit<PrintableReportConfig, 'mode'>>({
    includeHeader: true,
    includeToc: fullHeadingsCount >= 2,
    includeImages: true,
    preserveHighlights: true,
    includeNotes: (report.notes?.length ?? 0) > 0,
    includeReferences: (report.references?.length ?? 0) > 0,
    pageBreakBeforeAppendix: false,
  });

  const [resolvedMediaUrls, setResolvedMediaUrls] = useState<
    Record<string, string>
  >({});
  const [mediaLoading, setMediaLoading] = useState(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [printingActive, setPrintingActive] = useState(false);
  const [exportedAtIso, setExportedAtIso] = useState(() =>
    new Date().toISOString()
  );

  const cleanupRef = useRef<(() => void) | null>(null);
  const initialSectionsKey = initialSectionIds?.join(',') ?? '';

  // Reset modal mode, section selection, and smart defaults cleanly whenever opened
  useEffect(() => {
    if (!open) return;

    const effectiveMode: ExportStudioMode =
      initialMode === 'selection' && !selectionDoc ? 'full' : initialMode;
    setMode(effectiveMode);
    setShowMobilePreview(false);
    setExportedAtIso(new Date().toISOString());

    if (effectiveMode === 'sections') {
      if (initialSectionIds && initialSectionIds.length > 0) {
        const validSet = new Set(sections.map((s) => s.id));
        const filtered = initialSectionIds.filter((id) => validSet.has(id));
        setSelectedSectionIds(
          filtered.length > 0 ? filtered : sections.map((s) => s.id)
        );
      } else {
        setSelectedSectionIds(sections.map((s) => s.id));
      }
    } else {
      setSelectedSectionIds(sections.map((s) => s.id));
    }

    const isSelectionMode = effectiveMode === 'selection';
    setConfig({
      includeHeader: true,
      includeToc: !isSelectionMode && fullHeadingsCount >= 2,
      includeImages: true,
      preserveHighlights: true,
      includeNotes: !isSelectionMode && (report.notes?.length ?? 0) > 0,
      includeReferences:
        !isSelectionMode && (report.references?.length ?? 0) > 0,
      pageBreakBeforeAppendix: false,
    });
  }, [
    open,
    initialMode,
    initialSectionsKey,
    initialSectionIds,
    selectionDoc,
    sections,
    fullHeadingsCount,
    report.notes?.length,
    report.references?.length,
  ]);

  // Preload IndexedDB blobs & online fallbacks whenever modal is active
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setMediaLoading(true);

    const inlineIds = new Set<string>([
      ...collectInlineAttachmentIds(fullDoc),
      ...(selectionDoc ? collectInlineAttachmentIds(selectionDoc) : []),
    ]);

    void resolveExportMediaUrls({
      attachments: report.attachments ?? [],
      inlineAttachmentIds: Array.from(inlineIds),
    }).then((result) => {
      if (cancelled) {
        result.cleanup();
        return;
      }
      if (cleanupRef.current) {
        cleanupRef.current();
      }
      cleanupRef.current = result.cleanup;
      setResolvedMediaUrls(result.resolvedUrls);
      setMediaLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [open, fullDoc, selectionDoc, report.attachments]);

  // Revoke ObjectURLs only once neither the modal nor a print job needs them
  useEffect(() => {
    if (open || printingActive) return;
    if (cleanupRef.current) {
      cleanupRef.current();
      cleanupRef.current = null;
      setResolvedMediaUrls({});
    }
  }, [open, printingActive]);

  useEffect(() => {
    return () => {
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
    };
  }, []);

  const activeBodyDoc = useMemo<TipTapNode>(() => {
    if (mode === 'selection' && selectionDoc) {
      return selectionDoc;
    }
    if (mode === 'sections') {
      const selectedSet = new Set(selectedSectionIds);
      const pickedNodes = sections
        .filter((s) => selectedSet.has(s.id))
        .flatMap((s) => s.nodes);
      return {
        type: 'doc',
        content:
          pickedNodes.length > 0
            ? pickedNodes
            : [
                {
                  type: 'paragraph',
                  attrs: { dir: 'auto' },
                  content: [{ type: 'text', text: 'لم يتم تحديد أي أقسام بعد.' }],
                },
              ],
      };
    }
    return fullDoc;
  }, [mode, selectionDoc, sections, selectedSectionIds, fullDoc]);

  const printableConfig: PrintableReportConfig = useMemo(
    () => ({
      mode,
      ...config,
    }),
    [mode, config]
  );

  const folderName = useMemo(
    () => findFolderNameForReport(folders, report.folderId),
    [folders, report.folderId]
  );

  const toggleSectionId = useCallback((id: string) => {
    setSelectedSectionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const hasEmptySectionSelection =
    mode === 'sections' && selectedSectionIds.length === 0;

  const activeHeadingsCount = useMemo(
    () => extractTocHeadings(activeBodyDoc).length,
    [activeBodyDoc]
  );

  const estimatedPages = useMemo(
    () => estimateExportPageCount(report, activeBodyDoc),
    [report, activeBodyDoc]
  );

  const handlePrint = useCallback(async () => {
    if (hasEmptySectionSelection || isPreparingPrint) return;

    setIsPreparingPrint(true);
    setPrintingActive(true);
    setExportedAtIso(new Date().toISOString());

    try {
      // Wait for React Portal mount & layout paint of #research-print-root
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );

      const printRoot = document.getElementById('research-print-root');
      await waitForPrintAssetsReady(printRoot);

      const previousTitle = document.title;
      document.title = buildPdfFilenameTitle(report.title);

      let cleanedUp = false;
      let fallbackTimer: number | undefined;

      const finishPrint = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        if (fallbackTimer !== undefined) {
          window.clearTimeout(fallbackTimer);
        }
        window.removeEventListener('afterprint', finishPrint);
        document.title = previousTitle;
        setIsPreparingPrint(false);
        setPrintingActive(false);
      };

      window.addEventListener('afterprint', finishPrint, { once: true });
      fallbackTimer = window.setTimeout(finishPrint, 60_000);

      window.print();

      // Desktop browsers block synchronously until the print dialog closes,
      // while mobile browsers may fire `afterprint` asynchronously afterwards.
      window.setTimeout(() => {
        if (!cleanedUp) {
          setIsPreparingPrint(false);
        }
      }, 450);
    } catch {
      setIsPreparingPrint(false);
      setPrintingActive(false);
    }
  }, [hasEmptySectionSelection, isPreparingPrint, report.title]);

  const notesCount = report.notes?.length ?? 0;
  const refsCount = report.references?.length ?? 0;
  const attachmentsCount = report.attachments?.length ?? 0;

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title="استوديو تصدير التقرير إلى PDF"
        badge={`A4 متجه • ~${estimatedPages} صفحة تقريبًا`}
        maxWidthClass="sm:max-w-5xl"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Scrollable Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Settings Column */}
              <div className="space-y-4 lg:col-span-5">
                {/* Export Scope Mode Selector */}
                <div>
                  <p className="mb-2 text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                    نطاق التصدير
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <button
                      type="button"
                      onClick={() => setMode('full')}
                      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        mode === 'full'
                          ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                          : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                      }`}
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span>التقرير كامل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMode('sections')}
                      className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        mode === 'sections'
                          ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                          : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                      }`}
                    >
                      <Layers className="h-4 w-4 shrink-0" />
                      <span>أجزاء محددة ({sections.length})</span>
                    </button>

                    {selectionDoc && (
                      <button
                        type="button"
                        onClick={() => setMode('selection')}
                        className={`col-span-2 inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors sm:col-span-1 ${
                          mode === 'selection'
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                        }`}
                      >
                        <Scissors className="h-4 w-4 shrink-0" />
                        <span>الجزء المحدد</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Selection Excerpt Banner */}
                {mode === 'full' && estimatedPages >= 8 && sections.length >= 2 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/85 p-3 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-100">
                    <span>
                      التقرير طويل (~{estimatedPages} صفحة تقريباً). يمكنك تصدير فصول معينة فقط لتخفيف الحجم.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('sections');
                        if (selectedSectionIds.length === 0) {
                          setSelectedSectionIds(sections.slice(0, 2).map((s) => s.id));
                        }
                      }}
                      className="min-h-11 rounded-lg bg-white px-3 text-xs font-bold text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]"
                    >
                      تحديد فصول معينة فقط
                    </button>
                  </div>
                )}

                {mode === 'selection' && selectionDoc && (
                  <div className="rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/5 p-3 dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/10">
                    <p className="text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                      تصدير المقتطف المحدد بالتنسيق الكامل
                    </p>
                    {selectionPreviewText && (
                      <p
                        dir="auto"
                        className="mt-1 line-clamp-3 text-xs leading-relaxed text-[#374151] dark:text-[#D1D5DB]"
                      >
                        &laquo;{selectionPreviewText}&raquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Sections Checklist (when mode === 'sections') */}
                {mode === 'sections' && (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#161922]">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#111827] dark:text-[#F3F4F6]">
                        اختر الأقسام المطلوبة ({selectedSectionIds.length} /{' '}
                        {sections.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSectionIds(sections.map((s) => s.id))
                          }
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-bold text-[#0F766E] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#14B8A6]"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>تحديد الكل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSectionIds([])}
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-bold text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#9CA3AF]"
                        >
                          <Square className="h-3.5 w-3.5" />
                          <span>إلغاء</span>
                        </button>
                      </div>
                    </div>

                    {sections.length === 0 ? (
                      <p className="py-3 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        لا توجد فقرات أو عناوين قابلة للتقسيم في هذا التقرير.
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pe-1">
                        {sections.map((sec) => {
                          const checked = selectedSectionIds.includes(sec.id);
                          return (
                            <label
                              key={sec.id}
                              className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-start transition-colors ${
                                sec.level === 2 ? 'ms-4' : ''
                              } ${
                                checked
                                  ? 'border-[#0F766E]/40 bg-white dark:border-[#14B8A6]/40 dark:bg-[#12151C]'
                                  : 'border-transparent bg-transparent hover:bg-white/70 dark:hover:bg-[#12151C]/60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSectionId(sec.id)}
                                className="h-5 w-5 shrink-0 accent-[#0F766E]"
                              />
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  sec.level === 1
                                    ? 'bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                                    : sec.level === 2
                                    ? 'bg-[#E5E7EB] text-[#374151] dark:bg-[#262B38] dark:text-[#D1D5DB]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                                }`}
                              >
                                {sec.level === 0
                                  ? 'مقدمة'
                                  : sec.level === 1
                                  ? 'H1'
                                  : 'H2'}
                              </span>
                              <span
                                dir="auto"
                                className="line-clamp-1 min-w-0 flex-1 text-sm font-medium text-[#111827] dark:text-[#F3F4F6]"
                              >
                                {sec.title}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {hasEmptySectionSelection && (
                      <p className="mt-2 text-xs font-semibold text-[#DC2626] dark:text-[#F87171]">
                        اختر قسمًا واحدًا على الأقل لتصديره إلى PDF.
                      </p>
                    )}
                  </div>
                )}

                {/* Formatting & Appendix Toggles */}
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#161922]">
                  <p className="mb-2 text-xs font-bold text-[#111827] dark:text-[#F3F4F6]">
                    عناصر وتنسيق ملف الـ PDF
                  </p>
                  <div className="space-y-1">
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.includeHeader}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            includeHeader: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        تضمين الترويسة والملخص والتاريخ
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.includeToc}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            includeToc: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        تضمين الفهرس ({activeHeadingsCount} عنوان)
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.includeImages}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            includeImages: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        تضمين الصور والمرفقات ({attachmentsCount})
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.preserveHighlights}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            preserveHighlights: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        الاحتفاظ بألوان التظليل (Highlights)
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.includeNotes}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            includeNotes: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        تضمين الملاحظات والاقتباسات ({notesCount})
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.includeReferences}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            includeReferences: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        تضمين المصادر والروابط ({refsCount})
                      </span>
                    </label>

                    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-white dark:hover:bg-[#12151C]">
                      <input
                        type="checkbox"
                        checked={config.pageBreakBeforeAppendix}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            pageBreakBeforeAppendix: e.target.checked,
                          }))
                        }
                        className="h-5 w-5 shrink-0 accent-[#0F766E]"
                      />
                      <span className="text-sm text-[#111827] dark:text-[#F3F4F6]">
                        بدء الملاحظات والمصادر من صفحة جديدة
                      </span>
                    </label>
                  </div>
                </div>

                {/* Mobile Collapsible Preview Button */}
                <button
                  type="button"
                  onClick={() => setShowMobilePreview((v) => !v)}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-bold text-[#111827] hover:bg-[#F3F4F6] lg:hidden dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  {showMobilePreview ? (
                    <>
                      <EyeOff className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>إخفاء معاينة A4</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>معاينة صفحة A4 قبل التصدير</span>
                    </>
                  )}
                </button>
              </div>

              {/* Live A4 Paper Preview Column */}
              <div
                className={`lg:col-span-7 ${
                  showMobilePreview ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                    معاينة مستند A4 (خلفية بيضاء نظيفة للطباعة)
                  </span>
                  {mediaLoading && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>تحميل الصور المحلية...</span>
                    </span>
                  )}
                </div>

                <div className="max-h-[58vh] overflow-y-auto overflow-x-auto rounded-2xl border border-[#D1D5DB] bg-[#E5E7EB]/60 p-3 sm:p-4 dark:border-[#2E3545] dark:bg-[#0B0D12]">
                  <div
                    className={`mx-auto w-full max-w-[720px] rounded-xl border border-[#E2E8F0] bg-white p-5 text-[#111827] shadow-md sm:p-7 ${
                      !config.preserveHighlights ? 'print-no-highlights' : ''
                    }`}
                    dir="rtl"
                  >
                    <PrintableReportContent
                      report={report}
                      folderName={folderName}
                      bodyDoc={activeBodyDoc}
                      config={printableConfig}
                      resolvedMediaUrls={resolvedMediaUrls}
                      exportedAtIso={exportedAtIso}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Bottom Footer */}
          <div className="shrink-0 border-t border-[#E5E7EB] bg-white px-4 py-3 sm:px-6 dark:border-[#262B38] dark:bg-[#12151C]">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                في نافذة الطباعة اختر{' '}
                <strong className="text-[#111827] dark:text-[#F3F4F6]">
                  «حفظ بتنسيق PDF / Save as PDF»
                </strong>{' '}
                للحفظ بنص عربي متجه قابل للبحث والنسخ 100% أوفلاين.
              </p>

              <button
                type="button"
                disabled={hasEmptySectionSelection || isPreparingPrint}
                onClick={handlePrint}
                className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#14B8A6] dark:text-[#042F2E] dark:hover:bg-[#0D9488]"
              >
                {isPreparingPrint ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري تجهيز الصور والملف...</span>
                  </>
                ) : (
                  <>
                    <Printer className="h-4 w-4" />
                    <FileDown className="h-4 w-4" />
                    <span>حفظ / طباعة PDF</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* Isolated body-level Print Portal for @media print */}
      <PrintableReportPortal
        active={open || printingActive}
        report={report}
        folderName={folderName}
        bodyDoc={activeBodyDoc}
        config={printableConfig}
        resolvedMediaUrls={resolvedMediaUrls}
        exportedAtIso={exportedAtIso}
      />
    </>
  );
}
