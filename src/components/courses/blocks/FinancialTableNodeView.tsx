'use client';

import React, { useMemo, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Check, Edit3, Plus, Table2, Trash2, X } from 'lucide-react';
import { formatStatementCellText } from '@/lib/courses/course-constants';
import type {
  FinancialTableRow,
  FinancialTableRowType,
  FinancialTableVariant,
} from '@/types';

const VARIANT_LABELS: Record<FinancialTableVariant, string> = {
  statement: 'قائمة مالية مصغرة',
  t_account: 'حساب أستاذ (T-Account)',
  comparison: 'جدول مقارنة',
};

export function FinancialTableNodeView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const isEditable = editor.isEditable;

  const title = String(node.attrs.title ?? 'قائمة مالية');
  const rawVariant = String(node.attrs.variant ?? 'statement');
  const variant: FinancialTableVariant =
    rawVariant === 't_account' || rawVariant === 'comparison'
      ? rawVariant
      : 'statement';
  const headers: string[] = useMemo(
    () =>
      Array.isArray(node.attrs.headers) && node.attrs.headers.length > 0
        ? node.attrs.headers
        : variant === 't_account'
        ? ['منه / مدين (Dr)', 'له / دائن (Cr)']
        : ['البند', 'القيمة'],
    [node.attrs.headers, variant]
  );
  const rows: FinancialTableRow[] = useMemo(
    () => (Array.isArray(node.attrs.rows) ? node.attrs.rows : []),
    [node.attrs.rows]
  );
  const footnote = String(node.attrs.footnote ?? '');

  // Edit form
  const [editingForm, setEditingForm] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftVariant, setDraftVariant] = useState<FinancialTableVariant>(variant);
  const [draftHeadersRaw, setDraftHeadersRaw] = useState(headers.join(' | '));
  const [draftRows, setDraftRows] = useState<FinancialTableRow[]>(rows);
  const [draftFootnote, setDraftFootnote] = useState(footnote);

  function openEditor() {
    setDraftTitle(title);
    setDraftVariant(variant);
    setDraftHeadersRaw(headers.join(' | '));
    setDraftRows(
      rows.length > 0
        ? rows
        : [
            { cells: ['إجمالي المبيعات', '150000'], rowType: 'normal' },
            { cells: ['خصم مسموح به', '-12500'], rowType: 'subtotal' },
            { cells: ['صافي المبيعات', '137500'], rowType: 'total' },
          ]
    );
    setDraftFootnote(footnote);
    setEditingForm(true);
  }

  function saveForm() {
    const cleanHeaders = draftHeadersRaw
      .split('|')
      .map((h) => h.trim())
      .filter(Boolean);
    const colCount = Math.max(2, cleanHeaders.length);
    const finalHeaders =
      cleanHeaders.length > 0 ? cleanHeaders : ['البند', 'القيمة'];

    const cleanRows = draftRows
      .map((r) => ({
        cells: Array.from({ length: colCount }).map(
          (_, cIdx) => (r.cells[cIdx] ?? '').trim()
        ),
        rowType: (r.rowType ?? 'normal') as FinancialTableRowType,
      }))
      .filter((r) => r.cells.some(Boolean));

    updateAttributes({
      title: draftTitle.trim() || 'جدول مالي',
      variant: draftVariant,
      headers: finalHeaders,
      rows: cleanRows,
      footnote: draftFootnote.trim(),
    });
    setEditingForm(false);
  }

  return (
    <NodeViewWrapper className="my-5 select-text" contentEditable={false}>
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        {/* Header */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
              <Table2 className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h4
                dir="auto"
                className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]"
              >
                {title}
              </h4>
              <span className="text-[11px] font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
                {VARIANT_LABELS[variant]}
              </span>
            </div>
          </div>

          {isEditable && !editingForm && (
            <div className="flex items-center gap-1">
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
                aria-label="حذف الجدول المالي"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {editingForm && isEditable ? (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                dir="auto"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="عنوان الجدول / الحساب"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
              <select
                value={draftVariant}
                onChange={(e) =>
                  setDraftVariant(e.target.value as FinancialTableVariant)
                }
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              >
                <option value="statement">قائمة مالية مصغرة</option>
                <option value="t_account">حساب أستاذ (T-Account)</option>
                <option value="comparison">جدول مقارنة</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                الأعمدة (مفصولة بـ | ):
              </label>
              <input
                type="text"
                dir="auto"
                value={draftHeadersRaw}
                onChange={(e) => setDraftHeadersRaw(e.target.value)}
                placeholder="البند | القيمة (ج.م)"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  صفوف الجدول ({draftRows.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftRows((prev) => [
                      ...prev,
                      {
                        cells: Array.from({
                          length: Math.max(2, draftHeadersRaw.split('|').length),
                        }).map(() => ''),
                        rowType: 'normal',
                      },
                    ])
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>صف جديد</span>
                </button>
              </div>

              {draftRows.map((row, rIdx) => {
                const cols = Math.max(2, draftHeadersRaw.split('|').length);
                return (
                  <div
                    key={rIdx}
                    className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-2.5 dark:border-[#262B38] dark:bg-[#12151C]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {Array.from({ length: cols }).map((_, cIdx) => (
                        <input
                          key={cIdx}
                          type="text"
                          dir="auto"
                          value={row.cells[cIdx] ?? ''}
                          onChange={(e) => {
                            const next = [...draftRows];
                            const nextCells = [...row.cells];
                            nextCells[cIdx] = e.target.value;
                            next[rIdx] = { ...row, cells: nextCells };
                            setDraftRows(next);
                          }}
                          placeholder={`عمود ${cIdx + 1}`}
                          className="min-h-11 min-w-[110px] flex-1 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                        />
                      ))}

                      <select
                        value={row.rowType ?? 'normal'}
                        onChange={(e) => {
                          const next = [...draftRows];
                          next[rIdx] = {
                            ...row,
                            rowType: e.target.value as FinancialTableRowType,
                          };
                          setDraftRows(next);
                        }}
                        aria-label="نوع الصف"
                        className="min-h-11 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-2 text-sm dark:border-[#2E3545] dark:bg-[#1A1E28]"
                      >
                        <option value="normal">عادي</option>
                        <option value="subtotal">مجموع فرعي</option>
                        <option value="total">إجمالي نهائي (=)</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          setDraftRows((prev) => prev.filter((_, i) => i !== rIdx))
                        }
                        aria-label="حذف الصف"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <input
              type="text"
              dir="auto"
              value={draftFootnote}
              onChange={(e) => setDraftFootnote(e.target.value)}
              placeholder="ملاحظة أسفل الجدول (اختياري)"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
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
                <span>حفظ الجدول</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {variant === 't_account' ? (
              <div className="overflow-x-auto">
                <div className="min-w-[300px] overflow-hidden rounded-xl border border-[#111827]/25 dark:border-[#D1D5DB]/25">
                  {/* T-Bar Horizontal Header */}
                  <div className="grid grid-cols-2 border-b-2 border-[#111827] bg-[#F9FAFB] text-center text-xs sm:text-sm font-bold text-[#111827] dark:border-[#D1D5DB] dark:bg-[#1A1E28] dark:text-[#F3F4F6]">
                    <div className="border-e-2 border-[#111827] px-3 py-2 dark:border-[#D1D5DB]">
                      {headers[0] || 'منه / مدين (Dr)'}
                    </div>
                    <div className="px-3 py-2">
                      {headers[1] || 'له / دائن (Cr)'}
                    </div>
                  </div>
                  <div className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
                    {rows.map((r, rIdx) => {
                      const isTotal = r.rowType === 'total';
                      const isSubtotal = r.rowType === 'subtotal';
                      return (
                        <div
                          key={rIdx}
                          className={`grid grid-cols-2 text-xs sm:text-sm ${
                            isTotal
                              ? 'border-t-2 border-b-4 border-double border-[#111827] bg-[#F0FDFA]/60 font-bold dark:border-[#F3F4F6] dark:bg-[#0F766E]/15'
                              : isSubtotal
                              ? 'border-t border-[#9CA3AF] bg-[#F9FAFB] font-bold dark:bg-[#1A1E28]'
                              : 'bg-white dark:bg-[#12151C]'
                          }`}
                        >
                          <div
                            dir="auto"
                            className="border-e-2 border-[#111827] px-3 py-2 font-mono tabular-nums dark:border-[#D1D5DB]"
                          >
                            {formatStatementCellText(r.cells[0] ?? '')}
                          </div>
                          <div
                            dir="auto"
                            className="px-3 py-2 font-mono tabular-nums"
                          >
                            {formatStatementCellText(r.cells[1] ?? '')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E5E7EB] dark:border-[#262B38]">
                <table className="w-full min-w-[300px] border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                      {headers.map((h, hIdx) => (
                        <th
                          key={hIdx}
                          dir="auto"
                          className={`px-3 py-2.5 font-bold ${
                            variant === 'statement' && hIdx > 0
                              ? 'text-end'
                              : 'text-start'
                          }`}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
                    {rows.map((r, rIdx) => {
                      const isTotal = r.rowType === 'total';
                      const isSubtotal = r.rowType === 'subtotal';
                      return (
                        <tr
                          key={rIdx}
                          className={
                            isTotal
                              ? 'bg-[#F0FDFA]/70 font-bold text-[#111827] dark:bg-[#0F766E]/15 dark:text-[#F3F4F6]'
                              : isSubtotal
                              ? 'border-t border-[#9CA3AF] bg-[#F9FAFB] font-bold dark:bg-[#1A1E28]'
                              : 'bg-white dark:bg-[#12151C]'
                          }
                        >
                          {headers.map((_, cIdx) => {
                            const rawCell = r.cells[cIdx] ?? '';
                            const isNumericCol = variant === 'statement' && cIdx > 0;
                            const formatted = isNumericCol
                              ? formatStatementCellText(rawCell)
                              : rawCell;
                            return (
                              <td
                                key={cIdx}
                                dir={isNumericCol ? 'ltr' : 'auto'}
                                className={`px-3 py-2.5 ${
                                  isNumericCol
                                    ? 'text-end font-mono tabular-nums'
                                    : 'text-start'
                                } ${
                                  isTotal
                                    ? 'border-t border-[#111827] border-b-4 border-double dark:border-[#F3F4F6]'
                                    : isSubtotal
                                    ? 'border-t border-[#9CA3AF]'
                                    : ''
                                }`}
                              >
                                {formatted}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {footnote && (
              <p
                dir="auto"
                className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]"
              >
                * {footnote}
              </p>
            )}
          </div>
        )}
      </section>
    </NodeViewWrapper>
  );
}
