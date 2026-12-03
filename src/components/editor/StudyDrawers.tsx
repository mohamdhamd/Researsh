'use client';

import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FileDown,
  Highlighter,
  ListTree,
  Plus,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  NOTE_HIGHLIGHT_COLORS,
  REFERENCE_TYPE_LABELS,
  SEMANTIC_HIGHLIGHTS,
} from '@/lib/report-constants';
import type { HighlightSnippet, TocHeading } from '@/lib/tiptap-utils';
import type {
  ReferenceType,
  ReportNoteItem,
  ReportReferenceItem,
} from '@/types';

export function TocListContent({
  headings,
  onJump,
  onExportSection,
}: {
  headings: TocHeading[];
  onJump: (index: number) => void;
  onExportSection?: (headingIndex: number) => void;
}) {
  if (headings.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D1D5DB] p-4 text-center text-xs text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
        <ListTree className="mx-auto mb-1.5 h-5 w-5 opacity-70" />
        <p>أضف عناوين (H1 / H2 / H3) ليظهر الفهرس تلقائيًا.</p>
      </div>
    );
  }

  return (
    <nav aria-label="فهرس التقرير" className="space-y-1">
      {headings.map((h) => (
        <div key={`${h.index}-${h.text}`} className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onJump(h.index)}
            className={`flex min-h-11 min-w-0 flex-1 items-center rounded-xl px-2.5 py-2 text-start text-sm transition-colors hover:bg-[#F3F4F6] dark:hover:bg-[#1A1E28] ${
              h.level === 1
                ? 'font-bold text-[#111827] dark:text-[#F3F4F6]'
                : h.level === 2
                ? 'ps-5 font-medium text-[#374151] dark:text-[#D1D5DB]'
                : 'ps-8 text-xs text-[#6B7280] dark:text-[#9CA3AF]'
            }`}
          >
            <span className="line-clamp-2 leading-snug" dir="auto">
              {h.text}
            </span>
          </button>

          {onExportSection && (
            <button
              type="button"
              onClick={() => onExportSection(h.index)}
              title="تصدير هذا القسم PDF"
              aria-label={`تصدير قسم ${h.text} بصيغة PDF`}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-transparent text-[#6B7280] transition-colors hover:border-[#E5E7EB] hover:bg-[#F3F4F6] hover:text-[#0F766E] dark:text-[#9CA3AF] dark:hover:border-[#262B38] dark:hover:bg-[#1A1E28] dark:hover:text-[#14B8A6]"
            >
              <FileDown className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}

export function HighlightsSummaryContent({
  highlights,
}: {
  highlights: HighlightSnippet[];
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { label: string; badgeClass: string; items: HighlightSnippet[] }
    >();

    for (const def of SEMANTIC_HIGHLIGHTS) {
      map.set(def.label, {
        label: def.label,
        badgeClass: def.badgeClass,
        items: [],
      });
    }

    for (const item of highlights) {
      const existing = map.get(item.label);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.label, {
          label: item.label,
          badgeClass:
            'bg-[#F3F4F6] text-[#111827] border-[#D1D5DB] dark:bg-[#1A1E28] dark:text-[#F3F4F6] dark:border-[#2E3545]',
          items: [item],
        });
      }
    }

    return Array.from(map.values()).filter((g) => g.items.length > 0);
  }, [highlights]);

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failures
    }
  }

  if (highlights.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#D1D5DB] p-6 text-center dark:border-[#2E3545]">
        <Highlighter className="mx-auto mb-2 h-6 w-6 text-[#0F766E] dark:text-[#14B8A6]" />
        <p className="text-sm font-semibold">لا توجد تمييزات (Highlights) بعد</p>
        <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          حدد أي جملة أثناء القراءة واضغط على أحد الألوان الدلالية لتظهر هنا
          مرتبة للمراجعة السريعة.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {grouped.map((group) => (
        <div key={group.label} className="space-y-2">
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${group.badgeClass}`}
            >
              {group.label} ({group.items.length})
            </span>
          </div>

          <div className="space-y-2">
            {group.items.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <p
                  dir="auto"
                  className="text-sm leading-relaxed text-[#111827] dark:text-[#F3F4F6]"
                >
                  {item.text}
                </p>
                <button
                  type="button"
                  onClick={() => copyText(item.id, item.text)}
                  aria-label="نسخ النص المميز"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#6B7280] hover:bg-black/5 dark:text-[#9CA3AF] dark:hover:bg-white/10"
                >
                  {copiedId === item.id ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReferencesDrawerContent({
  references,
  onSaveList,
}: {
  references: ReportReferenceItem[];
  onSaveList: (next: ReportReferenceItem[], toastMsg: string) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState<ReferenceType>('article');
  const [summary, setSummary] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function startEdit(ref: ReportReferenceItem) {
    setEditingId(ref.id);
    setTitle(ref.title);
    setUrl(ref.url);
    setType(ref.type);
    setSummary(ref.summary);
    setFormError(null);
  }

  function resetForm() {
    setEditingId(null);
    setTitle('');
    setUrl('');
    setSummary('');
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('عنوان المرجع مطلوب.');
      return;
    }
    const cleanUrl = url.trim();
    if (cleanUrl && !/^https?:\/\/.+/i.test(cleanUrl)) {
      setFormError('الرابط يجب أن يبدأ بـ http:// أو https://');
      return;
    }

    setSaving(true);
    if (editingId) {
      const next = references.map((r) =>
        r.id === editingId
          ? {
              ...r,
              title: title.trim(),
              url: cleanUrl,
              type,
              summary: summary.trim(),
            }
          : r
      );
      await onSaveList(next, 'تم تحديث المصدر.');
    } else {
      const nextItem: ReportReferenceItem = {
        id:
          typeof crypto !== 'undefined' &&
          typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}`,
        title: title.trim(),
        url: cleanUrl,
        type,
        summary: summary.trim(),
        createdAt: new Date().toISOString(),
      };
      await onSaveList([nextItem, ...references], 'تمت إضافة المصدر بنجاح.');
    }
    setSaving(false);
    resetForm();
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]"
      >
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold">
            {editingId ? 'تعديل المصدر' : 'إضافة مصدر جديد'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-11 px-2 text-xs font-medium text-[#0F766E] dark:text-[#14B8A6]"
            >
              إلغاء التعديل
            </button>
          )}
        </div>

        {formError && (
          <p className="text-xs text-rose-700 dark:text-rose-300">{formError}</p>
        )}

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="عنوان المصدر أو الورقة *"
          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            aria-label="نوع المصدر"
            value={type}
            onChange={(e) => setType(e.target.value as ReferenceType)}
            className="min-h-11 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
          >
            {Object.entries(REFERENCE_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <input
            type="url"
            dir="ltr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            className="min-h-11 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-end dark:border-[#2E3545] dark:bg-[#12151C]"
          />
        </div>

        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="ملخص مختصر متاح دون إنترنت..."
          className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
        />

        <button
          type="submit"
          disabled={saving || !title.trim()}
          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <Plus className="h-4 w-4" />
          <span>{editingId ? 'حفظ تعديلات المصدر' : 'إضافة المصدر'}</span>
        </button>
      </form>

      {references.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] p-6 text-center text-sm text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
          <Bookmark className="mx-auto mb-1.5 h-6 w-6 opacity-70" />
          <p>لا توجد مصادر مضافة لهذا التقرير.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {references.map((ref) => (
            <div
              key={ref.id}
              className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 dark:border-[#262B38]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <span className="inline-block rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-semibold text-[#374151] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                    {REFERENCE_TYPE_LABELS[ref.type] ?? 'مصدر'}
                  </span>
                  <h5 className="font-bold text-sm text-[#111827] dark:text-[#F3F4F6]">
                    {ref.title}
                  </h5>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(ref)}
                    aria-label={`تعديل ${ref.title}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveList(
                        references.filter((r) => r.id !== ref.id),
                        'تم حذف المصدر.'
                      )
                    }
                    aria-label={`حذف ${ref.title}`}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {ref.summary && (
                <p
                  dir="auto"
                  className="rounded-lg bg-[#F9FAFB] p-2.5 text-xs leading-relaxed text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
                >
                  {ref.summary}
                </p>
              )}

              {ref.url && (
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline dark:text-[#14B8A6]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>فتح الرابط خارجياً</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotesDrawerContent({
  notes,
  onSaveList,
}: {
  notes: ReportNoteItem[];
  onSaveList: (next: ReportNoteItem[], toastMsg: string) => Promise<void>;
}) {
  const [quote, setQuote] = useState('');
  const [noteText, setNoteText] = useState('');
  const [color, setColor] = useState<string>(NOTE_HIGHLIGHT_COLORS[0].hex);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function startEdit(note: ReportNoteItem) {
    setEditingId(note.id);
    setQuote(note.quote);
    setNoteText(note.noteText);
    setColor(note.color || NOTE_HIGHLIGHT_COLORS[0].hex);
  }

  function resetForm() {
    setEditingId(null);
    setQuote('');
    setNoteText('');
    setColor(NOTE_HIGHLIGHT_COLORS[0].hex);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim() || saving) return;

    setSaving(true);
    const now = new Date().toISOString();
    if (editingId) {
      const next = notes.map((n) =>
        n.id === editingId
          ? {
              ...n,
              quote: quote.trim(),
              noteText: noteText.trim(),
              color,
              updatedAt: now,
            }
          : n
      );
      await onSaveList(next, 'تم تحديث الملاحظة.');
    } else {
      const nextNote: ReportNoteItem = {
        id:
          typeof crypto !== 'undefined' &&
          typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}`,
        quote: quote.trim(),
        noteText: noteText.trim(),
        color,
        createdAt: now,
        updatedAt: now,
      };
      await onSaveList([nextNote, ...notes], 'تمت إضافة الملاحظة.');
    }
    setSaving(false);
    resetForm();
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]"
      >
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold">
            {editingId ? 'تعديل الملاحظة' : 'ملاحظة جديدة'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="min-h-11 px-2 text-xs font-medium text-[#0F766E] dark:text-[#14B8A6]"
            >
              إلغاء
            </button>
          )}
        </div>

        <input
          type="text"
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          placeholder="اقتباس مرتبط (اختياري)"
          className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
        />

        <textarea
          rows={3}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="نص الملاحظة *"
          className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {NOTE_HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setColor(c.hex)}
                aria-label={c.label}
                className={`h-11 w-11 rounded-full border-2 ${
                  color === c.hex
                    ? 'border-[#111827] dark:border-white'
                    : 'border-[#D1D5DB]'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={saving || !noteText.trim()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Plus className="h-4 w-4" />
            <span>{editingId ? 'حفظ التعديل' : 'إضافة'}</span>
          </button>
        </div>
      </form>

      {notes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] p-6 text-center text-sm text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
          <StickyNote className="mx-auto mb-1.5 h-6 w-6 opacity-70" />
          <p>لا توجد ملاحظات بعد. حدد نصًا في التقرير واضغط «إضافة ملاحظة».</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <div
              key={note.id}
              className="rounded-xl border border-[#E5E7EB] p-3.5 space-y-2 dark:border-[#262B38]"
            >
              {note.quote && (
                <blockquote
                  dir="auto"
                  className="rounded-lg px-3 py-2 text-xs leading-relaxed text-[#111827]"
                  style={{ backgroundColor: note.color || '#FEF3C7' }}
                >
                  «{note.quote}»
                </blockquote>
              )}

              <div className="flex items-start justify-between gap-2">
                <p
                  dir="auto"
                  className="flex-1 text-sm leading-relaxed text-[#111827] dark:text-[#F3F4F6]"
                >
                  {note.noteText}
                </p>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(note)}
                    aria-label="تعديل الملاحظة"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveList(
                        notes.filter((n) => n.id !== note.id),
                        'تم حذف الملاحظة.'
                      )
                    }
                    aria-label="حذف الملاحظة"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
