'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  buildSpeakableSummaryText,
  formatStructuredSummaryForClipboard,
} from '@/lib/summary-import';
import type {
  ReportItem,
  StructuredSummary,
  StructuredSummaryTerm,
} from '@/types';

export interface ReportSummaryCardProps {
  report: ReportItem;
  onOpenAiSummary: () => void;
  onSaveSummary: (next: StructuredSummary) => Promise<void> | void;
  onListenSummary?: (text: string) => void;
}

const STYLE_LABELS: Record<NonNullable<StructuredSummary['style']>, string> = {
  brief: 'ملخص سريع',
  balanced: 'ملخص المذاكرة',
  detailed: 'ملخص شامل',
};

export function ReportSummaryCard({
  report,
  onOpenAiSummary,
  onSaveSummary,
  onListenSummary,
}: ReportSummaryCardProps) {
  const existing = report.structuredSummary ?? null;

  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  // Manual inline edit form state
  const [tldrDraft, setTldrDraft] = useState('');
  const [pointsDraft, setPointsDraft] = useState<string[]>(['']);
  const [termsDraft, setTermsDraft] = useState<StructuredSummaryTerm[]>([]);
  const [takeawayDraft, setTakeawayDraft] = useState('');

  useEffect(() => {
    if (existing) {
      setTldrDraft(existing.tldr);
      setPointsDraft(
        existing.keyPoints.length > 0 ? existing.keyPoints : ['']
      );
      setTermsDraft(existing.keyTerms ?? []);
      setTakeawayDraft(existing.actionableTakeaway ?? '');
    } else {
      setTldrDraft(report.summary || '');
      setPointsDraft(['']);
      setTermsDraft([]);
      setTakeawayDraft('');
    }
  }, [existing, report.summary]);

  const startManualEdit = () => {
    if (existing) {
      setTldrDraft(existing.tldr);
      setPointsDraft(
        existing.keyPoints.length > 0 ? existing.keyPoints : ['']
      );
      setTermsDraft(existing.keyTerms ?? []);
      setTakeawayDraft(existing.actionableTakeaway ?? '');
    } else {
      setTldrDraft(report.summary || '');
      setPointsDraft(['']);
      setTermsDraft([]);
      setTakeawayDraft('');
    }
    setCollapsed(false);
    setEditing(true);
  };

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTldr = tldrDraft.trim();
    if (!cleanTldr) return;

    const cleanPoints = pointsDraft.map((p) => p.trim()).filter(Boolean);
    const cleanTerms = termsDraft
      .map((t) => ({ term: t.term.trim(), meaning: t.meaning.trim() }))
      .filter((t) => t.term && t.meaning);

    setSaving(true);
    try {
      await onSaveSummary({
        tldr: cleanTldr,
        keyPoints: cleanPoints.length > 0 ? cleanPoints : [cleanTldr],
        keyTerms: cleanTerms,
        actionableTakeaway: takeawayDraft.trim(),
        style: existing?.style ?? 'balanced',
        updatedAt: new Date().toISOString(),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopySummary = async () => {
    if (!existing) return;
    try {
      const formatted = formatStructuredSummaryForClipboard(
        report.title,
        existing
      );
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  // Manual Editor View
  if (editing) {
    return (
      <section
        aria-label="تعديل ملخص التقرير"
        className="rounded-2xl border border-[#0F766E]/40 bg-white p-4 shadow-sm sm:p-5 dark:border-[#14B8A6]/40 dark:bg-[#12151C]"
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
              {existing ? 'تعديل ملخص التقرير' : 'إضافة ملخص منظم للتقرير'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="إغلاق المحرر"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] dark:border-[#262B38]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="summary-tldr-input"
              className="block text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]"
            >
              الزتونة (ملخص التقرير في 2–3 سطور)
            </label>
            <textarea
              id="summary-tldr-input"
              dir="auto"
              required
              rows={3}
              value={tldrDraft}
              onChange={(e) => setTldrDraft(e.target.value)}
              placeholder="اكتب خلاصة البحث كلها بوضوح في سطرين أو ثلاثة..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                أهم النقاط
              </span>
              <button
                type="button"
                onClick={() => setPointsDraft((prev) => [...prev, ''])}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] px-3 text-xs font-semibold dark:border-[#262B38]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>نقطة جديدة</span>
              </button>
            </div>

            {pointsDraft.map((pt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  dir="auto"
                  value={pt}
                  onChange={(e) => {
                    const next = [...pointsDraft];
                    next[idx] = e.target.value;
                    setPointsDraft(next);
                  }}
                  placeholder={`النقطة ${idx + 1}...`}
                  className="min-h-11 flex-1 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
                {pointsDraft.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPointsDraft((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="حذف النقطة"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 dark:border-[#262B38] dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                مصطلحات أو أرقام مهمة (اختياري)
              </span>
              <button
                type="button"
                onClick={() =>
                  setTermsDraft((prev) => [...prev, { term: '', meaning: '' }])
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] px-3 text-xs font-semibold dark:border-[#262B38]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة مصطلح</span>
              </button>
            </div>

            {termsDraft.map((item, idx) => (
              <div key={idx} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  dir="auto"
                  value={item.term}
                  onChange={(e) => {
                    const next = [...termsDraft];
                    next[idx] = { ...item, term: e.target.value };
                    setTermsDraft(next);
                  }}
                  placeholder="المصطلح أو الرقم"
                  className="min-h-11 sm:w-1/3 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    dir="auto"
                    value={item.meaning}
                    onChange={(e) => {
                      const next = [...termsDraft];
                      next[idx] = { ...item, meaning: e.target.value };
                      setTermsDraft(next);
                    }}
                    placeholder="الشرح المختصر"
                    className="min-h-11 flex-1 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTermsDraft((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="حذف المصطلح"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 dark:border-[#262B38] dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="summary-takeaway-input"
              className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
            >
              الخلاصة العملية (اختياري)
            </label>
            <input
              id="summary-takeaway-input"
              type="text"
              dir="auto"
              value={takeawayDraft}
              onChange={(e) => setTakeawayDraft(e.target.value)}
              placeholder="إيه أهم حاجة نطلع بيها أو نطبقها من البحث ده؟"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              حفظ الملخص
            </button>
          </div>
        </form>
      </section>
    );
  }

  // Compact Banner When No Structured Summary Exists Yet
  if (!existing) {
    return (
      <section
        aria-label="ملخص التقرير"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]/80 px-4 py-3 dark:border-[#262B38] dark:bg-[#12151C]"
      >
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[#4B5563] dark:text-[#9CA3AF]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
          <span>عايز تراجع التقرير ده في دقيقة؟ جهّز ملخص منظم بالـ AI أو يدويًا.</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenAiSummary}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E]/10 px-3.5 text-xs sm:text-sm font-bold text-[#0F766E] hover:bg-[#0F766E]/15 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>تلخيص بالـ AI</span>
          </button>

          <button
            type="button"
            onClick={startManualEdit}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs sm:text-sm font-medium text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <Edit3 className="h-3.5 w-3.5 shrink-0" />
            <span>إضافة ملخص يدوي</span>
          </button>
        </div>
      </section>
    );
  }

  // Collapsible Elevated Structured Summary Card
  return (
    <section
      aria-labelledby="report-summary-card-heading"
      className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-expanded={!collapsed}
          className="inline-flex min-h-11 items-center gap-2 text-start"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
          <h2
            id="report-summary-card-heading"
            className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]"
          >
            ملخص التقرير
          </h2>
          {existing.style && (
            <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
              {STYLE_LABELS[existing.style]}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#6B7280] transition-transform ${
              collapsed ? '' : 'rotate-180'
            }`}
          />
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {onListenSummary && (
            <button
              type="button"
              onClick={() => onListenSummary(buildSpeakableSummaryText(existing))}
              aria-label="استمع للملخص"
              title="استمع للملخص"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#0F766E] hover:bg-[#F0FDFA] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#14B8A6]"
            >
              <Volume2 className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">استمع للملخص</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopySummary}
            aria-label="نسخ الملخص"
            title="نسخ الملخص"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{copied ? 'تم النسخ' : 'نسخ الملخص'}</span>
          </button>

          <button
            type="button"
            onClick={startManualEdit}
            aria-label="تعديل يدوي"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>تعديل يدوي</span>
          </button>

          <button
            type="button"
            onClick={onOpenAiSummary}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E]/10 px-3 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/15 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>تحديث بالـ AI</span>
          </button>
        </div>
      </div>

      {/* TL;DR Always Visible */}
      <div className="mt-3 rounded-xl border border-[#0F766E]/20 bg-[#F0FDFA]/70 px-3.5 py-2.5 dark:border-[#14B8A6]/25 dark:bg-[#0F766E]/10">
        <span className="mb-1 block text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
          الزتونة:
        </span>
        <p
          dir="auto"
          className="text-sm font-medium leading-7 text-[#111827] dark:text-[#F3F4F6]"
        >
          {existing.tldr}
        </p>
      </div>

      {/* Expanded Sections */}
      {!collapsed && (
        <div className="mt-3.5 space-y-3.5">
          {existing.keyPoints.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                أهم النقاط
              </h3>
              <ul
                dir="auto"
                className="list-disc space-y-1.5 ps-5 text-sm leading-7 text-[#1F2937] dark:text-[#E5E7EB]"
              >
                {existing.keyPoints.map((point, idx) => (
                  <li key={`${idx}-${point.slice(0, 12)}`}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          {existing.keyTerms && existing.keyTerms.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                مصطلحات وأرقام مهمة
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {existing.keyTerms.map((termItem, idx) => (
                  <div
                    key={`${idx}-${termItem.term}`}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs sm:text-sm dark:border-[#262B38] dark:bg-[#1A1E28]"
                  >
                    <strong
                      dir="auto"
                      className="block font-bold text-[#0F766E] dark:text-[#14B8A6]"
                    >
                      {termItem.term}
                    </strong>
                    <span
                      dir="auto"
                      className="text-[#4B5563] dark:text-[#D1D5DB]"
                    >
                      {termItem.meaning}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {existing.actionableTakeaway?.trim() && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/85 px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/35 dark:text-amber-100">
              <strong className="font-bold">الخلاصة العملية: </strong>
              <span dir="auto">{existing.actionableTakeaway}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
