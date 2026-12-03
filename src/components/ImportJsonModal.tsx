'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Eye,
  FileJson,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { createResearchEditorExtensions } from '@/components/editor/extensions';
import { AI_IMPORT_PROMPT_TEMPLATE } from '@/lib/ai-prompt-template';
import { parseAiJsonInput } from '@/lib/import-schema';
import {
  type ConvertedReportPayload,
  convertImportToReportPayload,
} from '@/lib/import-to-tiptap';
import type { TipTapNode } from '@/lib/tiptap-utils';
import type { FolderItem, ReportReferenceItem } from '@/types';

function TipTapReadonlyPreview({ doc }: { doc: TipTapNode }) {
  const extensions = useMemo(() => createResearchEditorExtensions(), []);
  const editor = useEditor({
    extensions,
    content: doc,
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'research-prose',
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(doc);
  }, [editor, doc]);

  if (!editor) {
    return (
      <div className="space-y-2 animate-pulse p-2">
        <div className="h-5 w-1/2 rounded bg-[#E5E7EB] dark:bg-[#262B38]" />
        <div className="h-4 w-full rounded bg-[#E5E7EB] dark:bg-[#262B38]" />
      </div>
    );
  }

  return <EditorContent editor={editor} />;
}

interface ImportJsonModalProps {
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
}

