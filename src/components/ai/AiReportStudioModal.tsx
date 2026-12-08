'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileJson,
  Loader2,
  Paperclip,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  StickyNote,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { createResearchEditorExtensions } from '@/components/editor/extensions';
import {
  CHATBOT_PROVIDERS,
  type ChatbotProviderId,
  compileMasterPrompt,
  DEFAULT_MASTER_PROMPT_TEMPLATE,
  DETAIL_LEVEL_OPTIONS,
  type DetailLevelKey,
  loadChatbotPreferences,
  loadSavedMasterPrompt,
  type PromptExtrasConfig,
  resetSavedMasterPrompt,
  resolveChatbotTarget,
  saveChatbotPreferences,
  saveMasterPrompt,
} from '@/lib/ai-prompt-template';
import {
  readTextFileSafely,
  TEXT_FILE_INPUT_ACCEPT,
} from '@/lib/files/read-text-file';
import {
  chunkLargeTextForAi,
  LARGE_TEXT_CHUNK_THRESHOLD_CHARS,
} from '@/lib/files/smart-text-importer';
import {
  type ConvertedReportPayload,
  convertImportToReportPayload,
} from '@/lib/import-to-tiptap';
import { diagnoseAndParseJson } from '@/lib/json-doctor';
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
        <div className="h-4 w-3/4 rounded bg-[#E5E7EB] dark:bg-[#262B38]" />
      </div>
    );
  }

  return <EditorContent editor={editor} />;
}

export interface AiReportStudioModalProps {
  open: boolean;
  mode: 'create' | 'append';
  folders: FolderItem[];
  existingReportTitle?: string;
  existingReferences?: ReportReferenceItem[];
  initialRawText?: string;
  defaultStep?: 1 | 2 | 3;
  onClose: () => void;
  onConfirmCreate?: (
    payload: ConvertedReportPayload & { folderId: string | null }
  ) => Promise<boolean>;
  onConfirmAppend?: (payload: ConvertedReportPayload) => Promise<boolean>;
}

