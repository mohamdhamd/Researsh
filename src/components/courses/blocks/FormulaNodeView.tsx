'use client';

import React, { useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Check, Edit3, Lightbulb, Plus, Sigma, Trash2, X } from 'lucide-react';
import { KatexDisplay } from '@/components/courses/KatexDisplay';
import type { FormulaVariableItem } from '@/types';

export function FormulaNodeView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const isEditable = editor.isEditable;

  const nameAr = String(node.attrs.nameAr ?? 'معادلة محاسبية');
  const nameEn = String(node.attrs.nameEn ?? '');
  const latex = String(node.attrs.latex ?? '');
  const practicalMeaning = String(node.attrs.practicalMeaning ?? '');
  const variables: FormulaVariableItem[] = Array.isArray(node.attrs.variables)
    ? node.attrs.variables
    : [];

  const [editingForm, setEditingForm] = useState(false);
  const [draftNameAr, setDraftNameAr] = useState(nameAr);
  const [draftNameEn, setDraftNameEn] = useState(nameEn);
  const [draftLatex, setDraftLatex] = useState(latex);
  const [draftPractical, setDraftPractical] = useState(practicalMeaning);
  const [draftVars, setDraftVars] = useState<FormulaVariableItem[]>(variables);

  function openEditor() {
    setDraftNameAr(nameAr);
    setDraftNameEn(nameEn);
    setDraftLatex(latex);
    setDraftPractical(practicalMeaning);
    setDraftVars(variables.length > 0 ? variables : [{ symbol: '', meaning: '' }]);
    setEditingForm(true);
  }

  function saveForm() {
    const cleanVars = draftVars
      .map((v) => ({ symbol: v.symbol.trim(), meaning: v.meaning.trim() }))
      .filter((v) => v.symbol || v.meaning);
    updateAttributes({
      nameAr: draftNameAr.trim() || 'معادلة محاسبية',
      nameEn: draftNameEn.trim(),
      latex: draftLatex.trim(),
      variables: cleanVars,
      practicalMeaning: draftPractical.trim(),
    });
    setEditingForm(false);
  }

  return (
    <NodeViewWrapper className="my-5 select-text" contentEditable={false}>
      <section className="rounded-2xl border border-[#0F766E]/25 bg-white p-4 shadow-xs dark:border-[#14B8A6]/30 dark:bg-[#12151C]">
        {/* Card Header */}
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
              <Sigma className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]">
                {nameAr}
              </h4>
              {nameEn && (
                <p
                  dir="ltr"
                  className="text-start text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]"
                >
                  {nameEn}
                </p>
              )}
            </div>
          </div>

          {isEditable && !editingForm && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={openEditor}
                aria-label="تعديل المعادلة"
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>تعديل</span>
              </button>
              <button
                type="button"
                onClick={deleteNode}
                aria-label="حذف المعادلة"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Interactive Edit Form */}
        {editingForm && isEditable ? (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                dir="auto"
                value={draftNameAr}
                onChange={(e) => setDraftNameAr(e.target.value)}
                placeholder="اسم المعادلة بالعربي"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
              <input
                type="text"
                dir="ltr"
                value={draftNameEn}
                onChange={(e) => setDraftNameEn(e.target.value)}
                placeholder="English Title (e.g. Break-Even Point)"
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-start dark:border-[#2E3545] dark:bg-[#12151C]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                كود LaTeX (معاينة حية بالأسفل):
              </label>
              <textarea
                dir="ltr"
                rows={2}
                value={draftLatex}
                onChange={(e) => setDraftLatex(e.target.value)}
                placeholder="\text{BEP} = \frac{\text{Fixed Costs}}{P - V}"
                className="w-full rounded-xl border border-[#D1D5DB] bg-white p-2.5 font-mono text-base dark:border-[#2E3545] dark:bg-[#12151C]"
              />
              {draftLatex.trim() && (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-2 dark:border-[#262B38] dark:bg-[#12151C]">
                  <KatexDisplay latex={draftLatex} />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  رموز المعادلة ومكوناتها
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftVars((prev) => [...prev, { symbol: '', meaning: '' }])
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>رمز</span>
                </button>
              </div>
              {draftVars.map((v, idx) => (
                <div key={idx} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    dir="auto"
                    value={v.symbol}
                    onChange={(e) => {
                      const next = [...draftVars];
                      next[idx] = { ...v, symbol: e.target.value };
                      setDraftVars(next);
                    }}
                    placeholder="الرمز (مثل: FC)"
                    className="min-h-11 sm:w-1/3 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                  />
                  <div className="flex flex-1 gap-2">
                    <input
                      type="text"
                      dir="auto"
                      value={v.meaning}
                      onChange={(e) => {
                        const next = [...draftVars];
                        next[idx] = { ...v, meaning: e.target.value };
                        setDraftVars(next);
                      }}
                      placeholder="المعنى ومن أين نحصل عليه"
                      className="min-h-11 flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftVars((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="حذف الرمز"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-rose-600 dark:border-[#262B38] dark:bg-[#12151C]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <textarea
              dir="auto"
              rows={2}
              value={draftPractical}
              onChange={(e) => setDraftPractical(e.target.value)}
              placeholder="يعني إيه عملياً؟ اشرح المعادلة بلغة سهلة وبسيطة..."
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
                <span>حفظ المعادلة</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Rendered KaTeX Formula Box */}
            {latex && (
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2.5 dark:border-[#262B38] dark:bg-[#0B0D11]">
                <KatexDisplay latex={latex} />
              </div>
            )}

            {/* Variable Breakdown Grid */}
            {variables.length > 0 && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {variables.map((v, idx) => (
                  <div
                    key={`${idx}-${v.symbol}`}
                    className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs sm:text-sm dark:border-[#262B38] dark:bg-[#1A1E28]"
                  >
                    <span
                      dir="ltr"
                      className="shrink-0 rounded-md bg-white px-2 py-0.5 font-mono font-bold text-[#0F766E] shadow-2xs dark:bg-[#12151C] dark:text-[#14B8A6]"
                    >
                      {v.symbol}
                    </span>
                    <span
                      dir="auto"
                      className="text-[#374151] dark:text-[#D1D5DB]"
                    >
                      {v.meaning}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Practical Meaning Bottom Strip */}
            {practicalMeaning && (
              <div className="flex items-start gap-2 rounded-xl border border-teal-200/80 bg-[#F0FDFA] px-3.5 py-2.5 text-xs sm:text-sm text-teal-950 dark:border-teal-800/50 dark:bg-teal-950/35 dark:text-teal-100">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                <div dir="auto">
                  <strong className="font-bold">يعني إيه عملياً؟ </strong>
                  <span>{practicalMeaning}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </NodeViewWrapper>
  );
}