export function ImportJsonModal({
  open,
  mode,
  folders,
  existingReportTitle,
  existingReferences = [],
  onClose,
  onConfirmCreate,
  onConfirmAppend,
}: ImportJsonModalProps) {
  const { showToast } = useAppContext();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [promptCopied, setPromptCopied] = useState(false);
  const [showPromptText, setShowPromptText] = useState(false);

  const [rawJson, setRawJson] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState<string>('');
  const [tagsInput, setTagsInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setPromptCopied(false);
    setShowPromptText(false);
  }, [open]);

  const parseResult = useMemo(() => {
    if (!rawJson.trim()) return null;
    return parseAiJsonInput(rawJson);
  }, [rawJson]);

  const convertedPayload = useMemo(() => {
    if (!parseResult || !parseResult.ok) return null;
    return convertImportToReportPayload(parseResult.data, {
      existingReferences: mode === 'append' ? existingReferences : [],
    });
  }, [parseResult, mode, existingReferences]);

  // Sync suggested tags when JSON validates in create mode
  useEffect(() => {
    if (convertedPayload && mode === 'create') {
      setTagsInput(convertedPayload.tags.join('، '));
    }
  }, [convertedPayload, mode]);

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(AI_IMPORT_PROMPT_TEMPLATE);
      setPromptCopied(true);
      showToast('تم نسخ برومبت التنسيق للـ AI بنجاح.', 'success');
      window.setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      showToast('تعذر النسخ التلقائي للحافظة — يمكنك فتح البرومبت ونسخه يدويًا.', 'info');
      setShowPromptText(true);
    }
  }

  async function handlePasteClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('الحافظة فارغة حاليًا.', 'info');
        return;
      }
      setRawJson(text);
      showToast('تم لصق النص من الحافظة.', 'success');
    } catch {
      showToast('المتصفح منع قراءة الحافظة — الصق داخل المربع يدويًا.', 'info');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawJson(text);
      showToast(`تم تحميل الملف: ${file.name}`, 'success');
    } catch {
      showToast('تعذر قراءة الملف المحدد.', 'error');
    } finally {
      e.target.value = '';
    }
  }

  async function handleFinalSubmit() {
    if (!convertedPayload || submitting) return;
    setSubmitting(true);
    try {
      let ok = false;
      if (mode === 'create' && onConfirmCreate) {
        const mergedTags = Array.from(
          new Set(
            tagsInput
              .split(/[,،]/)
              .map((t) => t.trim())
              .filter(Boolean)
          )
        );
        ok = await onConfirmCreate({
          ...convertedPayload,
          tags: mergedTags,
          folderId: selectedFolderId || null,
        });
      } else if (mode === 'append' && onConfirmAppend) {
        ok = await onConfirmAppend(convertedPayload);
      }
      if (ok) {
        setRawJson('');
        setStep(1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const canPreview = Boolean(parseResult?.ok && convertedPayload);

  return (
    <BottomSheet
      open={open}
      onClose={() => !submitting && onClose()}
      title={
        mode === 'append'
          ? 'إضافة فقرات ومصادر من AI / JSON'
          : 'استيراد تقرير ذكي من AI / JSON'
      }
      badge={
        mode === 'append' && existingReportTitle
          ? `إلحاق بالتقرير: ${existingReportTitle.slice(0, 34)}`
          : 'محول تنسيق حتمي 100%'
      }
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-4">
        {/* 3-Step Switcher */}
        <div
          role="tablist"
          aria-label="خطوات استيراد JSON"
          className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3F4F6] p-1 dark:bg-[#1A1E28]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            onClick={() => setStep(1)}
            className={`min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors ${
              step === 1
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            1. جهّز البرومبت
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            onClick={() => setStep(2)}
            className={`min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors ${
              step === 2
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            2. الصق الـ JSON
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 3}
            disabled={!canPreview}
            onClick={() => canPreview && setStep(3)}
            className={`min-h-11 rounded-lg px-2 text-xs font-semibold transition-colors disabled:opacity-45 ${
              step === 3
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            3. معاينة وحفظ
          </button>
        </div>

        {/* STEP 1: Copy Formatting Prompt */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#0F766E]/25 bg-[#0F766E]/5 p-4 space-y-3 dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/10">
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                    انسخ برومبت التنسيق الذكي
                  </p>
                  <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#D1D5DB]">
                    انسخ البرومبت ده وابعته لأي AI (Gemini أو ChatGPT) مع نص
                    التقرير الخام وهيرجعلك JSON جاهز بنفس تنسيق وألوان المفكرة.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm sm:text-base font-semibold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {promptCopied ? (
                  <>
                    <Check className="h-5 w-5" />
                    <span>تم نسخ البرومبت للحافظة ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-5 w-5" />
                    <span>نسخ برومبت التنسيق للـ AI</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPromptText((prev) => !prev)}
                className="min-h-11 rounded-xl px-2 text-xs sm:text-sm font-medium text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]"
              >
                {showPromptText ? 'إخفاء نص البرومبت' : 'عرض نص البرومبت الكامل'}
              </button>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-11 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                التالي: لدي الـ JSON جاهز
              </button>
            </div>

            {showPromptText && (
              <pre
                dir="auto"
                className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs leading-relaxed text-[#374151] dark:border-[#262B38] dark:bg-[#0B0D11] dark:text-[#D1D5DB]"
              >
                {AI_IMPORT_PROMPT_TEMPLATE}
              </pre>
            )}
          </div>
        )}

        {/* STEP 2: Paste JSON or Upload .json */}
        {step === 2 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <ClipboardPaste className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>لصق من الحافظة</span>
              </button>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]">
                <Upload className="h-4 w-4" />
                <span>رفع ملف .json</span>
                <input
                  type="file"
                  accept=".json,application/json,text/plain"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              {rawJson && (
                <button
                  type="button"
                  onClick={() => setRawJson('')}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-xs sm:text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>مسح</span>
                </button>
              )}
            </div>

            <textarea
              dir="ltr"
              rows={9}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='{\n  "title": "...",\n  "blocks": [ ... ]\n}'
              aria-label="كود JSON المستورد"
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 font-mono text-base text-start leading-relaxed text-[#111827] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-[#F3F4F6]"
            />

            {/* Live Validation Pill */}
            {!rawJson.trim() ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#6B7280] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
                <FileJson className="h-4 w-4 shrink-0" />
                <span>
                  يمكنك لصق رد الـ AI كاملًا حتى لو احتوى على علامات ```json أو نص محيط.
                </span>
              </div>
            ) : parseResult?.ok && convertedPayload ? (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold tabular-nums">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>
                    صالح ✓ — {convertedPayload.appendedBlocks.length} بلوك،{' '}
                    {parseResult.data.references.length} مصدر،{' '}
                    {parseResult.data.notes.length} ملاحظة
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <Eye className="h-4 w-4" />
                  <span>معاينة وحفظ</span>
                </button>
              </div>
            ) : (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs sm:text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-100"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{parseResult && !parseResult.ok ? parseResult.error : ''}</span>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: Live Styled TipTap Preview & Save */}
        {step === 3 && convertedPayload && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28] space-y-1">
              <h4 dir="auto" className="font-bold text-base text-[#111827] dark:text-[#F3F4F6]">
                {convertedPayload.title}
              </h4>
              {convertedPayload.summary && (
                <p dir="auto" className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                  {convertedPayload.summary}
                </p>
              )}
              {mode === 'append' && (
                <p className="pt-1 text-xs font-semibold tabular-nums text-[#0F766E] dark:text-[#14B8A6]">
                  سيتم إلحاق {convertedPayload.appendedBlocks.length} عنصر ودمج{' '}
                  {convertedPayload.addedReferences.length} مصدر جديد و
                  {convertedPayload.notes.length} ملاحظة.
                </p>
              )}
            </div>

            {/* Live Styled TipTap Preview Box */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                معاينة حية بنفس تنسيق وألوان التطبيق:
              </span>
              <div className="max-h-64 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#0B0D11]">
                <TipTapReadonlyPreview doc={convertedPayload.contentJson} />
              </div>
            </div>

            {/* Target Folder & Tags when creating a new report */}
            {mode === 'create' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="import-folder" className="block text-sm font-medium">
                    المجلد الهدف
                  </label>
                  <select
                    id="import-folder"
                    value={selectedFolderId}
                    onChange={(e) => setSelectedFolderId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  >
                    <option value="">بدون مجلد (غير مصنف)</option>
                    {folders.map((folder) => (
                      <option key={folder.clientId} value={folder.clientId}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="import-tags" className="block text-sm font-medium">
                    الوسوم
                  </label>
                  <input
                    id="import-tags"
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="وسم1، وسم2"
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep(2)}
                className="min-h-11 sm:flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
              >
                تعديل الـ JSON
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="inline-flex min-h-12 sm:flex-2 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-base font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {mode === 'append'
                    ? 'إلحاق الفقرات والمصادر للتقرير'
                    : 'حفظ وإنشاء التقرير المستورد'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