export function AiReportStudioModal({
  open,
  mode,
  folders,
  existingReportTitle,
  existingReferences = [],
  initialRawText,
  defaultStep = 1,
  onClose,
  onConfirmCreate,
  onConfirmAppend,
}: AiReportStudioModalProps) {
  const { showToast } = useAppContext();

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Tab 1: Prompt Studio state
  const [rawText, setRawText] = useState('');
  const [detailLevel, setDetailLevel] = useState<DetailLevelKey>('balanced');
  const [extras, setExtras] = useState<PromptExtrasConfig>({
    includeTables: true,
    includePracticalExamples: true,
    includeReviewNotes: true,
  });

  const [masterTemplate, setMasterTemplate] = useState(
    DEFAULT_MASTER_PROMPT_TEMPLATE
  );
  const [isCustomTemplate, setIsCustomTemplate] = useState(false);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);

  const [chatbotId, setChatbotId] = useState<ChatbotProviderId>('gemini');
  const [customChatbotUrl, setCustomChatbotUrl] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [justOpenedBot, setJustOpenedBot] = useState(false);
  const [activeChunkIdx, setActiveChunkIdx] = useState(0);

  // Tab 2: JSON Importer & Doctor state
  const [rawJson, setRawJson] = useState('');
  const [repairCopied, setRepairCopied] = useState(false);

  // Tab 3: Live Preview & Save state
  const [editableTitle, setEditableTitle] = useState('');
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [tagsList, setTagsList] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Load persisted prompt & chatbot settings on open
  useEffect(() => {
    if (!open) return;
    setStep(defaultStep);
    if (initialRawText !== undefined) {
      setRawText(initialRawText);
    }
    setPromptCopied(false);
    setJustOpenedBot(false);
    setRepairCopied(false);

    const savedPrompt = loadSavedMasterPrompt();
    setMasterTemplate(savedPrompt.template);
    setIsCustomTemplate(savedPrompt.isCustom);

    const botPrefs = loadChatbotPreferences();
    setChatbotId(botPrefs.providerId);
    setCustomChatbotUrl(botPrefs.customUrl);
  }, [open, defaultStep, initialRawText]);

  const textChunks = useMemo(
    () =>
      rawText.length > LARGE_TEXT_CHUNK_THRESHOLD_CHARS
        ? chunkLargeTextForAi(rawText)
        : [],
    [rawText]
  );

  const safeChunkIndex =
    textChunks.length > 0 ? Math.min(activeChunkIdx, textChunks.length - 1) : 0;

  useEffect(() => {
    setActiveChunkIdx(0);
  }, [rawText]);

  const effectivePromptRawText = useMemo(() => {
    if (textChunks.length > 1) {
      const chunk = textChunks[safeChunkIndex];
      return `[${chunk.label}]\n\n${chunk.text}`;
    }
    return rawText;
  }, [textChunks, safeChunkIndex, rawText]);

  const compiledPrompt = useMemo(
    () =>
      compileMasterPrompt({
        template: masterTemplate,
        rawText: effectivePromptRawText,
        detailLevel,
        extras,
      }),
    [masterTemplate, effectivePromptRawText, detailLevel, extras]
  );

  const chatbotTarget = useMemo(
    () => resolveChatbotTarget(chatbotId, customChatbotUrl),
    [chatbotId, customChatbotUrl]
  );

  const diagnosis = useMemo(() => diagnoseAndParseJson(rawJson), [rawJson]);

  const convertedPayload = useMemo(() => {
    if (!diagnosis.data) return null;
    return convertImportToReportPayload(diagnosis.data, {
      existingReferences: mode === 'append' ? existingReferences : [],
    });
  }, [diagnosis.data, mode, existingReferences]);

  // Sync preview metadata when validated JSON changes
  useEffect(() => {
    if (!convertedPayload) return;
    setEditableTitle(convertedPayload.title);
    setTagsList(convertedPayload.tags);
  }, [convertedPayload]);

  const jsonLineCount = useMemo(
    () => (rawJson ? rawJson.split(/\r?\n/).length : 0),
    [rawJson]
  );

  function handleSelectChatbot(nextId: ChatbotProviderId) {
    setChatbotId(nextId);
    saveChatbotPreferences(nextId, customChatbotUrl);
  }

  function handleCustomUrlChange(urlVal: string) {
    setCustomChatbotUrl(urlVal);
    saveChatbotPreferences(chatbotId, urlVal);
  }

  function writeClipboardWithFallback(text: string): boolean {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
      return true;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  function handleCopyPromptOnly() {
    const ok = writeClipboardWithFallback(compiledPrompt);
    if (ok) {
      setPromptCopied(true);
      showToast('تم نسخ البرومبت الذكي بنجاح ✓', 'success');
      window.setTimeout(() => setPromptCopied(false), 2500);
    } else {
      showToast('تعذر النسخ التلقائي — يمكنك فتح البرومبت ونسخه يدويًا.', 'info');
      setTemplateEditorOpen(true);
    }
  }

  function handleCopyAndOpenChatbot(textToCopy: string, isRepair = false) {
    if (chatbotId === 'custom' && !chatbotTarget.url) {
      showToast(
        'أدخل رابط الشات بوت المخصص أولًا (يبدأ بـ https://) ثم اضغط مجددًا.',
        'error'
      );
      return;
    }

    writeClipboardWithFallback(textToCopy);
    if (chatbotTarget.url) {
      window.open(chatbotTarget.url, '_blank', 'noopener,noreferrer');
    }

    if (isRepair) {
      setRepairCopied(true);
      showToast(
        `تم نسخ برومبت التصليح وفتح ${chatbotTarget.name} — الصق الكود وهات الرد المصلح.`,
        'success'
      );
      window.setTimeout(() => setRepairCopied(false), 3000);
    } else {
      setPromptCopied(true);
      setJustOpenedBot(true);
      showToast(
        'تم نسخ البرومبت — اعمل لصق (Paste) في الشات وهات الـ JSON هنا',
        'success'
      );
      window.setTimeout(() => setPromptCopied(false), 2800);
    }
  }

  function handleSaveTemplate() {
    saveMasterPrompt(masterTemplate);
    setIsCustomTemplate(
      masterTemplate.trim() !== DEFAULT_MASTER_PROMPT_TEMPLATE.trim()
    );
    showToast('تم حفظ نسختك من البرومبت الأساسي للاستخدام القادم.', 'success');
  }

  function handleResetTemplate() {
    const restored = resetSavedMasterPrompt();
    setMasterTemplate(restored);
    setIsCustomTemplate(false);
    showToast('تم استعادة البرومبت الافتراضي الأساسي.', 'info');
  }

  async function handlePasteJsonClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('الحافظة فارغة حاليًا.', 'info');
        return;
      }
      setRawJson(text);
      showToast('تم لصق الـ JSON وفحصه مباشرة.', 'success');
    } catch {
      showToast('المتصفح منع قراءة الحافظة — الصق داخل المربع يدويًا.', 'info');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await readTextFileSafely(file);
      setRawJson(res.text);
      showToast(`تم قراءة الملف «${res.fileName}» (${res.detectedEncoding}).`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر قراءة الملف المختار.',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  }

  function handleApplyAutoFix() {
    if (!diagnosis.fixedJson) return;
    setRawJson(diagnosis.fixedJson);
    showToast('تم تطبيق الإصلاح التلقائي السريع بنجاح ✓', 'success');
  }

  function handleCopyRepairPrompt() {
    if (!diagnosis.repairPrompt) return;
    writeClipboardWithFallback(diagnosis.repairPrompt);
    setRepairCopied(true);
    showToast('تم نسخ برومبت التصليح للـ AI ✓', 'success');
    window.setTimeout(() => setRepairCopied(false), 2500);
  }

  function handleAddTagChip() {
    const parts = newTagInput
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setTagsList((prev) => Array.from(new Set([...prev, ...parts])));
    setNewTagInput('');
  }

  function handleRemoveTagChip(tagToRemove: string) {
    setTagsList((prev) => prev.filter((t) => t !== tagToRemove));
  }

  async function handleFinalSubmit() {
    if (!convertedPayload || submitting) return;
    setSubmitting(true);
    try {
      const finalTitle = editableTitle.trim() || convertedPayload.title;
      const finalPayload: ConvertedReportPayload = {
        ...convertedPayload,
        title: finalTitle,
        tags: tagsList,
      };

      if (mode === 'create' && onConfirmCreate) {
        const ok = await onConfirmCreate({
          ...finalPayload,
          folderId: selectedFolderId || null,
        });
        if (ok) {
          setRawJson('');
          setRawText('');
        }
      } else if (mode === 'append' && onConfirmAppend) {
        const ok = await onConfirmAppend(finalPayload);
        if (ok) {
          setRawJson('');
          setRawText('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={() => !submitting && onClose()}
      title={
        mode === 'append'
          ? 'إضافة أجزاء بالـ AI للتقرير'
          : 'استوديو إنشاء التقارير بالـ AI'
      }
      badge={
        mode === 'append' && existingReportTitle
          ? `إلحاق إلى: ${existingReportTitle}`
          : 'Prompt Studio + Smart JSON Doctor'
      }
      maxWidthClass="sm:max-w-3xl"
    >
      <div className="space-y-4">
        {/* 3-Tab Segmented Stepper */}
        <div
          role="tablist"
          aria-label="خطوات إنشاء التقرير بالذكاء الاصطناعي"
          className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6] p-1.5 dark:border-[#262B38] dark:bg-[#1A1E28]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={step === 1}
            onClick={() => setStep(1)}
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs sm:text-sm font-semibold transition-all ${
              step === 1
                ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'text-[#6B7280] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 hidden sm:inline" />
            <span className="truncate">1. تجهيز البرومبت</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 2}
            onClick={() => setStep(2)}
            className={`relative inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs sm:text-sm font-semibold transition-all ${
              step === 2
                ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                : justOpenedBot
                ? 'ring-2 ring-[#0F766E]/40 text-[#0F766E] dark:ring-[#14B8A6]/40 dark:text-[#14B8A6]'
                : 'text-[#6B7280] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
            }`}
          >
            <FileJson className="h-3.5 w-3.5 shrink-0 hidden sm:inline" />
            <span className="truncate">2. استيراد الـ JSON</span>
            {diagnosis.status === 'valid' && (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-emerald-500"
              />
            )}
            {(diagnosis.status === 'syntax_error' ||
              diagnosis.status === 'schema_error') && (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-rose-500"
              />
            )}
            {diagnosis.status === 'fixable' && (
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={step === 3}
            disabled={!convertedPayload}
            onClick={() => convertedPayload && setStep(3)}
            className={`inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-xs sm:text-sm font-semibold transition-all disabled:opacity-45 ${
              step === 3
                ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'text-[#6B7280] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 hidden sm:inline" />
            <span className="truncate">3. معاينة وحفظ</span>
          </button>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: PROMPT STUDIO                                             */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="space-y-4">
            {/* Raw Research Text Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="studio-raw-text"
                className="block text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
              >
                النص الخام أو موضوع البحث
              </label>
              <textarea
                id="studio-raw-text"
                dir="auto"
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="الصق هنا نص التقرير الخام، ملاحظاتك، أو حتى اكتب عنوان وموضوع البحث اللي عايز الـ AI يشرحهولك..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-base leading-relaxed text-[#111827] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:focus:bg-[#12151C]"
              />
            </div>

            {/* Automatic Large-Text Smart Chunker for AI Handoff */}
            {textChunks.length > 1 && (
              <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/85 p-3.5 dark:border-amber-800/50 dark:bg-amber-950/35">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-950 dark:text-amber-100">
                    النص كبير — مقسّم أوتوماتيك إلى {textChunks.length} أجزاء ليتسع في الشات:
                  </p>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-[#12151C] dark:text-amber-200">
                    {textChunks[safeChunkIndex]?.label} (
                    {textChunks[safeChunkIndex]?.wordCount.toLocaleString('ar-EG')} كلمة)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {textChunks.map((chunk) => {
                    const selected = chunk.index === safeChunkIndex;
                    return (
                      <button
                        key={chunk.index}
                        type="button"
                        onClick={() => setActiveChunkIdx(chunk.index)}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors ${
                          selected
                            ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                            : 'border-amber-200 bg-white text-[#374151] hover:bg-amber-100/50 dark:border-amber-800/50 dark:bg-[#12151C] dark:text-[#D1D5DB]'
                        }`}
                      >
                        الجزء {chunk.index + 1}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                  انسخ البرومبت لكل جزء بالترتيب — احفظ الجزء 1 كـ تقرير جديد، ثم ألحق الأجزاء التالية بنفس التقرير عبر «إضافة أجزاء بالـ AI».
                </p>
              </div>
            )}

            {/* Detail Level + Optional Feature Pills */}
            <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]/70">
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                  مستوى الشرح (بالعامية المصرية + المصطلحات الإنجليزية):
                </p>
                <div className="flex flex-wrap gap-2">
                  {DETAIL_LEVEL_OPTIONS.map((opt) => {
                    const active = detailLevel === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setDetailLevel(opt.key)}
                        className={`min-h-11 rounded-xl border px-3.5 text-xs sm:text-sm font-semibold transition-colors ${
                          active
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
                <p className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                  إضافات اختيارية داخل التقرير:
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={extras.includeTables}
                    onClick={() =>
                      setExtras((prev) => ({
                        ...prev,
                        includeTables: !prev.includeTables,
                      }))
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      extras.includeTables
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {extras.includeTables && <Check className="h-3.5 w-3.5" />}
                    <span>جداول ومقارنات</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={extras.includePracticalExamples}
                    onClick={() =>
                      setExtras((prev) => ({
                        ...prev,
                        includePracticalExamples: !prev.includePracticalExamples,
                      }))
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      extras.includePracticalExamples
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {extras.includePracticalExamples && (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>أمثلة عملية</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={extras.includeReviewNotes}
                    onClick={() =>
                      setExtras((prev) => ({
                        ...prev,
                        includeReviewNotes: !prev.includeReviewNotes,
                      }))
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      extras.includeReviewNotes
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {extras.includeReviewNotes && (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>أسئلة مراجعة في الملاحظات</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Collapsible Master Prompt Editor */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]">
              <button
                type="button"
                aria-expanded={templateEditorOpen}
                onClick={() => setTemplateEditorOpen((v) => !v)}
                className="flex min-h-11 w-full items-center justify-between gap-2 px-3.5 py-2.5 text-start text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB] rounded-2xl dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
              >
                <div className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>تعديل البرومبت الأساسي</span>
                  {isCustomTemplate && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      معدّل
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-[#6B7280] transition-transform ${
                    templateEditorOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {templateEditorOpen && (
                <div className="space-y-3 border-t border-[#E5E7EB] p-3.5 dark:border-[#262B38]">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    <span>المتغيرات المتاحة:</span>
                    <code className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#1A1E28]">
                      {'{{RAW_TEXT}}'}
                    </code>
                    <code className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#1A1E28]">
                      {'{{DETAIL_LEVEL}}'}
                    </code>
                    <code className="rounded bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#1A1E28]">
                      {'{{EXTRA_INSTRUCTIONS}}'}
                    </code>
                  </div>

                  <textarea
                    aria-label="محرر البرومبت الأساسي"
                    dir="auto"
                    rows={8}
                    value={masterTemplate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMasterTemplate(val);
                      setIsCustomTemplate(
                        val.trim() !== DEFAULT_MASTER_PROMPT_TEMPLATE.trim()
                      );
                    }}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base sm:text-sm leading-relaxed text-[#111827] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveTemplate}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <Save className="h-4 w-4" />
                      <span>حفظ كبرومبت افتراضي</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetTemplate}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs sm:text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>استعادة الافتراضي</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Chatbot Picker + Sticky Action Bar */}
            <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]/80">
              <p className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                اختر الشات بوت المفضل للفتح المباشر:
              </p>

              <div className="flex flex-wrap gap-1.5">
                {CHATBOT_PROVIDERS.map((provider) => {
                  const selected = chatbotId === provider.id;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => handleSelectChatbot(provider.id)}
                      className={`min-h-11 rounded-xl border px-3 text-xs sm:text-sm font-semibold transition-colors ${
                        selected
                          ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                          : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                      }`}
                    >
                      {provider.name}
                    </button>
                  );
                })}
              </div>

              {chatbotId === 'custom' && (
                <div className="space-y-1">
                  <label
                    htmlFor="custom-chatbot-url"
                    className="block text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]"
                  >
                    رابط الشات بوت المخصص:
                  </label>
                  <input
                    id="custom-chatbot-url"
                    type="url"
                    dir="ltr"
                    value={customChatbotUrl}
                    onChange={(e) => handleCustomUrlChange(e.target.value)}
                    placeholder="https://grok.com/ or https://chat.deepseek.com/"
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-[#111827] outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                  />
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => handleCopyAndOpenChatbot(compiledPrompt, false)}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  <span>نسخ وفتح في {chatbotTarget.name}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyPromptOnly}
                  className="inline-flex min-h-12 sm:min-w-44 items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
                >
                  {promptCopied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span>تم النسخ ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>نسخ البرومبت فقط</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#111827] px-4 text-sm font-semibold text-white hover:bg-[#1F2937] dark:bg-[#F3F4F6] dark:text-[#111827]"
              >
                <span>التالي: لصق وفحص الـ JSON</span>
                <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
              </button>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: SMART JSON IMPORTER & DOCTOR                              */}
        {/* ================================================================ */}
        {step === 2 && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePasteJsonClipboard}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-3.5 text-sm font-semibold text-[#0F766E] dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
              >
                <ClipboardPaste className="h-4 w-4" />
                <span>لصق من الحافظة</span>
              </button>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]">
                <Upload className="h-4 w-4" />
                <span>رفع ملف .txt / .json</span>
                <input
                  type="file"
                  accept={TEXT_FILE_INPUT_ACCEPT}
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              {rawJson && (
                <button
                  type="button"
                  onClick={() => setRawJson('')}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>مسح</span>
                </button>
              )}

              {jsonLineCount > 0 && (
                <span className="ms-auto text-xs font-medium tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                  {jsonLineCount} سطر
                </span>
              )}
            </div>

            <textarea
              aria-label="كود JSON المستورد"
              dir="ltr"
              rows={9}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='{"title": "...", "blocks": [ ... ]}'
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 font-mono text-base sm:text-sm leading-relaxed text-[#111827] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#0B0D11] dark:text-[#F3F4F6]"
            />

            {/* LIVE SMART JSON DOCTOR DIAGNOSTIC PANEL */}
            {diagnosis.status === 'empty' && (
              <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-3 text-xs sm:text-sm text-[#6B7280] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
                <FileJson className="h-4 w-4 shrink-0" />
                <span>
                  الصق رد الذكاء الاصطناعي بالكامل هنا — ولو فيه أي غلطة قوس أو حقل،{' '}
                  <strong>مدقق الـ JSON</strong> هيطلعلك السطر ويجهزلك برومبت التصليح فورًا.
                </span>
              </div>
            )}

            {diagnosis.status === 'valid' && convertedPayload && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-100">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>الـ JSON سليم 100% ✓</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                  >
                    <span>معاينة التقرير</span>
                    <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs font-semibold tabular-nums">
                  <span className="rounded-lg bg-white/80 px-2.5 py-1 dark:bg-black/25">
                    {convertedPayload.appendedBlocks.length} قسم/بلوك
                  </span>
                  <span className="rounded-lg bg-white/80 px-2.5 py-1 dark:bg-black/25">
                    {diagnosis.data?.references.length ?? 0} مصدر
                  </span>
                  <span className="rounded-lg bg-white/80 px-2.5 py-1 dark:bg-black/25">
                    {diagnosis.data?.notes.length ?? 0} ملاحظة
                  </span>
                  <span className="rounded-lg bg-white/80 px-2.5 py-1 dark:bg-black/25">
                    {convertedPayload.attachments.length} مرفق
                  </span>
                </div>

                {diagnosis.autoFixesApplied.length > 0 && (
                  <p className="text-xs opacity-80">
                    • {diagnosis.autoFixesApplied.join(' • ')}
                  </p>
                )}
              </div>
            )}

            {diagnosis.status === 'fixable' && (
              <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <div className="space-y-1 text-xs sm:text-sm">
                    <p className="font-bold">
                      تم اكتشاف أخطاء بسيطة قابلة للإصلاح التلقائي
                    </p>
                    <ul className="list-disc ps-4 space-y-0.5 text-xs">
                      {diagnosis.autoFixesAvailable.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleApplyAutoFix}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700"
                  >
                    <Wand2 className="h-4 w-4" />
                    <span>إصلاح تلقائي سريع</span>
                  </button>

                  {convertedPayload && (
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-4 text-sm font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-[#12151C] dark:text-amber-100"
                    >
                      <span>تجاهل ومعاينة مباشرة</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {(diagnosis.status === 'syntax_error' ||
              diagnosis.status === 'schema_error') && (
              <div
                role="alert"
                className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-100"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-sm font-bold">
                      مدقق الـ JSON اكتشف{' '}
                      {diagnosis.status === 'syntax_error'
                        ? 'خطأ في صيغة الأقواس أو التنصيص'
                        : `${diagnosis.diagnostics.length} مشكلة في حقول التقرير`}
                    </p>

                    <ol className="space-y-1.5 text-xs sm:text-sm">
                      {diagnosis.diagnostics.map((d, idx) => (
                        <li
                          key={d.id}
                          className="rounded-xl border border-rose-200/80 bg-white/80 p-2.5 dark:border-rose-800/50 dark:bg-black/25"
                        >
                          <p className="font-bold text-rose-900 dark:text-rose-200">
                            {idx + 1}. {d.arabicTitle}
                          </p>
                          <p className="mt-0.5 leading-relaxed">{d.arabicDetail}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>

                {/* 3-line Code Snippet Around Broken Line */}
                {diagnosis.snippetLines.length > 0 && (
                  <div
                    dir="ltr"
                    className="overflow-x-auto rounded-xl border border-rose-300/70 bg-[#111827] p-2.5 font-mono text-xs text-slate-200"
                  >
                    {diagnosis.snippetLines.map((ln) => (
                      <div
                        key={ln.lineNumber}
                        className={`flex gap-3 px-2 py-0.5 rounded ${
                          ln.isError ? 'bg-rose-500/25 text-rose-200 font-bold' : ''
                        }`}
                      >
                        <span className="w-7 shrink-0 select-none text-end opacity-60 tabular-nums">
                          {ln.lineNumber}
                        </span>
                        <span className="whitespace-pre">{ln.text || ' '}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* One-Click AI Repair Prompt Box */}
                {diagnosis.repairPrompt && (
                  <div className="space-y-2 rounded-xl border border-rose-300/70 bg-white p-3 dark:border-rose-800/60 dark:bg-[#12151C]">
                    <p className="text-xs font-bold text-[#111827] dark:text-[#F3F4F6]">
                      تقدر تبعت الغلطة للـ AI فورًا عشان يصلحها ويرجعلك الـ JSON سليم:
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={handleCopyRepairPrompt}
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                      >
                        {repairCopied ? (
                          <>
                            <Check className="h-4 w-4 text-emerald-600" />
                            <span>تم نسخ برومبت التصليح ✓</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            <span>نسخ برومبت التصليح للـ AI</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyAndOpenChatbot(diagnosis.repairPrompt, true)
                        }
                        className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs sm:text-sm font-bold text-white hover:bg-rose-700"
                      >
                        <ExternalLink className="h-4 w-4" />
                        <span>نسخ وفتح في {chatbotTarget.name}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: LIVE STYLED PREVIEW & SAVE                                */}
        {/* ================================================================ */}
        {step === 3 && convertedPayload && (
          <div className="space-y-4">
            {/* Title + Folder + Tags Controls */}
            <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0F766E]/10 px-2.5 py-1 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                  {mode === 'append' ? 'إضافة للتقرير الحالي' : 'تقرير جديد'}
                </span>
                <span className="text-xs font-semibold tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
                  {mode === 'append'
                    ? `+${convertedPayload.appendedBlocks.length} بلوك • +${convertedPayload.addedReferences.length} مصدر • +${convertedPayload.notes.length} ملاحظة`
                    : `${convertedPayload.references.length} مصدر • ${convertedPayload.notes.length} ملاحظة`}
                  {convertedPayload.recallCards.length > 0
                    ? ` • ${convertedPayload.recallCards.length} بطاقة استرجاع`
                    : ''}
                </span>
              </div>

              {mode === 'create' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="studio-edit-title"
                        className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                      >
                        عنوان التقرير
                      </label>
                      <input
                        id="studio-edit-title"
                        type="text"
                        dir="auto"
                        value={editableTitle}
                        onChange={(e) => setEditableTitle(e.target.value)}
                        className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="studio-target-folder"
                        className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                      >
                        المجلد الهدف
                      </label>
                      <select
                        id="studio-target-folder"
                        value={selectedFolderId}
                        onChange={(e) => setSelectedFolderId(e.target.value)}
                        className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                      >
                        <option value="">بدون مجلد (غير مصنف)</option>
                        {folders.map((folder) => (
                          <option key={folder.clientId} value={folder.clientId}>
                            {folder.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Interactive Tags Chips */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="studio-new-tag"
                      className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                    >
                      الوسوم
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {tagsList.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#D1D5DB] bg-white ps-3 pe-1 text-xs font-medium text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTagChip(tag)}
                            aria-label={`إزالة وسم ${tag}`}
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#6B7280] hover:bg-rose-50 hover:text-rose-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      ))}
                      <div className="flex items-center gap-1.5">
                        <input
                          id="studio-new-tag"
                          type="text"
                          value={newTagInput}
                          onChange={(e) => setNewTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddTagChip();
                            }
                          }}
                          placeholder="أضف وسم..."
                          className="min-h-11 w-32 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base sm:text-sm text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                        />
                        <button
                          type="button"
                          onClick={handleAddTagChip}
                          className="min-h-11 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#0F766E] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#14B8A6]"
                        >
                          إضافة
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {convertedPayload.summary && (
                <p
                  dir="auto"
                  className="text-xs leading-relaxed text-[#4B5563] dark:text-[#D1D5DB]"
                >
                  {convertedPayload.summary}
                </p>
              )}
            </div>

            {/* Live Styled TipTap Preview */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                معاينة حية بنفس تنسيق وجداول وألوان التطبيق:
              </span>
              <div className="max-h-72 overflow-y-auto overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#0B0D11]">
                <TipTapReadonlyPreview doc={convertedPayload.contentJson} />
              </div>
            </div>

            {/* Extracted References, Attachments, Notes Compact Preview */}
            {(convertedPayload.references.length > 0 ||
              convertedPayload.attachments.length > 0 ||
              convertedPayload.notes.length > 0) && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <p className="flex items-center gap-1.5 font-bold text-[#111827] dark:text-[#F3F4F6]">
                    <Bookmark className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>المصادر ({convertedPayload.references.length})</span>
                  </p>
                  {convertedPayload.references.slice(0, 2).map((ref) => (
                    <p
                      key={ref.id}
                      dir="auto"
                      className="mt-1 truncate text-[#6B7280] dark:text-[#9CA3AF]"
                    >
                      • {ref.title}
                    </p>
                  ))}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <p className="flex items-center gap-1.5 font-bold text-[#111827] dark:text-[#F3F4F6]">
                    <Paperclip className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>المرفقات ({convertedPayload.attachments.length})</span>
                  </p>
                  {convertedPayload.attachments.slice(0, 2).map((att) => (
                    <p
                      key={att.id}
                      dir="auto"
                      className="mt-1 truncate text-[#6B7280] dark:text-[#9CA3AF]"
                    >
                      • {att.title}
                    </p>
                  ))}
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <p className="flex items-center gap-1.5 font-bold text-[#111827] dark:text-[#F3F4F6]">
                    <StickyNote className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>الملاحظات ({convertedPayload.notes.length})</span>
                  </p>
                  {convertedPayload.notes.slice(0, 2).map((n) => (
                    <p
                      key={n.id}
                      dir="auto"
                      className="mt-1 truncate text-[#6B7280] dark:text-[#9CA3AF]"
                    >
                      • {n.noteText}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Sticky Action Row */}
            <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep(2)}
                className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] sm:flex-1 dark:border-[#262B38] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
              >
                تعديل الـ JSON
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-base font-bold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 sm:flex-2 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {mode === 'append'
                    ? 'إلحاق الفقرات والمصادر للتقرير'
                    : 'حفظ التقرير وفتحه'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
