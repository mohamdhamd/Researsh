'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FileText,
  Highlighter,
  Loader2,
  RotateCcw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import {
  CHATBOT_PROVIDERS,
  type ChatbotProviderId,
  loadChatbotPreferences,
  resolveChatbotTarget,
  saveChatbotPreferences,
} from '@/lib/ai-prompt-template';
import {
  buildStructuredSummaryRecord,
  diagnoseAndParseSummaryInput,
  type SummaryImportData,
} from '@/lib/summary-import';
import {
  compileSummaryPrompt,
  DEFAULT_SUMMARY_PROMPT_TEMPLATE,
  gatherReportContentForSummary,
  loadSavedSummaryPrompt,
  resetSavedSummaryPrompt,
  saveSummaryPrompt,
  SUMMARY_DEPTH_OPTIONS,
} from '@/lib/summary-prompt-template';
import type { ReportItem, StructuredSummary, SummaryDepthStyle } from '@/types';

export interface AiSummaryModalProps {
  open: boolean;
  report: ReportItem;
  onClose: () => void;
  onSaveStructuredSummary: (summary: StructuredSummary) => Promise<void> | void;
}

export function AiSummaryModal({
  open,
  report,
  onClose,
  onSaveStructuredSummary,
}: AiSummaryModalProps) {
  const { showToast } = useAppContext();

  const [step, setStep] = useState<1 | 2>(1);
  const [depth, setDepth] = useState<SummaryDepthStyle>('balanced');
  const [includeHighlights, setIncludeHighlights] = useState(true);

  const [masterTemplate, setMasterTemplate] = useState(
    DEFAULT_SUMMARY_PROMPT_TEMPLATE
  );
  const [isCustomTemplate, setIsCustomTemplate] = useState(false);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);

  const [chatbotId, setChatbotId] = useState<ChatbotProviderId>('gemini');
  const [customChatbotUrl, setCustomChatbotUrl] = useState('');
  const [promptCopied, setPromptCopied] = useState(false);
  const [justOpenedBot, setJustOpenedBot] = useState(false);

  const [rawPaste, setRawPaste] = useState('');
  const [repairCopied, setRepairCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const gathered = useMemo(
    () => gatherReportContentForSummary(report, includeHighlights),
    [report, includeHighlights]
  );

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setPromptCopied(false);
    setJustOpenedBot(false);
    setRepairCopied(false);
    setIncludeHighlights(
      gathered.highlightsCount > 0 || gathered.notesCount > 0
    );

    const saved = loadSavedSummaryPrompt();
    setMasterTemplate(saved.template);
    setIsCustomTemplate(saved.isCustom);

    const botPrefs = loadChatbotPreferences();
    setChatbotId(botPrefs.providerId);
    setCustomChatbotUrl(botPrefs.customUrl);
  }, [open, gathered.highlightsCount, gathered.notesCount]);

  const compiledPrompt = useMemo(
    () =>
      compileSummaryPrompt({
        template: masterTemplate,
        reportTitle: report.title,
        reportText: gathered.reportText,
        depth,
        highlightsSection: gathered.highlightsSection,
      }),
    [masterTemplate, report.title, gathered.reportText, depth, gathered.highlightsSection]
  );

  const chatbotTarget = useMemo(
    () => resolveChatbotTarget(chatbotId, customChatbotUrl),
    [chatbotId, customChatbotUrl]
  );

  const diagnosis = useMemo(
    () => diagnoseAndParseSummaryInput(rawPaste),
    [rawPaste]
  );

  const previewData: SummaryImportData | null =
    diagnosis.data ??
    (diagnosis.status === 'plain_text' ? diagnosis.plainTextFallback : null);

  async function handleCopyPromptOnly() {
    try {
      await navigator.clipboard.writeText(compiledPrompt);
      setPromptCopied(true);
      showToast('تم نسخ برومبت التلخيص بنجاح ✓', 'success');
      window.setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      showToast('تعذر النسخ التلقائي — انسخ البرومبت يدويًا.', 'error');
    }
  }

  async function handleCopyAndOpenBot(text: string, isRepair = false) {
    if (!chatbotTarget.url) {
      showToast('أدخل رابط الشات بوت المخصص أولاً (https://...).', 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      if (isRepair) {
        setRepairCopied(true);
      } else {
        setPromptCopied(true);
        setJustOpenedBot(true);
        setStep(2);
      }
      window.open(chatbotTarget.url, '_blank', 'noopener,noreferrer');
      showToast(`تم النسخ وفتح ${chatbotTarget.name} ✓`, 'success');
    } catch {
      window.open(chatbotTarget.url, '_blank', 'noopener,noreferrer');
      if (!isRepair) setStep(2);
      showToast('تم فتح الشات بوت — تأكد من نسخ النص يدويًا.', 'info');
    }
  }

  async function handlePasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('الحافظة فارغة حاليًا.', 'info');
        return;
      }
      setRawPaste(text);
    } catch {
      showToast('تعذر قراءة الحافظة — الصق بالضغط داخل المربع.', 'info');
    }
  }

  function handleApplyAutoFix() {
    if (diagnosis.fixedJson) {
      setRawPaste(diagnosis.fixedJson);
      showToast('تم تطبيق الإصلاح التلقائي على الـ JSON ✓', 'success');
    }
  }

  async function handleSaveSummaryData(data: SummaryImportData) {
    setSaving(true);
    try {
      const record = buildStructuredSummaryRecord(data, depth);
      await onSaveStructuredSummary(record);
      setRawPaste('');
      onClose();
      showToast('تم حفظ ملخص التقرير بنجاح ✓', 'success');
    } catch {
      showToast('تعذر حفظ الملخص.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      onClose={() => !saving && onClose()}
      title="استوديو تلخيص التقرير بالـ AI"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Stepper Pills */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F3F4F6] p-1.5 dark:bg-[#1A1E28]">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`min-h-11 rounded-xl px-3 text-xs sm:text-sm font-bold transition-colors ${
              step === 1
                ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'text-[#6B7280] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
            }`}
          >
            1. نسخ برومبت التلخيص
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`min-h-11 rounded-xl px-3 text-xs sm:text-sm font-bold transition-colors ${
              step === 2
                ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                : 'text-[#6B7280] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
            }`}
          >
            2. لصق وحفظ الملخص
          </button>
        </div>

        {/* ================================================================ */}
        {/* STEP 1: PROMPT BUILDER + LAUNCHER                               */}
        {/* ================================================================ */}
        {step === 1 && (
          <div className="space-y-4">
            {/* Gathered Content Word Count & Highlights Status */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs dark:border-[#262B38] dark:bg-[#1A1E28]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827] dark:text-[#F3F4F6]">
                <FileText className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span className="tabular-nums">
                  ~{gathered.wordCount.toLocaleString('ar-EG')} كلمة من التقرير — جاهز للنسخ
                </span>
              </span>

              {(gathered.highlightsCount > 0 || gathered.notesCount > 0) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  <Highlighter className="h-3 w-3" />
                  <span>
                    {gathered.highlightsCount} تظليل • {gathered.notesCount} ملاحظة
                  </span>
                </span>
              )}
            </div>

            {/* Depth Selector */}
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                عمق وحجم الملخص
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {SUMMARY_DEPTH_OPTIONS.map((opt) => {
                  const selected = depth === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setDepth(opt.key)}
                      className={`min-h-11 rounded-xl border px-3 text-xs sm:text-sm font-semibold transition-colors ${
                        selected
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

            {/* Focus on User Highlights Toggle */}
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 dark:border-[#262B38] dark:bg-[#12151C]">
              <span className="text-xs sm:text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
                التركيز على الهايلايتس والملاحظات بتاعتي
              </span>
              <input
                type="checkbox"
                checked={includeHighlights}
                onChange={(e) => setIncludeHighlights(e.target.checked)}
                className="h-5 w-5 accent-[#0F766E] dark:accent-[#14B8A6]"
              />
            </label>

            {/* Collapsible Master Prompt Editor */}
            <div className="rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]">
              <button
                type="button"
                onClick={() => setTemplateEditorOpen((prev) => !prev)}
                className="flex min-h-11 w-full items-center justify-between px-3.5 text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]"
              >
                <span className="flex items-center gap-2">
                  <Settings2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>تعديل برومبت التلخيص الأساسي</span>
                  {isCustomTemplate && (
                    <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-[11px] font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                      مخصص
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    templateEditorOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {templateEditorOpen && (
                <div className="space-y-2.5 border-t border-[#E5E7EB] p-3.5 dark:border-[#262B38]">
                  <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    المتغيرات المتاحة: <code dir="ltr">{'{{REPORT_TITLE}}'}</code> •{' '}
                    <code dir="ltr">{'{{SUMMARY_DEPTH}}'}</code> •{' '}
                    <code dir="ltr">{'{{HIGHLIGHTS_SECTION}}'}</code> •{' '}
                    <code dir="ltr">{'{{REPORT_TEXT}}'}</code>
                  </p>
                  <textarea
                    dir="auto"
                    rows={7}
                    value={masterTemplate}
                    onChange={(e) => setMasterTemplate(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 font-mono text-sm leading-relaxed dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const def = resetSavedSummaryPrompt();
                        setMasterTemplate(def);
                        setIsCustomTemplate(false);
                        showToast('تمت استعادة برومبت التلخيص الافتراضي.', 'info');
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-3 text-xs font-semibold dark:border-[#262B38]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>استعادة الافتراضي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        saveSummaryPrompt(masterTemplate);
                        setIsCustomTemplate(
                          masterTemplate.trim() !==
                            DEFAULT_SUMMARY_PROMPT_TEMPLATE.trim()
                        );
                        showToast('تم حفظ برومبت التلخيص للمرات القادمة ✓', 'success');
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>حفظ البرومبت</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Saved Chatbot Selector */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                الشات بوت المفضل للفتح المباشر
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CHATBOT_PROVIDERS.map((bot) => {
                  const selected = chatbotId === bot.id;
                  return (
                    <button
                      key={bot.id}
                      type="button"
                      onClick={() => {
                        setChatbotId(bot.id);
                        saveChatbotPreferences(bot.id, customChatbotUrl);
                      }}
                      className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors ${
                        selected
                          ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                          : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                      }`}
                    >
                      {bot.name}
                    </button>
                  );
                })}
              </div>

              {chatbotId === 'custom' && (
                <input
                  type="url"
                  dir="ltr"
                  value={customChatbotUrl}
                  onChange={(e) => {
                    setCustomChatbotUrl(e.target.value);
                    saveChatbotPreferences('custom', e.target.value);
                  }}
                  placeholder="https://your-ai-chat.example.com"
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-start dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
              )}
            </div>

            {/* Sticky Action Footer */}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={() => void handleCopyAndOpenBot(compiledPrompt, false)}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>نسخ وفتح في {chatbotTarget.name}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-85" />
              </button>

              <button
                type="button"
                onClick={handleCopyPromptOnly}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                {promptCopied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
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
        )}

        {/* ================================================================ */}
        {/* STEP 2: PASTE JSON OR PLAIN TEXT + JSON DOCTOR + PREVIEW         */}
        {/* ================================================================ */}
        {step === 2 && (
          <div className="space-y-4">
            {justOpenedBot && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  البرومبت منسوخ الآن! الصقه في {chatbotTarget.name} ثم الصق الرد هنا (JSON أو نص عادي).
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                الصق رد الـ AI (JSON أو ملخص نصي/نقاط)
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>لصق من الحافظة</span>
                </button>
                {rawPaste && (
                  <button
                    type="button"
                    onClick={() => setRawPaste('')}
                    aria-label="مسح النص"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:bg-rose-50 hover:text-rose-600 dark:border-[#262B38] dark:text-[#9CA3AF]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              dir="auto"
              rows={6}
              value={rawPaste}
              onChange={(e) => setRawPaste(e.target.value)}
              placeholder='الصق كود الـ {"tldr": ..., "keyPoints": [...]} أو الصق ملخصًا نصيًا مباشرة...'
              className="w-full rounded-2xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-base leading-relaxed text-[#111827] focus:border-[#0F766E] focus:bg-white focus:outline-none dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />

            {/* Auto-fix notices */}
            {diagnosis.autoFixesApplied.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {diagnosis.autoFixesApplied.map((note) => (
                  <span
                    key={note}
                    className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 dark:bg-sky-950/50 dark:text-sky-200"
                  >
                    ✓ {note}
                  </span>
                ))}
              </div>
            )}

            {/* Fixable JSON Alert */}
            {diagnosis.status === 'fixable' && (
              <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/40">
                <div className="flex items-start gap-2 text-xs text-amber-950 dark:text-amber-100">
                  <Wand2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">تم رصد أخطاء تنسيق بسيطة قابلة للإصلاح تلقائيًا:</p>
                    <ul className="mt-1 list-disc ps-4">
                      {diagnosis.autoFixesAvailable.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleApplyAutoFix}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>إصلاح تلقائي سريع</span>
                </button>
              </div>
            )}

            {/* Syntax / Schema Errors with Smart JSON Doctor + Plain Text Fallback */}
            {(diagnosis.status === 'syntax_error' ||
              diagnosis.status === 'schema_error') && (
              <div className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-3.5 dark:border-rose-800/60 dark:bg-rose-950/40">
                <div className="flex items-start gap-2 text-rose-900 dark:text-rose-100">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="space-y-1 text-xs">
                    <p className="font-bold">مدقق الـ JSON رصد المشكلة التالية:</p>
                    {diagnosis.diagnostics.map((d) => (
                      <p key={d.id}>
                        • <strong>{d.arabicTitle}:</strong> {d.arabicDetail}
                      </p>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(diagnosis.repairPrompt);
                      setRepairCopied(true);
                      showToast('تم نسخ برومبت التصليح ✓', 'success');
                    }}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                  >
                    {repairCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>تم النسخ ✓</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>نسخ برومبت التصليح</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyAndOpenBot(diagnosis.repairPrompt, true)
                    }
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>نسخ وفتح في {chatbotTarget.name}</span>
                  </button>
                </div>

                {diagnosis.plainTextFallback && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void handleSaveSummaryData(diagnosis.plainTextFallback!)
                    }
                    className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-900 hover:bg-amber-50 dark:border-amber-700/60 dark:bg-[#12151C] dark:text-amber-200"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>تجاهل خطأ الـ JSON وحفظ كملخص نصي سريع</span>
                  </button>
                )}
              </div>
            )}

            {/* Plain-text graceful notice */}
            {diagnosis.status === 'plain_text' && diagnosis.plainTextFallback && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-100">
                تم التعرف على النص كملخص نصي/نقاط تلقائيًا — راجع المعاينة واضغط «حفظ كملخص نصي سريع».
              </div>
            )}

            {/* Live Preview of Valid JSON or Plain-Text Fallback */}
            {previewData && (
              <div className="space-y-3 rounded-2xl border border-[#0F766E]/30 bg-[#F0FDFA]/50 p-4 dark:border-[#14B8A6]/30 dark:bg-[#0F766E]/10">
                <div className="flex items-center justify-between text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  <span>معاينة الملخص المنظم</span>
                  <span>{previewData.keyPoints.length} نقاط</span>
                </div>

                <div className="rounded-xl bg-white p-3 text-sm leading-relaxed text-[#111827] dark:bg-[#12151C] dark:text-[#F3F4F6]">
                  <strong className="mb-1 block text-xs text-[#0F766E] dark:text-[#14B8A6]">
                    الزتونة:
                  </strong>
                  <p dir="auto">{previewData.tldr}</p>
                </div>

                {previewData.keyPoints.length > 0 && (
                  <ul
                    dir="auto"
                    className="list-disc space-y-1.5 ps-5 text-xs sm:text-sm text-[#1F2937] dark:text-[#E5E7EB]"
                  >
                    {previewData.keyPoints.map((pt, idx) => (
                      <li key={`${idx}-${pt.slice(0, 12)}`}>{pt}</li>
                    ))}
                  </ul>
                )}

                {previewData.keyTerms && previewData.keyTerms.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {previewData.keyTerms.map((item, idx) => (
                      <div
                        key={`${idx}-${item.term}`}
                        className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs dark:border-[#262B38] dark:bg-[#12151C]"
                      >
                        <strong className="block text-[#0F766E] dark:text-[#14B8A6]">
                          {item.term}
                        </strong>
                        <span className="text-[#4B5563] dark:text-[#9CA3AF]">
                          {item.meaning}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {previewData.actionableTakeaway?.trim() && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100">
                    <strong>الخلاصة العملية: </strong>
                    {previewData.actionableTakeaway}
                  </div>
                )}

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveSummaryData(previewData)}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {diagnosis.status === 'plain_text'
                      ? 'حفظ كملخص نصي سريع'
                      : 'حفظ الملخص في التقرير'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
