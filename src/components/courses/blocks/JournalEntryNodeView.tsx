'use client';

import React, { useMemo, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  checkJournalBalance,
  formatAccountingNumber,
} from '@/lib/courses/course-constants';
import type { JournalEntryLine } from '@/types';

export function JournalEntryNodeView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const isEditable = editor.isEditable;

  const title = String(node.attrs.title ?? 'قيد يومية');
  const dateStr = String(node.attrs.date ?? '');
  const description = String(node.attrs.description ?? '');
  const explanation = String(node.attrs.explanation ?? '');
  const lines: JournalEntryLine[] = useMemo(
    () => (Array.isArray(node.attrs.lines) ? node.attrs.lines : []),
    [node.attrs.lines]
  );

  // Active Study Toggle ("Test Yourself") defaults visible only in edit mode, or user can toggle cleanly
  const [hiddenSolution, setHiddenSolution] = useState(false);

  // Edit Form State
  const [editingForm, setEditingForm] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftDate, setDraftDate] = useState(dateStr);
  const [draftDesc, setDraftDesc] = useState(description);
  const [draftExplanation, setDraftExplanation] = useState(explanation);
  const [draftLines, setDraftLines] = useState<JournalEntryLine[]>(lines);

  const balance = useMemo(() => checkJournalBalance(lines), [lines]);
  const draftBalance = useMemo(() => checkJournalBalance(draftLines), [draftLines]);

  function openEditor() {
    setDraftTitle(title);
    setDraftDate(dateStr);
    setDraftDesc(description);
    setDraftExplanation(explanation);
    setDraftLines(
      lines.length > 0
        ? lines
        : [
            { account: 'حـ/ النقدية بالصندوق', debit: 1000, credit: 0, note: '' },
            { account: 'حـ/ المبيعات', debit: 0, credit: 1000, note: '' },
          ]
    );
    setEditingForm(true);
  }

  function saveForm() {
    const cleanLines = draftLines
      .map((l) => ({
        account: l.account.trim(),
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        note: (l.note ?? '').trim(),
      }))
      .filter((l) => l.account || l.debit > 0 || l.credit > 0);

    updateAttributes({
      title: draftTitle.trim() || 'قيد يومية',
      date: draftDate.trim(),
      description: draftDesc.trim(),
      lines: cleanLines,
      explanation: draftExplanation.trim(),
    });
    setEditingForm(false);
  }

  return (
    <NodeViewWrapper className="my-5 select-text" contentEditable={false}>
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        {/* Header */}
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              <BookOpen className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]">
                  {title}
                </h4>
                {dateStr && (
                  <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-xs font-medium tabular-nums text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
                    {dateStr}
                  </span>
                )}
              </div>
              {description && (
                <p
                  dir="auto"
                  className="mt-1 text-xs sm:text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]"
                >
                  {description}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!isEditable && !editingForm && (
              <button
                type="button"
                onClick={() => setHiddenSolution((prev) => !prev)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  hiddenSolution
                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200'
                }`}
              >
                {hiddenSolution ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>إظهار القيد والتفسير</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>إخفاء الحل (اختبر نفسك)</span>
                  </>
                )}
              </button>
            )}

            {isEditable && !editingForm && (
              <>
                <button
                  type="button"
                  onClick={openEditor}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>تعديل</span>
                </button>
                <button
                  type="button"
                  onClick={deleteNode}
                  aria-label="حذف القيد"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Edit Mode Form */}
        {editingForm && isEditable ? (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                dir="auto"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="عنوان القيد"
                className="min-h-11 sm:col-span-2 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
              <input
                type="text"
                dir="auto"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                placeholder="التاريخ (اختياري)"
                className="min-h-11 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
            </div>

            <textarea
              dir="auto"
              rows={2}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder="وصف العملية المالية (مثال: شراء معدات بمبلغ 50,000 نقدًا)..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  سطور القيد ({draftBalance.balanced ? 'متزن ✓' : `فرق: ${draftBalance.diff}`})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftLines((prev) => [
                      ...prev,
                      { account: '', debit: 0, credit: 0, note: '' },
                    ])
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>سطر قيد</span>
                </button>
              </div>

              {draftLines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5 sm:grid-cols-12 dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <input
                    type="text"
                    dir="auto"
                    value={line.account}
                    onChange={(e) => {
                      const next = [...draftLines];
                      next[idx] = { ...line, account: e.target.value };
                      setDraftLines(next);
                    }}
                    placeholder="اسم الحساب (حـ/...)"
                    className="min-h-11 sm:col-span-5 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <input
                    type="number"
                    dir="ltr"
                    value={line.debit}
                    onChange={(e) => {
                      const next = [...draftLines];
                      next[idx] = { ...line, debit: Number(e.target.value) || 0 };
                      setDraftLines(next);
                    }}
                    placeholder="مدين"
                    aria-label="مدين"
                    className="min-h-11 sm:col-span-3 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <input
                    type="number"
                    dir="ltr"
                    value={line.credit}
                    onChange={(e) => {
                      const next = [...draftLines];
                      next[idx] = { ...line, credit: Number(e.target.value) || 0 };
                      setDraftLines(next);
                    }}
                    placeholder="دائن"
                    aria-label="دائن"
                    className="min-h-11 sm:col-span-3 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="حذف السطر"
                    className="inline-flex h-11 w-full sm:col-span-1 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <textarea
              dir="auto"
              rows={2}
              value={draftExplanation}
              onChange={(e) => setDraftExplanation(e.target.value)}
              placeholder="ليه الحساب ده مدين وده دائن؟ التفسير المحاسبي..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingForm(false)}
                className="min-h-11 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-medium dark:border-[#262B38] dark:bg-[#12151C]"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={saveForm}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>حفظ القيد</span>
              </button>
            </div>
          </div>
        ) : hiddenSolution ? (
          <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-4 text-center text-xs sm:text-sm text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-100">
            حاول تكوّن القيد المحاسبي (من حساب / إلى حساب) في ذهنك أو على ورقة أولاً، ثم اضغط <strong>«إظهار القيد والتفسير»</strong> للتحقق.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Responsive Accounting Journal Table */}
            <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] dark:border-[#262B38]">
              <table className="w-full min-w-[320px] border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                    <th className="px-3 py-2.5 text-start font-bold">
                      الحساب / البيان
                    </th>
                    <th className="px-3 py-2.5 text-end font-bold whitespace-nowrap">
                      مدين (Dr)
                    </th>
                    <th className="px-3 py-2.5 text-end font-bold whitespace-nowrap">
                      دائن (Cr)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
                  {lines.map((line, idx) => {
                    const isCreditLine = (Number(line.credit) || 0) > 0 && (Number(line.debit) || 0) === 0;
                    return (
                      <tr
                        key={`${idx}-${line.account}`}
                        className="bg-white dark:bg-[#12151C]"
                      >
                        <td
                          dir="auto"
                          className={`px-3 py-2.5 ${
                            isCreditLine ? 'ps-7 text-[#4B5563] dark:text-[#D1D5DB]' : 'font-semibold text-[#111827] dark:text-[#F3F4F6]'
                          }`}
                        >
                          <div>{line.account}</div>
                          {line.note && (
                            <div className="mt-0.5 text-[11px] font-normal text-[#6B7280] dark:text-[#9CA3AF]">
                              {line.note}
                            </div>
                          )}
                        </td>
                        <td
                          dir="ltr"
                          className="px-3 py-2.5 text-end font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F3F4F6]"
                        >
                          {formatAccountingNumber(line.debit)}
                        </td>
                        <td
                          dir="ltr"
                          className="px-3 py-2.5 text-end font-mono font-semibold tabular-nums text-[#111827] dark:text-[#F3F4F6]"
                        >
                          {formatAccountingNumber(line.credit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#D1D5DB] bg-[#F9FAFB] font-bold dark:border-[#2E3545] dark:bg-[#1A1E28]">
                    <td className="px-3 py-2.5 text-start">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          balance.balanced
                            ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200'
                            : 'bg-rose-100 text-rose-900 dark:bg-rose-950/70 dark:text-rose-200'
                        }`}
                      >
                        {balance.balanced ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>متزن ✓</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>غير متزن (فرق: {formatAccountingNumber(balance.diff)})</span>
                          </>
                        )}
                      </span>
                    </td>
                    <td
                      dir="ltr"
                      className="border-b-4 border-double border-[#111827] px-3 py-2.5 text-end font-mono tabular-nums dark:border-[#F3F4F6]"
                    >
                      {formatAccountingNumber(balance.totalDebit)}
                    </td>
                    <td
                      dir="ltr"
                      className="border-b-4 border-double border-[#111827] px-3 py-2.5 text-end font-mono tabular-nums dark:border-[#F3F4F6]"
                    >
                      {formatAccountingNumber(balance.totalCredit)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {explanation && (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                <strong className="text-[#0F766E] dark:text-[#14B8A6]">التفسير: </strong>
                <span dir="auto">{explanation}</span>
              </div>
            )}
          </div>
        )}
      </section>
    </NodeViewWrapper>
  );
}
