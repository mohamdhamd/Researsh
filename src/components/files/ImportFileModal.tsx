'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  FileJson,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import {
  deriveCleanBaseTitle,
  readTextFileSafely,
  type SafeReadTextFileResult,
  TEXT_FILE_INPUT_ACCEPT,
} from '@/lib/files/read-text-file';
import {
  convertPlainTextToReportPayload,
  inspectImportedFile,
} from '@/lib/files/smart-text-importer';
import {
  type ConvertedReportPayload,
  convertImportToReportPayload,
} from '@/lib/import-to-tiptap';
import type { FolderItem, ReportReferenceItem } from '@/types';

export interface ImportFileModalProps {
  open: boolean;
  mode: 'create' | 'append';
  folders: FolderItem[];
  existingReportTitle?: string;
  existingReferences?: ReportReferenceItem[];
  onClose: () => void;
  onConfirmCreate?: (
    payload: ConvertedReportPayload & { folderId: string | null }
  ) => Promise<boolean>;
  onConfirmAppend?: (payload: ConvertedReportPayload) => Promise<boolean>;
  onHandoffToAiStudio: (rawText: string) => void;
}

function formatSizeKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} م.ب`;
}

export function ImportFileModal({
  open,
  mode,
  folders,
  existingReportTitle,
  existingReferences = [],
  onClose,
  onConfirmCreate,
  onConfirmAppend,
  onHandoffToAiStudio,
}: ImportFileModalProps) {
  const { showToast } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fileMeta, setFileMeta] = useState<SafeReadTextFileResult | null>(null);
  const [rawText, setRawText] = useState('');
  const [readError, setReadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Plain-text import controls
  const [editableTitle, setEditableTitle] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [extractUrls, setExtractUrls] = useState(true);
  const [repairCopied, setRepairCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReadError(null);
    setRepairCopied(false);
  }, [open]);

  const inspection = useMemo(() => {
    if (!fileMeta || !rawText.trim()) return null;
    return inspectImportedFile(rawText, fileMeta.fileName);
  }, [fileMeta, rawText]);

  // Pre-build deterministic payload cleanly when plain_text or valid JSON
  const plainTextPayload = useMemo(() => {
    if (!fileMeta || !inspection || inspection.kind !== 'plain_text') {
      return null;
    }
    return convertPlainTextToReportPayload(rawText, {
      fallbackTitle: editableTitle.trim() || fileMeta.baseTitle,
      fileName: fileMeta.fileName,
      extractUrlsToReferences: extractUrls,
      existingReferences,
    });
  }, [fileMeta, inspection, rawText, editableTitle, extractUrls, existingReferences]);

  const jsonReportPayload = useMemo(() => {
    if (
      !inspection ||
      inspection.kind !== 'json_report' ||
      !inspection.doctor.data
    ) {
      return null;
    }
    return convertImportToReportPayload(inspection.doctor.data, {
      existingReferences,
    });
  }, [inspection, existingReferences]);

  useEffect(() => {
    if (jsonReportPayload) {
      setEditableTitle(jsonReportPayload.title);
    } else if (plainTextPayload) {
      setEditableTitle((prev) => prev || plainTextPayload.title);
    }
  }, [jsonReportPayload, plainTextPayload]);

  async function processSelectedFile(file: File) {
    setReadError(null);
    try {
      const result = await readTextFileSafely(file);
      if (!result.text.trim()) {
        setReadError('الملف المختار فارغ ولا يحتوي على نص.');
        return;
      }
      setFileMeta(result);
      setRawText(result.text);
      setEditableTitle(deriveCleanBaseTitle(result.fileName));
    } catch (err) {
      setReadError(
        err instanceof Error ? err.message : 'تعذر قراءة الملف من جهازك.'
      );
    }
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      await processSelectedFile(file);
    }
    e.target.value = '';
  }

  function handleResetFile() {
    setFileMeta(null);
    setRawText('');
    setReadError(null);
    setEditableTitle('');
  }

  function handleApplyJsonAutoFix() {
    if (
      inspection?.kind === 'json_report' &&
      inspection.doctor.fixedJson
    ) {
      setRawText(inspection.doctor.fixedJson);
      showToast('تم تطبيق الإصلاح التلقائي على ملف الـ JSON ✓', 'success');
    }
  }

  async function handleSaveReport(payload: ConvertedReportPayload) {
    if (submitting) return;
    setSubmitting(true);
    try {
      const cleanTitle = editableTitle.trim() || payload.title;
      const finalPayload: ConvertedReportPayload = {
        ...payload,
        title: cleanTitle,
      };

      if (mode === 'create' && onConfirmCreate) {
        const ok = await onConfirmCreate({
          ...finalPayload,
          folderId: selectedFolderId || null,
        });
        if (ok) {
          handleResetFile();
          onClose();
        }
      } else if (mode === 'append' && onConfirmAppend) {
        const ok = await onConfirmAppend(finalPayload);
        if (ok) {
          handleResetFile();
          onClose();
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  const previewSnippets = useMemo(() => {
    if (!plainTextPayload) return [];
    const blocks = plainTextPayload.appendedBlocks ?? [];
    return blocks.slice(0, 4).map((node, idx) => {
      const text = (node.content ?? [])
        .map((c) => c.text ?? (c.content ?? []).map((n) => n.text ?? '').join(' '))
        .join(' ')
        .trim();
      return {
        key: `${node.type}-${idx}`,
        type: node.type,
        text: text.slice(0, 140) || `[${node.type}]`,
      };
    });
  }, [plainTextPayload]);

  return (
    <BottomSheet
      open={open}
      onClose={() => !submitting && onClose()}
      title={
        mode === 'append'
          ? 'إضافة محتوى من ملف (.txt / .json / .md)'
          : 'استيراد ملف كـ تقرير بحثي (.txt / .json / .md)'
      }
      badge={
        mode === 'append' && existingReportTitle
          ? `إلحاق إلى: ${existingReportTitle}`
          : 'يعمل 100% أوفلاين من جهازك'
      }
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept={TEXT_FILE_INPUT_ACCEPT}
          onChange={handleFileInputChange}
          className="hidden"
        />

        {readError && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs sm:text-sm text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{readError}</span>
          </div>
        )}

        {/* 1. File Picker Dropzone */}
        {!fileMeta && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void processSelectedFile(dropped);
            }}
            className={`flex min-h-40 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-[#0F766E] bg-[#0F766E]/10 dark:border-[#14B8A6] dark:bg-[#14B8A6]/15'
                : 'border-[#D1D5DB] bg-[#F9FAFB] dark:border-[#2E3545] dark:bg-[#1A1E28]'
            }`}
          >
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
              <FileUp className="h-6 w-6" />
            </span>

            <div className="space-y-1">
              <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                اختر ملف .txt أو .json أو .md من جهازك
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                يدعم اللغة العربية (UTF-8 و Windows-1256) حتى 5 ميجابايت — يعمل 100% أوفلاين.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>اختيار ملف من الجهاز</span>
            </button>
          </div>
        )}

        {/* 2. Instant File Analysis Card */}
        {fileMeta && inspection && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    dir="auto"
                    className="truncate text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
                  >
                    {fileMeta.fileName}
                  </p>
                  {inspection.kind === 'json_report' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
                      <FileJson className="h-3 w-3" />
                      <span>
                        {inspection.doctor.status === 'valid'
                          ? 'JSON تقرير جاهز ✓'
                          : 'ملف JSON'}
                      </span>
                    </span>
                  )}
                  {inspection.kind === 'plain_text' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
                      <FileText className="h-3 w-3" />
                      <span>
                        {inspection.isLarge
                          ? `ملف ضخم — ${inspection.wordCount.toLocaleString('ar-EG')} كلمة`
                          : 'نص / Markdown'}
                      </span>
                    </span>
                  )}
                  {inspection.kind === 'backup' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                      <span>نسخة احتياطية كاملة</span>
                    </span>
                  )}
                </div>

                <p className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                  {formatSizeKb(fileMeta.sizeBytes)} •{' '}
                  {fileMeta.wordCount.toLocaleString('ar-EG')} كلمة • الترميز:{' '}
                  {fileMeta.detectedEncoding === 'windows-1256'
                    ? 'Windows-1256 (عربي)'
                    : 'UTF-8'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetFile}
                aria-label="تغيير الملف"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#D1D5DB]"
              >
                <X className="h-3.5 w-3.5" />
                <span>تغيير الملف</span>
              </button>
            </div>

            {/* CASE A: Backup Envelope Detected */}
            {inspection.kind === 'backup' && (
              <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-100">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-bold">هذا ملف نسخة احتياطية كاملة للمكتبة (Backup)</p>
                    <p className="text-xs leading-relaxed opacity-90">
                      لدمج المجلدات والتقارير الموجودة داخل هذا الملف دون فقدان بياناتك الحالية، استخدم قسم الاستعادة في صفحة الحساب.
                    </p>
                  </div>
                </div>
                <Link
                  href="/account"
                  onClick={onClose}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700"
                >
                  <span>الانتقال لصفحة الحساب واستعادة النسخة</span>
                  <ArrowLeft className="h-4 w-4 ltr:rotate-180" />
                </Link>
              </div>
            )}

            {/* CASE B: JSON Report Inside .json or .txt */}
            {inspection.kind === 'json_report' && (
              <div className="space-y-3.5">
                {inspection.doctor.status === 'fixable' && (
                  <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/40">
                    <p className="text-xs font-bold text-amber-950 dark:text-amber-100">
                      تم رصد أخطاء تنسيق بسيطة في ملف الـ JSON ويمكن إصلاحها تلقائيًا:
                    </p>
                    <ul className="list-disc ps-5 text-xs text-amber-900 dark:text-amber-200">
                      {inspection.doctor.autoFixesAvailable.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                    <button
                      type="button"
                      onClick={handleApplyJsonAutoFix}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>إصلاح تلقائي سريع</span>
                    </button>
                  </div>
                )}

                {(inspection.doctor.status === 'syntax_error' ||
                  inspection.doctor.status === 'schema_error') && (
                  <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800/60 dark:bg-rose-950/40">
                    <div className="space-y-1 text-xs text-rose-900 dark:text-rose-100">
                      <p className="font-bold">مدقق الـ JSON اكتشف المشكلة التالية في الملف:</p>
                      {inspection.doctor.diagnostics.slice(0, 5).map((d) => (
                        <p key={d.id}>
                          • <strong>{d.arabicTitle}:</strong> {d.arabicDetail}
                        </p>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(
                            inspection.doctor.repairPrompt
                          );
                          setRepairCopied(true);
                          showToast('تم نسخ برومبت التصليح ✓', 'success');
                        }}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                      >
                        {repairCopied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{repairCopied ? 'تم النسخ' : 'نسخ برومبت التصليح'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onHandoffToAiStudio(rawText);
                          onClose();
                        }}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                      >
                        <FileCode2 className="h-3.5 w-3.5" />
                        <span>فتح النص داخل AI Studio</span>
                      </button>
                    </div>
                  </div>
                )}

                {jsonReportPayload && (
                  <div className="space-y-3 rounded-2xl border border-[#0F766E]/30 bg-[#F0FDFA]/50 p-4 dark:border-[#14B8A6]/30 dark:bg-[#0F766E]/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>التقرير صالح وجاهز للحفظ الفوري</span>
                      </span>
                      <span className="tabular-nums">
                        {jsonReportPayload.appendedBlocks.length} بلوك •{' '}
                        {jsonReportPayload.references.length} مصدر •{' '}
                        {jsonReportPayload.notes.length} ملاحظة
                      </span>
                    </div>

                    {mode === 'create' && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="import-json-title"
                            className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                          >
                            عنوان التقرير
                          </label>
                          <input
                            id="import-json-title"
                            type="text"
                            dir="auto"
                            value={editableTitle}
                            onChange={(e) => setEditableTitle(e.target.value)}
                            className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="import-json-folder"
                            className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                          >
                            المجلد الهدف
                          </label>
                          <select
                            id="import-json-folder"
                            value={selectedFolderId}
                            onChange={(e) => setSelectedFolderId(e.target.value)}
                            className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                          >
                            <option value="">بدون مجلد (غير مصنف)</option>
                            {folders.map((f) => (
                              <option key={f.clientId} value={f.clientId}>
                                {f.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleSaveReport(jsonReportPayload)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      {submitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" />
                      )}
                      <span>
                        {mode === 'append'
                          ? 'إلحاق المحتوى بالتقرير الحالي'
                          : 'حفظ التقرير وفتحه'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CASE C: Plain Text / Markdown Inside .txt or .md */}
            {inspection.kind === 'plain_text' && plainTextPayload && (
              <div className="space-y-3.5">
                {/* Option 1: Direct Offline Smart Import */}
                <div className="space-y-3 rounded-2xl border border-[#0F766E]/35 bg-[#F0FDFA]/50 p-4 dark:border-[#14B8A6]/35 dark:bg-[#0F766E]/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                      1. استيراد وحفظ مباشر (أوفلاين فوراً)
                    </h3>
                    <span className="text-xs font-semibold tabular-nums text-[#0F766E] dark:text-[#14B8A6]">
                      {plainTextPayload.appendedBlocks.length} عنصر •{' '}
                      {plainTextPayload.references.length} رابط مستخرج
                    </span>
                  </div>

                  {mode === 'create' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="import-txt-title"
                          className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                        >
                          عنوان التقرير
                        </label>
                        <input
                          id="import-txt-title"
                          type="text"
                          dir="auto"
                          value={editableTitle}
                          onChange={(e) => setEditableTitle(e.target.value)}
                          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="import-txt-folder"
                          className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                        >
                          المجلد الهدف
                        </label>
                        <select
                          id="import-txt-folder"
                          value={selectedFolderId}
                          onChange={(e) => setSelectedFolderId(e.target.value)}
                          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                        >
                          <option value="">بدون مجلد (غير مصنف)</option>
                          {folders.map((f) => (
                            <option key={f.clientId} value={f.clientId}>
                              <FolderOpen className="hidden" />
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs sm:text-sm font-medium dark:border-[#262B38] dark:bg-[#12151C]">
                    <span>استخراج الروابط تلقائيًا إلى قائمة المصادر</span>
                    <input
                      type="checkbox"
                      checked={extractUrls}
                      onChange={(e) => setExtractUrls(e.target.checked)}
                      className="h-5 w-5 accent-[#0F766E] dark:accent-[#14B8A6]"
                    />
                  </label>

                  {/* Fast Lightweight First-Sections Preview */}
                  {previewSnippets.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-white p-3 dark:border-[#262B38] dark:bg-[#12151C]">
                      <p className="text-[11px] font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                        معاينة سريعة لأول الأجزاء المستخرجة:
                      </p>
                      {previewSnippets.map((item) => (
                        <p
                          key={item.key}
                          dir="auto"
                          className="truncate text-xs text-[#374151] dark:text-[#D1D5DB]"
                        >
                          • {item.text}
                        </p>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSaveReport(plainTextPayload)}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>
                      {mode === 'append'
                        ? 'إلحاق النص والمصادر بالتقرير'
                        : 'استيراد وحفظ التقرير الآن'}
                    </span>
                  </button>
                </div>

                {/* Option 2: Handoff to AI Report Studio (Auto-Chunked if Large) */}
                <div className="space-y-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                        2. تجهيز وتنسيق بالـ AI (بالعامية المصرية + تظليل)
                      </h3>
                      <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        {inspection.isLarge
                          ? 'بما إن الملف كبير، هيتم تقسيمه أوتوماتيك جوه الاستوديو لأجزاء جاهزة للنسخ واللصق المتتابع.'
                          : 'ينقل النص مباشرًة لاستوديو الـ AI لتحويله لصندوق معلومات وبطاقات مراجعة وجداول.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onHandoffToAiStudio(rawText);
                      handleResetFile();
                      onClose();
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#0F766E]/35 bg-[#F0FDFA] px-4 text-sm font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/35 dark:bg-[#0F766E]/15 dark:text-[#14B8A6]"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>تجهيز وتنسيق بالـ AI</span>
                    <ArrowLeft className="h-4 w-4 shrink-0 ltr:rotate-180" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
