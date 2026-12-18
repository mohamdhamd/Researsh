'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  HelpCircle,
  Plus,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { BottomSheet } from '@/components/BottomSheet';
import type { LessonQuizItem } from '@/types';

function makeQuizId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function LessonQuizSection({
  quiz,
  onSaveQuiz,
}: {
  quiz: LessonQuizItem[];
  onSaveQuiz: (next: LessonQuizItem[], toastMsg: string) => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState('');
  const [saving, setSaving] = useState(false);

  const scoreStats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    for (const q of quiz) {
      if (
        typeof q.lastAnswerIndex === 'number' &&
        q.lastAnswerIndex >= 0 &&
        q.lastAnswerIndex < q.options.length
      ) {
        answered += 1;
        if (q.lastAnswerIndex === q.correctIndex) {
          correct += 1;
        }
      }
    }
    return { answered, correct, total: quiz.length };
  }, [quiz]);

  function openAddModal() {
    setEditingId(null);
    setQuestion('');
    setOptions(['', '', '', '']);
    setCorrectIndex(0);
    setExplanation('');
    setModalOpen(true);
  }

  function openEditModal(item: LessonQuizItem) {
    setEditingId(item.id);
    setQuestion(item.question);
    const padded = [...item.options];
    while (padded.length < 4) padded.push('');
    setOptions(padded.slice(0, 6));
    setCorrectIndex(
      Math.max(0, Math.min(item.correctIndex, padded.length - 1))
    );
    setExplanation(item.explanation ?? '');
    setModalOpen(true);
  }

  async function handleSelectAnswer(qId: string, optionIdx: number) {
    const next = quiz.map((q) =>
      q.id === qId ? { ...q, lastAnswerIndex: optionIdx } : q
    );
    await onSaveQuiz(next, '');
  }

  async function handleResetQuiz() {
    const next = quiz.map((q) => ({ ...q, lastAnswerIndex: null }));
    await onSaveQuiz(next, 'تمت إعادة تصفير الاختبار للمحاولة مجددًا.');
  }

  async function handleDeleteQuestion(qId: string) {
    const next = quiz.filter((q) => q.id !== qId);
    await onSaveQuiz(next, 'تم حذف السؤال.');
  }

  async function handleSubmitQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const cleanQ = question.trim();
    const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
    if (cleanQ.length < 3 || cleanedOptions.length < 2) return;

    const safeCorrect = Math.max(
      0,
      Math.min(correctIndex, cleanedOptions.length - 1)
    );

    setSaving(true);
    try {
      if (editingId) {
        const next = quiz.map((q) =>
          q.id === editingId
            ? {
                ...q,
                question: cleanQ,
                options: cleanedOptions,
                correctIndex: safeCorrect,
                explanation: explanation.trim(),
                lastAnswerIndex: null,
              }
            : q
        );
        await onSaveQuiz(next, 'تم تحديث السؤال ✓');
      } else {
        const nextItem: LessonQuizItem = {
          id: makeQuizId(),
          question: cleanQ,
          options: cleanedOptions,
          correctIndex: safeCorrect,
          explanation: explanation.trim(),
          lastAnswerIndex: null,
        };
        await onSaveQuiz([...quiz, nextItem], 'تمت إضافة السؤال بنجاح ✓');
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
            <HelpCircle className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
              اختبار فهم الدرس ({quiz.length} أسئلة)
            </h2>
            {quiz.length > 0 && (
              <p className="text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                نتيجتك الحالية: {scoreStats.correct} من {scoreStats.total} صحيح
                {scoreStats.answered < scoreStats.total
                  ? ` (أجبت ${scoreStats.answered})`
                  : ' ✓'}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {quiz.length > 0 && scoreStats.answered > 0 && (
            <button
              type="button"
              onClick={handleResetQuiz}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>إعادة الاختبار</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة سؤال</span>
          </button>
        </div>
      </div>

      {quiz.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] p-6 text-center dark:border-[#2E3545]">
          <p className="text-sm font-semibold text-[#374151] dark:text-[#D1D5DB]">
            لا توجد أسئلة اختبار لهذا الدرس بعد
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            أضف أسئلة اختيار من متعدد للتأكد من تثبيت المفاهيم قبل التصوير أو الانتقال للدرس التالي.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {quiz.map((q, qIdx) => {
            const hasAnswered =
              typeof q.lastAnswerIndex === 'number' &&
              q.lastAnswerIndex >= 0 &&
              q.lastAnswerIndex < q.options.length;
            const isCorrect =
              hasAnswered && q.lastAnswerIndex === q.correctIndex;

            return (
              <div
                key={q.id}
                className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 sm:p-4 dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <h3
                    dir="auto"
                    className="text-sm font-bold leading-relaxed text-[#111827] sm:text-base dark:text-[#F3F4F6]"
                  >
                    <span className="me-1.5 text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                      س{qIdx + 1}:
                    </span>
                    {q.question}
                  </h3>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(q)}
                      aria-label="تعديل السؤال"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#6B7280] hover:bg-black/5 dark:text-[#9CA3AF] dark:hover:bg-white/10"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteQuestion(q.id)}
                      aria-label="حذف السؤال"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = hasAnswered && q.lastAnswerIndex === optIdx;
                    const isRightOption = optIdx === q.correctIndex;

                    let optClass =
                      'border-[#E5E7EB] bg-white text-[#111827] hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]';
                    if (hasAnswered) {
                      if (isRightOption) {
                        optClass =
                          'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-100';
                      } else if (isSelected) {
                        optClass =
                          'border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-600 dark:bg-rose-950/50 dark:text-rose-100';
                      }
                    }

                    return (
                      <button
                        key={`${q.id}-${optIdx}`}
                        type="button"
                        onClick={() => handleSelectAnswer(q.id, optIdx)}
                        className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-start text-sm font-medium transition-colors ${optClass}`}
                      >
                        <span dir="auto" className="leading-snug">
                          {opt}
                        </span>
                        {hasAnswered && isRightOption && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                        {hasAnswered && isSelected && !isRightOption && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {hasAnswered && (
                  <div
                    className={`mt-3 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                      isCorrect
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100'
                        : 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-100'
                    }`}
                  >
                    <strong className="font-bold">
                      {isCorrect ? 'إجابة صحيحة ✓ ' : 'راجع هذه النقطة: '}
                    </strong>
                    <span dir="auto">
                      {q.explanation ||
                        `الإجابة الصحيحة هي: ${q.options[q.correctIndex] ?? ''}`}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Question Modal */}
      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'تعديل سؤال الاختبار' : 'إضافة سؤال اختبار فهم'}
      >
        <form onSubmit={handleSubmitQuestion} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="quiz-q-input" className="block text-sm font-semibold">
              السؤال *
            </label>
            <textarea
              id="quiz-q-input"
              rows={2}
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="مثال: لو زادت التكاليف الثابتة مع ثبات هامش المساهمة، ماذا يحدث لنقطة التعادل؟"
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">
                الاختيارات (اختر الدائرة للإجابة الصحيحة)
              </span>
              {options.length < 6 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => [...prev, ''])}
                  className="min-h-11 rounded-xl px-2.5 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]"
                >
                  + خيار إضافي
                </button>
              )}
            </div>

            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="quiz-correct-index"
                  checked={correctIndex === idx}
                  onChange={() => setCorrectIndex(idx)}
                  aria-label={`تحديد الخيار ${idx + 1} كإجابة صحيحة`}
                  className="h-5 w-5 shrink-0 accent-[#0F766E]"
                />
                <input
                  type="text"
                  value={opt}
                  required={idx < 2}
                  onChange={(e) => {
                    const next = [...options];
                    next[idx] = e.target.value;
                    setOptions(next);
                  }}
                  placeholder={`الخيار ${idx + 1}${idx < 2 ? ' *' : ''}`}
                  className="min-h-11 flex-1 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                />
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="quiz-exp-input" className="block text-sm font-semibold">
              تفسير الإجابة
            </label>
            <textarea
              id="quiz-exp-input"
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="لماذا هذه الإجابة هي الصحيحة؟"
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ السؤال'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </section>
  );
}
