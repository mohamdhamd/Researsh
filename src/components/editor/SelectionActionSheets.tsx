'use client';

import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
} from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import {
  NOTE_HIGHLIGHT_COLORS,
  REFERENCE_TYPE_LABELS,
} from '@/lib/report-constants';
import type { ReferenceType, ReportReferenceItem } from '@/types';

interface AddNoteSheetProps {
  open: boolean;
  quote: string;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: { quote: string; noteText: string; color: string }) => Promise<void>;
}

export function AddNoteSheet({
  open,
  quote,
  saving,
  onClose,
  onSave,
}: AddNoteSheetProps) {
  const [noteText, setNoteText] = useState('');
  const [color, setColor] = useState<string>(NOTE_HIGHLIGHT_COLORS[0].hex);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim() || saving) return;
    await onSave({ quote, noteText: noteText.trim(), color });
    setNoteText('');
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="إضافة ملاحظة مرتبطة بالنص">
      <form onSubmit={handleSubmit} className="space-y-4">
        {quote && (
          <div className="space-y-1">
            <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
              الاقتباس المحدد:
            </span>
            <blockquote
              dir="auto"
              className="rounded-xl border border-black/10 p-3 text-sm leading-relaxed text-[#111827]"
              style={{ backgroundColor: color }}
            >
              «{quote}»
            </blockquote>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="quote-note-input" className="block text-sm font-medium">
            ملاحظتك البحثية *
          </label>
          <textarea
            id="quote-note-input"
            rows={4}
            required
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="اكتب شرحك أو تعليقك أو ما يلزم مراجعته لاحقًا..."
            className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
            لون البطاقة:
          </span>
          {NOTE_HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              onClick={() => setColor(c.hex)}
              aria-label={c.label}
              className={`h-11 w-11 rounded-full border-2 ${
                color === c.hex
                  ? 'border-[#111827] dark:border-white scale-105'
                  : 'border-[#D1D5DB]'
              }`}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={saving || !noteText.trim()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>حفظ الملاحظة</span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}

interface AttachReferenceSheetProps {
  open: boolean;
  selectedText: string;
  references: ReportReferenceItem[];
  saving: boolean;
  onClose: () => void;
  onSelectExisting: (ref: ReportReferenceItem) => Promise<void>;
  onCreateAndAttach: (payload: {
    title: string;
    url: string;
    type: ReferenceType;
    summary: string;
  }) => Promise<void>;
}

export function AttachReferenceSheet({
  open,
  selectedText,
  references,
  saving,
  onClose,
  onSelectExisting,
  onCreateAndAttach,
}: AttachReferenceSheetProps) {
  const [tab, setTab] = useState<'existing' | 'new'>(
    references.length > 0 ? 'existing' : 'new'
  );
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState<ReferenceType>('article');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(references.length > 0 ? 'existing' : 'new');
      setError(null);
    }
  }, [open, references.length]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('عنوان المصدر مطلوب.');
      return;
    }
    const cleanUrl = url.trim();
    if (cleanUrl && !/^https?:\/\/.+/i.test(cleanUrl)) {
      setError('الرابط يجب أن يبدأ بـ http:// أو https://');
      return;
    }

    await onCreateAndAttach({
      title: title.trim(),
      url: cleanUrl,
      type,
      summary: summary.trim(),
    });
    setTitle('');
    setUrl('');
    setSummary('');
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="ربط النص بمصدر أو مرجع"
      badge={selectedText ? `النص: ${selectedText.slice(0, 38)}...` : undefined}
    >
      <div className="space-y-4">
        {/* Two Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F4F6] p-1 dark:bg-[#1A1E28]">
          <button
            type="button"
            onClick={() => setTab('existing')}
            className={`min-h-11 rounded-lg px-2 text-xs sm:text-sm font-semibold transition-colors ${
              tab === 'existing'
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            اختيار من مصادر التقرير ({references.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('new')}
            className={`min-h-11 rounded-lg px-2 text-xs sm:text-sm font-semibold transition-colors ${
              tab === 'new'
                ? 'bg-white text-[#111827] shadow-xs dark:bg-[#12151C] dark:text-[#F3F4F6]'
                : 'text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            إضافة لينك / مصدر جديد
          </button>
        </div>

        {tab === 'existing' ? (
          references.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] p-6 text-center dark:border-[#2E3545]">
              <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
                لا توجد مصادر محفوظة لهذا التقرير بعد.
              </p>
              <button
                type="button"
                onClick={() => setTab('new')}
                className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Plus className="h-4 w-4" />
                <span>أضف مصدرًا جديدًا</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {references.map((ref) => (
                <button
                  key={ref.id}
                  type="button"
                  disabled={saving}
                  onClick={() => onSelectExisting(ref)}
                  className="flex min-h-12 w-full items-start justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-start transition-colors hover:border-[#0F766E] hover:bg-white dark:border-[#262B38] dark:bg-[#1A1E28] dark:hover:border-[#14B8A6]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] dark:bg-[#12151C] dark:text-[#14B8A6]">
                        {REFERENCE_TYPE_LABELS[ref.type] ?? 'مصدر'}
                      </span>
                      <span className="font-semibold text-sm text-[#111827] dark:text-[#F3F4F6]">
                        {ref.title}
                      </span>
                    </div>
                    {ref.summary && (
                      <p className="line-clamp-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                        {ref.summary}
                      </p>
                    )}
                  </div>
                  <Link2 className="mt-1 h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                </button>
              ))}
            </div>
          )
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-3">
            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200">
                {error}
              </p>
            )}

            <div className="space-y-1">
              <label htmlFor="attach-ref-title" className="block text-sm font-medium">
                عنوان المصدر *
              </label>
              <input
                id="attach-ref-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثال: دراسة NASEM للتغذية"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="attach-ref-type" className="block text-sm font-medium">
                  النوع
                </label>
                <select
                  id="attach-ref-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as ReferenceType)}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                >
                  {Object.entries(REFERENCE_TYPE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="attach-ref-url" className="block text-sm font-medium">
                  الرابط (اختياري)
                </label>
                <input
                  id="attach-ref-url"
                  type="url"
                  dir="ltr"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base text-end dark:border-[#2E3545] dark:bg-[#1A1E28]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="attach-ref-summary" className="block text-sm font-medium">
                ملخص المصدر للقراءة دون إنترنت
              </label>
              <textarea
                id="attach-ref-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="اكتب أهم فكرة أو رقم في المصدر لتقرأه حتى بدون إنترنت..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>حفظ المصدر وربطه بالنص</span>
            </button>
          </form>
        )}
      </div>
    </BottomSheet>
  );
}

interface ReferencePreviewSheetProps {
  reference: ReportReferenceItem | null;
  fallbackHref?: string;
  onClose: () => void;
  onOpenReferencesDrawer: () => void;
}

export function ReferencePreviewSheet({
  reference,
  fallbackHref,
  onClose,
  onOpenReferencesDrawer,
}: ReferencePreviewSheetProps) {
  const open = Boolean(reference || fallbackHref);
  const externalUrl = reference?.url || (fallbackHref?.startsWith('http') ? fallbackHref : '');

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={reference?.title ?? 'رابط خارجي'}
      badge={
        reference
          ? REFERENCE_TYPE_LABELS[reference.type] ?? 'مصدر'
          : 'رابط'
      }
    >
      <div className="space-y-4">
        {reference ? (
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#14B8A6]">
              <Bookmark className="h-3.5 w-3.5" />
              <span>ملخص المصدر (متاح دون إنترنت)</span>
            </div>
            <p className="text-sm leading-relaxed text-[#111827] dark:text-[#F3F4F6]">
              {reference.summary || 'لم يُضف ملخص نصي لهذا المصدر بعد.'}
            </p>
          </div>
        ) : (
          <p className="text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            رابط ويب مرفق في نص التقرير.
          </p>
        )}

        {externalUrl && (
          <div className="rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs text-[#6B7280] dark:border-[#262B38] dark:text-[#9CA3AF]">
            <span className="block truncate" dir="ltr">
              {externalUrl}
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {reference && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReferencesDrawer();
              }}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              كل المصادر
            </button>
          )}
          {externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>فتح الرابط خارجياً</span>
            </a>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
