'use client';

import React, { useMemo, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import {
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  Edit3,
  Eye,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { KatexDisplay } from '@/components/courses/KatexDisplay';
import type { WorkedExampleStep } from '@/types';

export function WorkedExampleNodeView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const isEditable = editor.isEditable;

  const title = String(node.attrs.title ?? 'مثال رقمي محلول بالخطوات');
  const given: string[] = useMemo(
    () => (Array.isArray(node.attrs.given) ? node.attrs.given : []),
    [node.attrs.given]
  );
  const required = String(node.attrs.required ?? '');
  const steps: WorkedExampleStep[] = useMemo(
    () => (Array.isArray(node.attrs.steps) ? node.attrs.steps : []),
    [node.attrs.steps]
  );
  const finalAnswer = String(node.attrs.finalAnswer ?? '');
  const accountingInsight = String(node.attrs.accountingInsight ?? '');

  // Progressive disclosure in Read Mode defaults to 0 revealed steps for active thinking!
  const [revealedCount, setRevealedCount] = useState(0);

  // Edit state
  const [editingForm, setEditingForm] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftGivenRaw, setDraftGivenRaw] = useState(given.join('\n'));
  const [draftRequired, setDraftRequired] = useState(required);
  const [draftSteps, setDraftSteps] = useState<WorkedExampleStep[]>(steps);
  const [draftFinal, setDraftFinal] = useState(finalAnswer);
  const [draftInsight, setDraftInsight] = useState(accountingInsight);

  const visibleStepCount = isEditable ? steps.length : revealedCount;
  const allRevealed = steps.length === 0 || visibleStepCount >= steps.length;

  function openEditor() {
    setDraftTitle(title);
    setDraftGivenRaw(given.join('\n'));
    setDraftRequired(required);
    setDraftSteps(
      steps.length > 0
        ? steps
        : [{ title: 'الخطوة الأولى', calculation: '', latex: '', explanation: '' }]
    );
    setDraftFinal(finalAnswer);
    setDraftInsight(accountingInsight);
    setEditingForm(true);
  }

  function saveForm() {
    const cleanGiven = draftGivenRaw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const cleanSteps = draftSteps
      .map((s) => ({
        title: s.title.trim() || 'خطوة',
        calculation: (s.calculation ?? '').trim(),
        latex: (s.latex ?? '').trim(),
        explanation: s.explanation.trim(),
      }))
      .filter((s) => s.title || s.calculation || s.explanation);

    updateAttributes({
      title: draftTitle.trim() || 'مثال رقمي محلول بالخطوات',
      given: cleanGiven,
      required: draftRequired.trim(),
      steps: cleanSteps,
      finalAnswer: draftFinal.trim(),
      accountingInsight: draftInsight.trim(),
    });
    setEditingForm(false);
  }

  return (
    <NodeViewWrapper className="my-5 select-text" contentEditable={false}>
      <section className="rounded-2xl border border-indigo-200/80 bg-white p-4 shadow-xs dark:border-indigo-800/50 dark:bg-[#12151C]">
        {/* Header */}
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              <Calculator className="h-4.5 w-4.5" />
            </span>
            <h4
              dir="auto"
              className="text-sm font-bold text-[#111827] sm:text-base dark:text-[#F3F4F6]"
            >
              {title}
            </h4>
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
                aria-label="حذف المثال"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Interactive Edit Form */}
        {editingForm && isEditable ? (
          <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <input
              type="text"
              dir="auto"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="عنوان المثال"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <textarea
              dir="auto"
              rows={3}
              value={draftGivenRaw}
              onChange={(e) => setDraftGivenRaw(e.target.value)}
              placeholder="المعطيات (كل معطى في سطر)..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <input
              type="text"
              dir="auto"
              value={draftRequired}
              onChange={(e) => setDraftRequired(e.target.value)}
              placeholder="المطلوب إيجاده..."
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  خطوات الحل ({draftSteps.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraftSteps((prev) => [
                      ...prev,
                      { title: '', calculation: '', latex: '', explanation: '' },
                    ])
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>خطوة</span>
                </button>
              </div>

              {draftSteps.map((st, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3 dark:border-[#262B38] dark:bg-[#12151C]"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      dir="auto"
                      value={st.title}
                      onChange={(e) => {
                        const next = [...draftSteps];
                        next[idx] = { ...st, title: e.target.value };
                        setDraftSteps(next);
                      }}
                      placeholder={`عنوان الخطوة ${idx + 1}`}
                      className="min-h-11 flex-1 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftSteps((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="حذف الخطوة"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    value={st.calculation ?? ''}
                    onChange={(e) => {
                      const next = [...draftSteps];
                      next[idx] = { ...st, calculation: e.target.value };
                      setDraftSteps(next);
                    }}
                    placeholder="الحساب الرقمي (مثال: 100,000 / (50 - 30) = 5,000)"
                    className="min-h-11 w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 font-mono text-base text-start dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={st.latex ?? ''}
                    onChange={(e) => {
                      const next = [...draftSteps];
                      next[idx] = { ...st, latex: e.target.value };
                      setDraftSteps(next);
                    }}
                    placeholder="LaTeX اختياري"
                    className="min-h-11 w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 font-mono text-base text-start dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                  <textarea
                    dir="auto"
                    rows={2}
                    value={st.explanation}
                    onChange={(e) => {
                      const next = [...draftSteps];
                      next[idx] = { ...st, explanation: e.target.value };
                      setDraftSteps(next);
                    }}
                    placeholder="شرح الخطوة..."
                    className="w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] p-2.5 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                  />
                </div>
              ))}
            </div>

            <input
              type="text"
              dir="auto"
              value={draftFinal}
              onChange={(e) => setDraftFinal(e.target.value)}
              placeholder="النتيجة النهائية"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
            />

            <input
              type="text"
              dir="auto"
              value={draftInsight}
              onChange={(e) => setDraftInsight(e.target.value)}
              placeholder="الاستنتاج المحاسبي (اختياري)"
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
                <span>حفظ المثال</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Given & Required */}
            {(given.length > 0 || required) && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 sm:grid-cols-2 dark:border-[#262B38] dark:bg-[#1A1E28]">
                {given.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]">
                      المعطيات:
                    </p>
                    <ul
                      dir="auto"
                      className="list-disc space-y-1 ps-4 text-xs sm:text-sm text-[#111827] dark:text-[#F3F4F6]"
                    >
                      {given.map((g, idx) => (
                        <li key={idx}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {required && (
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                      المطلوب:
                    </p>
                    <p
                      dir="auto"
                      className="text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]"
                    >
                      {required}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Progressive Disclosure Buttons in Read Mode */}
            {!isEditable && steps.length > 0 && !allRevealed && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedCount((c) => Math.min(steps.length, c + 1))
                  }
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs sm:text-sm font-bold text-white hover:bg-indigo-700 dark:bg-indigo-500"
                >
                  <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
                  <span className="tabular-nums">
                    إظهار الخطوة التالية ({visibleStepCount + 1} / {steps.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setRevealedCount(steps.length)}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
                >
                  <Eye className="h-4 w-4" />
                  <span>إظهار الحل بالكامل</span>
                </button>
              </div>
            )}

            {/* Revealed Steps */}
            {visibleStepCount > 0 && (
              <div className="space-y-2.5">
                {steps.slice(0, visibleStepCount).map((st, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]/75 p-3 dark:border-[#262B38] dark:bg-[#1A1E28]/70"
                  >
                    <p
                      dir="auto"
                      className="text-xs sm:text-sm font-bold text-indigo-800 dark:text-indigo-300"
                    >
                      {idx + 1}. {st.title}
                    </p>
                    {st.latex && (
                      <div className="my-1.5 rounded-lg bg-white px-2 py-1 dark:bg-[#12151C]">
                        <KatexDisplay latex={st.latex} />
                      </div>
                    )}
                    {st.calculation && (
                      <div
                        dir="ltr"
                        className="my-1.5 overflow-x-auto rounded-lg bg-white px-3 py-1.5 font-mono text-xs sm:text-sm font-bold tabular-nums text-[#0F766E] dark:bg-[#12151C] dark:text-[#14B8A6]"
                      >
                        {st.calculation}
                      </div>
                    )}
                    {st.explanation && (
                      <p
                        dir="auto"
                        className="text-xs sm:text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]"
                      >
                        {st.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Final Answer + Accounting Insight when all steps revealed */}
            {allRevealed && (finalAnswer || accountingInsight) && (
              <div className="space-y-2 rounded-xl border border-emerald-300/70 bg-emerald-50/85 p-3.5 text-xs sm:text-sm text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-100">
                {finalAnswer && (
                  <div className="flex items-start gap-2 font-bold">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span dir="auto">النتيجة النهائية: {finalAnswer}</span>
                  </div>
                )}
                {accountingInsight && (
                  <p dir="auto" className="leading-relaxed opacity-95">
                    <strong>الدلالة المحاسبية: </strong>
                    {accountingInsight}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </NodeViewWrapper>
  );
}
