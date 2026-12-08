'use client';

import React, { useState } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { RecallCardItem, RecallConfidence } from '@/types';

export interface ActiveRecallSectionProps {
  cards: RecallCardItem[];
  lastReviewedAt: string | null;
  onUpdateCards: (
    nextCards: RecallCardItem[],
    nextLastReviewedAt?: string | null
  ) => Promise<void> | void;
}

const CONFIDENCE_OPTIONS: Array<{
  key: RecallConfidence;
  label: string;
  activeClass: string;
  idleClass: string;
}> = [
  {
    key: 'hard',
    label: 'صعب',
    activeClass:
      'border-rose-500 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-500',
    idleClass:
      'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200',
  },
  {
    key: 'good',
    label: 'كويس',
    activeClass:
      'border-amber-500 bg-amber-500 text-white dark:border-amber-400 dark:bg-amber-500 dark:text-[#0B0D11]',
    idleClass:
      'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200',
  },
  {
    key: 'easy',
    label: 'ممتاز',
    activeClass:
      'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-[#0B0D11]',
    idleClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200',
  },
];

function createCardUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `rc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatReviewedLabel(iso: string | null): string {
  if (!iso) return 'لم يُراجع بعد';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'تمت المراجعة';
  const diffDays = Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return 'تمت المراجعة اليوم ✓';
  if (diffDays === 1) return 'آخر مراجعة: أمس';
  return `آخر مراجعة: منذ ${diffDays} أيام`;
}

export function ActiveRecallSection({
  cards,
  lastReviewedAt,
  onUpdateCards,
}: ActiveRecallSectionProps) {
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newAnswer, setNewAnswer] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editAnswer, setEditAnswer] = useState('');

  // Quick Quiz sequential mode
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizRevealed, setQuizRevealed] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = newQuestion.trim();
    const a = newAnswer.trim();
    if (!q || !a) return;

    const nextCards: RecallCardItem[] = [
      ...cards,
      {
        id: createCardUuid(),
        question: q,
        answer: a,
        lastReviewedAt: null,
      },
    ];
    setNewQuestion('');
    setNewAnswer('');
    setAddFormOpen(false);
    await onUpdateCards(nextCards);
  };

  const handleSaveEdit = async (cardId: string) => {
    const q = editQuestion.trim();
    const a = editAnswer.trim();
    if (!q || !a) return;

    const nextCards = cards.map((card) =>
      card.id === cardId ? { ...card, question: q, answer: a } : card
    );
    setEditingId(null);
    await onUpdateCards(nextCards);
  };

  const handleDeleteCard = async (cardId: string) => {
    const nextCards = cards.filter((c) => c.id !== cardId);
    await onUpdateCards(nextCards);
  };

  const handleRateCard = async (
    cardId: string,
    confidence: RecallConfidence,
    advanceQuiz = false
  ) => {
    const now = new Date().toISOString();
    const nextCards = cards.map((card) =>
      card.id === cardId
        ? { ...card, confidence, lastReviewedAt: now }
        : card
    );

    if (advanceQuiz) {
      if (quizIndex + 1 >= cards.length) {
        setQuizFinished(true);
        await onUpdateCards(nextCards, now);
      } else {
        setQuizIndex((prev) => prev + 1);
        setQuizRevealed(false);
        await onUpdateCards(nextCards);
      }
      return;
    }

    await onUpdateCards(nextCards);
  };

  const handleMarkReviewedToday = async () => {
    const now = new Date().toISOString();
    await onUpdateCards(cards, now);
  };

  const startQuiz = () => {
    if (cards.length === 0) return;
    setQuizIndex(0);
    setQuizRevealed(false);
    setQuizFinished(false);
    setQuizOpen(true);
  };

  const currentQuizCard = cards[quizIndex] ?? null;

  return (
    <section
      id="active-recall"
      aria-labelledby="active-recall-heading"
      className="scroll-mt-24 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]"
    >
      {/* Header & Controls */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <Brain className="h-4.5 w-4.5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="active-recall-heading"
                className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]"
              >
                المراجعة النشطة ({cards.length} بطاقات)
              </h2>
              <span className="rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-xs font-medium text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
                {formatReviewedLabel(lastReviewedAt)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              اضغط على البطاقة لاختبار فهمك قبل إظهار الإجابة وقيّم تذكّرك.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cards.length > 0 && (
            <button
              type="button"
              onClick={() => (quizOpen ? setQuizOpen(false) : startQuiz())}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-[#0B0D11] dark:hover:bg-amber-400"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              <span>{quizOpen ? 'إغلاق الاختبار' : 'وضع الاختبار السريع'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleMarkReviewedToday}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs sm:text-sm font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>تسجيل مراجعة اليوم ✓</span>
          </button>

          <button
            type="button"
            onClick={() => setAddFormOpen((prev) => !prev)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>إضافة بطاقة</span>
          </button>
        </div>
      </div>

      {/* Quick Add Card Form */}
      {addFormOpen && (
        <form
          onSubmit={handleAddCard}
          className="mb-4 space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]"
        >
          <p className="text-xs font-bold text-[#111827] dark:text-[#F3F4F6]">
            بطاقة استرجاع جديدة
          </p>
          <input
            type="text"
            dir="auto"
            required
            value={newQuestion}
            onChange={(e) => setNewQuestion(e.target.value)}
            placeholder="السؤال (ركّز على الفهم أو التطبيق العملي)..."
            className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
          />
          <textarea
            dir="auto"
            rows={2}
            required
            value={newAnswer}
            onChange={(e) => setNewAnswer(e.target.value)}
            placeholder="الإجابة المختصرة والمباشرة..."
            className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddFormOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-3.5 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              حفظ البطاقة
            </button>
          </div>
        </form>
      )}

      {/* Sequential Quick Quiz Mode */}
      {quizOpen && cards.length > 0 && (
        <div className="mb-5 rounded-2xl border-2 border-amber-400/70 bg-amber-50/70 p-4 dark:border-amber-500/40 dark:bg-amber-950/20">
          {quizFinished ? (
            <div className="space-y-3 py-3 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-400" />
              <p className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
                أحسنت! أتممت مراجعة جميع البطاقات ({cards.length}) وسُجلت مراجعة اليوم.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={startQuiz}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold dark:border-[#2E3545] dark:bg-[#12151C]"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>إعادة الاختبار</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuizOpen(false)}
                  className="min-h-11 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
            currentQuizCard && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-200">
                  <span>
                    بطاقة {quizIndex + 1} من {cards.length}
                  </span>
                  <div className="h-2 w-28 overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/50">
                    <div
                      className="h-full rounded-full bg-amber-600 transition-all dark:bg-amber-400"
                      style={{
                        width: `${Math.round(((quizIndex + 1) / cards.length) * 100)}%`,
                      }}
                    />
                  </div>
                </div>

                <p
                  dir="auto"
                  className="rounded-xl bg-white p-3.5 text-base font-bold leading-relaxed text-[#111827] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                >
                  {currentQuizCard.question}
                </p>

                {!quizRevealed ? (
                  <button
                    type="button"
                    onClick={() => setQuizRevealed(true)}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                  >
                    <Eye className="h-4 w-4 shrink-0" />
                    <span>إظهار الإجابة</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div
                      dir="auto"
                      className="rounded-xl border border-emerald-200 bg-white p-3.5 text-sm leading-7 text-[#1F2937] sm:text-base dark:border-emerald-800/50 dark:bg-[#12151C] dark:text-[#E5E7EB]"
                    >
                      {currentQuizCard.answer}
                    </div>
                    <p className="text-xs font-semibold text-[#4B5563] dark:text-[#9CA3AF]">
                      كيف كان تذكّرك؟ (ينقلك تلقائيًا للبطاقة التالية)
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {CONFIDENCE_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            handleRateCard(currentQuizCard.id, opt.key, true)
                          }
                          className={`min-h-11 rounded-xl border px-3 text-sm font-bold transition-colors ${opt.idleClass}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {/* Cards Grid */}
      {cards.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-5 text-center text-sm text-[#6B7280] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#9CA3AF]">
          لا توجد بطاقات استرجاع بعد. يمكنك إضافة بطاقة يدويًا الآن أو توليدها تلقائيًا عند استيراد تقرير من استوديو الـ AI.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {cards.map((card, index) => {
            const isRevealed = revealedIds.has(card.id);
            const isEditing = editingId === card.id;

            if (isEditing) {
              return (
                <div
                  key={card.id}
                  className="space-y-2.5 rounded-2xl border border-[#0F766E] bg-[#F9FAFB] p-3.5 dark:border-[#14B8A6] dark:bg-[#1A1E28]"
                >
                  <input
                    type="text"
                    dir="auto"
                    value={editQuestion}
                    onChange={(e) => setEditQuestion(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                  />
                  <textarea
                    dir="auto"
                    rows={3}
                    value={editAnswer}
                    onChange={(e) => setEditAnswer(e.target.value)}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white p-3 text-base dark:border-[#2E3545] dark:bg-[#12151C]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] px-3 text-xs font-medium dark:border-[#262B38]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>إلغاء</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(card.id)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 text-xs font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>حفظ</span>
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <article
                key={card.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB]/70 p-4 transition-colors dark:border-[#262B38] dark:bg-[#1A1E28]/65"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[#6B7280] shadow-xs dark:bg-[#12151C] dark:text-[#9CA3AF]">
                      بطاقة #{index + 1}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(card.id);
                          setEditQuestion(card.question);
                          setEditAnswer(card.answer);
                        }}
                        aria-label="تعديل البطاقة"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#6B7280] hover:bg-white hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:bg-[#12151C] dark:hover:text-[#F3F4F6]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCard(card.id)}
                        aria-label="حذف البطاقة"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#6B7280] hover:bg-rose-50 hover:text-rose-600 dark:text-[#9CA3AF] dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <p
                    dir="auto"
                    className="text-sm font-bold leading-relaxed text-[#111827] sm:text-base dark:text-[#F3F4F6]"
                  >
                    {card.question}
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  {isRevealed ? (
                    <>
                      <div
                        dir="auto"
                        className="rounded-xl border border-[#0F766E]/20 bg-white p-3 text-sm leading-7 text-[#1F2937] dark:border-[#14B8A6]/25 dark:bg-[#12151C] dark:text-[#E5E7EB]"
                      >
                        {card.answer}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-1 gap-1.5">
                          {CONFIDENCE_OPTIONS.map((opt) => {
                            const selected = card.confidence === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => handleRateCard(card.id, opt.key)}
                                className={`min-h-11 flex-1 rounded-xl border px-2 text-xs font-bold transition-colors ${
                                  selected ? opt.activeClass : opt.idleClass
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleReveal(card.id)}
                          aria-label="إخفاء الإجابة"
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#9CA3AF]"
                        >
                          <EyeOff className="h-3.5 w-3.5" />
                          <span>إخفاء</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleReveal(card.id)}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-semibold text-[#0F766E] hover:bg-[#F0FDFA] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#14B8A6] dark:hover:bg-[#222836]"
                    >
                      <Eye className="h-4 w-4 shrink-0" />
                      <span>إظهار الإجابة</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
