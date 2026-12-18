'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calculator,
  CheckCircle2,
  Film,
  Lightbulb,
  Pause,
  Play,
  Presentation,
  RotateCcw,
  Sigma,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import { KatexDisplay } from '@/components/courses/KatexDisplay';
import {
  checkJournalBalance,
  formatAccountingNumber,
  formatStatementCellText,
} from '@/lib/courses/course-constants';
import { CALLOUT_TONE_META, type CalloutTone } from '@/lib/report-constants';
import type { TipTapNode } from '@/lib/tiptap-utils';
import type {
  CourseItem,
  CourseUnitItem,
  FinancialTableRow,
  FormulaVariableItem,
  JournalEntryLine,
  LessonItem,
  LessonStudyStatus,
  WorkedExampleStep,
} from '@/types';

const FONT_SIZES = [
  { label: 'عادي', sizeClass: 'text-base sm:text-lg leading-relaxed' },
  { label: 'كبير', sizeClass: 'text-lg sm:text-xl leading-loose' },
  { label: 'تلقين', sizeClass: 'text-xl sm:text-2xl leading-loose' },
] as const;

function formatTimerClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function renderPresenterInline(
  nodes: TipTapNode[] | undefined,
  prefix: string
): React.ReactNode {
  if (!Array.isArray(nodes)) return null;
  return nodes.map((child, idx) => {
    const key = `${prefix}-${idx}`;
    if (child.type === 'hardBreak') return <br key={key} />;
    if (child.type !== 'text') return null;

    let el: React.ReactNode = child.text ?? '';
    for (const mark of child.marks ?? []) {
      if (mark.type === 'bold') el = <strong key={`${key}-b`}>{el}</strong>;
      else if (mark.type === 'italic') el = <em key={`${key}-i`}>{el}</em>;
      else if (mark.type === 'underline') el = <u key={`${key}-u`}>{el}</u>;
      else if (mark.type === 'code') {
        el = (
          <code
            key={`${key}-c`}
            className="rounded bg-[#E5E7EB] px-1.5 py-0.5 font-mono text-[0.9em] dark:bg-[#262B38]"
          >
            {el}
          </code>
        );
      } else if (mark.type === 'highlight') {
        const bg =
          typeof mark.attrs?.color === 'string' ? mark.attrs.color : '#FEF08A';
        el = (
          <mark
            key={`${key}-hl`}
            style={{ backgroundColor: bg }}
            className="rounded px-1 text-[#111827]"
          >
            {el}
          </mark>
        );
      }
    }
    return <React.Fragment key={key}>{el}</React.Fragment>;
  });
}

function PresenterBlockNode({
  node,
  nodeKey,
  proseClass,
}: {
  node: TipTapNode;
  nodeKey: string;
  proseClass: string;
}) {
  if (node.type === 'heading') {
    const lvl = Number(node.attrs?.level ?? 1);
    const content = renderPresenterInline(node.content, nodeKey);
    if (lvl === 1) {
      return (
        <h2
          dir="auto"
          className="mt-6 border-b border-[#E5E7EB] pb-2 text-2xl font-extrabold text-[#0F766E] dark:border-[#262B38] dark:text-[#14B8A6]"
        >
          {content}
        </h2>
      );
    }
    return (
      <h3
        dir="auto"
        className="mt-5 text-xl font-bold text-[#111827] dark:text-[#F3F4F6]"
      >
        {content}
      </h3>
    );
  }

  if (node.type === 'paragraph') {
    if (!node.content || node.content.length === 0) return null;
    return (
      <p dir="auto" className={`${proseClass} text-[#111827] dark:text-[#F3F4F6]`}>
        {renderPresenterInline(node.content, nodeKey)}
      </p>
    );
  }

  if (node.type === 'bulletList') {
    return (
      <ul className={`list-disc space-y-2 ps-6 ${proseClass}`}>
        {(node.content ?? []).map((li, idx) => (
          <li key={`${nodeKey}-li-${idx}`} dir="auto">
            {(li.content ?? []).map((c, cIdx) => (
              <PresenterBlockNode
                key={`${nodeKey}-li-${idx}-${cIdx}`}
                node={c}
                nodeKey={`${nodeKey}-li-${idx}-${cIdx}`}
                proseClass={proseClass}
              />
            ))}
          </li>
        ))}
      </ul>
    );
  }

  if (node.type === 'orderedList') {
    return (
      <ol className={`list-decimal space-y-2 ps-6 ${proseClass}`}>
        {(node.content ?? []).map((li, idx) => (
          <li key={`${nodeKey}-ol-${idx}`} dir="auto">
            {(li.content ?? []).map((c, cIdx) => (
              <PresenterBlockNode
                key={`${nodeKey}-ol-${idx}-${cIdx}`}
                node={c}
                nodeKey={`${nodeKey}-ol-${idx}-${cIdx}`}
                proseClass={proseClass}
              />
            ))}
          </li>
        ))}
      </ol>
    );
  }

  if (node.type === 'blockquote') {
    return (
      <blockquote
        dir="auto"
        className={`rounded-xl border-s-4 border-[#0F766E] bg-[#0F766E]/5 px-4 py-3 italic ${proseClass} dark:border-[#14B8A6] dark:bg-[#14B8A6]/10`}
      >
        {(node.content ?? []).map((c, idx) => (
          <PresenterBlockNode
            key={`${nodeKey}-bq-${idx}`}
            node={c}
            nodeKey={`${nodeKey}-bq-${idx}`}
            proseClass={proseClass}
          />
        ))}
      </blockquote>
    );
  }

  if (node.type === 'callout') {
    const tone = (String(node.attrs?.tone || 'info') as CalloutTone) || 'info';
    const label = CALLOUT_TONE_META[tone]?.label ?? 'ملاحظة';
    return (
      <div
        dir="auto"
        className={`rounded-2xl border border-s-4 px-4 py-3.5 ${
          tone === 'youtube_tip'
            ? 'border-pink-300 border-s-pink-600 bg-pink-50 dark:border-pink-800 dark:bg-pink-950/35'
            : tone === 'warning'
            ? 'border-amber-300 border-s-amber-600 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/35'
            : 'border-teal-300 border-s-teal-700 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/35'
        }`}
      >
        <div className="mb-1 text-xs font-extrabold uppercase tracking-wide opacity-80">
          {label}
        </div>
        <div className="space-y-1.5">
          {(node.content ?? []).map((c, idx) => (
            <PresenterBlockNode
              key={`${nodeKey}-co-${idx}`}
              node={c}
              nodeKey={`${nodeKey}-co-${idx}`}
              proseClass={proseClass}
            />
          ))}
        </div>
      </div>
    );
  }

  if (node.type === 'formulaBlock') {
    const nameAr = String(node.attrs?.nameAr ?? 'معادلة');
    const nameEn = String(node.attrs?.nameEn ?? '');
    const latex = String(node.attrs?.latex ?? '');
    const vars = (Array.isArray(node.attrs?.variables)
      ? node.attrs?.variables
      : []) as FormulaVariableItem[];
    const practical = String(node.attrs?.practicalMeaning ?? '');

    return (
      <section className="rounded-2xl border-2 border-[#0F766E]/35 bg-[#F0FDFA] p-4 sm:p-5 dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/10">
        <div className="mb-2 flex items-center gap-2">
          <Sigma className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
          <strong className="text-lg font-extrabold text-[#0F766E] dark:text-[#14B8A6]">
            {nameAr} {nameEn ? `(${nameEn})` : ''}
          </strong>
        </div>
        <div className="rounded-xl bg-white p-3 shadow-2xs dark:bg-[#12151C]">
          <KatexDisplay latex={latex} />
        </div>
        {vars.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {vars.map((v, i) => (
              <div
                key={i}
                className="flex items-baseline gap-2 rounded-lg bg-white/80 px-3 py-1.5 text-sm dark:bg-[#12151C]/80"
              >
                <code dir="ltr" className="font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  {v.symbol}:
                </code>
                <span>{v.meaning}</span>
              </div>
            ))}
          </div>
        )}
        {practical && (
          <p dir="auto" className="mt-3 text-base font-semibold text-amber-900 dark:text-amber-200">
            💡 يعني إيه عملياً؟ {practical}
          </p>
        )}
      </section>
    );
  }

  if (node.type === 'journalEntryBlock') {
    const title = String(node.attrs?.title ?? 'قيد يومية');
    const desc = String(node.attrs?.description ?? '');
    const lines = (Array.isArray(node.attrs?.lines)
      ? node.attrs?.lines
      : []) as JournalEntryLine[];
    const exp = String(node.attrs?.explanation ?? '');
    const balance = checkJournalBalance(lines);

    return (
      <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <BookOpen className="h-5 w-5 text-sky-600" />
            <span>{title}</span>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              balance.balanced
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'bg-rose-100 text-rose-800'
            }`}
          >
            {balance.balanced ? 'متزن ✓' : `فرق ${balance.diff}`}
          </span>
        </div>
        {desc && <p className="mb-2 text-sm text-[#4B5563] dark:text-[#9CA3AF]">{desc}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[#6B7280] dark:border-[#262B38]">
                <th className="py-2 text-start">الحساب</th>
                <th className="py-2 text-end">مدين (Dr)</th>
                <th className="py-2 text-end">دائن (Cr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
              {lines.map((l, i) => (
                <tr key={i}>
                  <td className="py-2 font-semibold">{l.account}</td>
                  <td dir="ltr" className="py-2 text-end tabular-nums">
                    {formatAccountingNumber(l.debit)}
                  </td>
                  <td dir="ltr" className="py-2 text-end tabular-nums">
                    {formatAccountingNumber(l.credit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {exp && (
          <p dir="auto" className="mt-2.5 text-sm text-[#374151] dark:text-[#D1D5DB]">
            <strong>التوضيح للجمهور: </strong>
            {exp}
          </p>
        )}
      </section>
    );
  }

  if (node.type === 'workedExampleBlock') {
    const title = String(node.attrs?.title ?? 'مثال محلول');
    const given = (Array.isArray(node.attrs?.given) ? node.attrs.given : []) as string[];
    const required = String(node.attrs?.required ?? '');
    const steps = (Array.isArray(node.attrs?.steps) ? node.attrs.steps : []) as WorkedExampleStep[];
    const finalAnswer = String(node.attrs?.finalAnswer ?? '');

    return (
      <section className="rounded-2xl border border-amber-300 bg-amber-50/50 p-4 dark:border-amber-800/60 dark:bg-amber-950/20">
        <div className="mb-2 flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
          <Calculator className="h-5 w-5" />
          <span>{title}</span>
        </div>
        {given.length > 0 && (
          <ul className="mb-2 list-disc ps-5 text-sm">
            {given.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
        )}
        {required && (
          <p className="mb-2 text-sm font-bold">المطلوب: {required}</p>
        )}
        <div className="space-y-2">
          {steps.map((s, i) => (
            <div key={i} className="rounded-xl bg-white p-3 text-sm dark:bg-[#12151C]">
              <div className="font-bold text-[#0F766E] dark:text-[#14B8A6]">
                خطوة {i + 1}: {s.title}
              </div>
              {s.calculation && (
                <div dir="ltr" className="my-1 font-mono font-bold">
                  {s.calculation}
                </div>
              )}
              {s.latex && <KatexDisplay latex={s.latex} />}
              <p dir="auto">{s.explanation}</p>
            </div>
          ))}
        </div>
        {finalAnswer && (
          <div className="mt-3 rounded-xl bg-emerald-100 px-3 py-2 text-sm font-extrabold text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100">
            النتيجة النهائية: {finalAnswer}
          </div>
        )}
      </section>
    );
  }

  if (node.type === 'financialTableBlock') {
    const title = String(node.attrs?.title ?? 'جدول مالي');
    const headers = (Array.isArray(node.attrs?.headers) ? node.attrs.headers : []) as string[];
    const rows = (Array.isArray(node.attrs?.rows) ? node.attrs.rows : []) as FinancialTableRow[];
    return (
      <section className="rounded-2xl border border-[#CBD5E1] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-2 flex items-center gap-2 font-bold">
          <Table2 className="h-5 w-5 text-emerald-600" />
          <span>{title}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] dark:border-[#262B38]">
                {headers.map((h, i) => (
                  <th key={i} className="py-2 text-start">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
              {rows.map((r, rIdx) => (
                <tr
                  key={rIdx}
                  className={
                    r.rowType === 'total'
                      ? 'border-b-4 border-double border-[#111827] font-bold dark:border-white'
                      : r.rowType === 'subtotal'
                      ? 'font-bold bg-[#F9FAFB] dark:bg-[#1A1E28]'
                      : ''
                  }
                >
                  {r.cells.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      dir={cIdx > 0 ? 'ltr' : 'auto'}
                      className="py-2 tabular-nums"
                    >
                      {formatStatementCellText(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return null;
}

export function YoutubePresenterOverlay({
  open,
  onClose,
  course,
  unit,
  lesson,
  doc,
  onMarkStatus,
}: {
  open: boolean;
  onClose: () => void;
  course: CourseItem;
  unit: CourseUnitItem | null;
  lesson: LessonItem;
  doc: TipTapNode;
  onMarkStatus: (status: LessonStudyStatus) => Promise<void>;
}) {
  const [fontIdx, setFontIdx] = useState(1);
  const [showCuePanel, setShowCuePanel] = useState(true);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [coveredSlides, setCoveredSlides] = useState<Set<number>>(
    () => new Set()
  );

  useEffect(() => {
    if (!open) {
      setTimerRunning(false);
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  if (!open) return null;

  const prep = lesson.teachingPrep ?? {};
  const slides = prep.visualSlideIdeas ?? [];
  const mistakes = prep.commonMistakes ?? [];
  const activeFont = FONT_SIZES[fontIdx] ?? FONT_SIZES[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="وضع الشرح والتصوير"
      className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-[#F8F9FA] text-[#111827] dark:bg-[#0B0D11] dark:text-[#F3F4F6]"
    >
      {/* Studio Control Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-3 py-2.5 sm:px-5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
            <Film className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              وضع الشرح والتصوير — {course.title}
              {unit ? ` • ${unit.title}` : ''}
            </div>
            <h2 dir="auto" className="truncate text-sm font-bold sm:text-base">
              {lesson.title}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Recording Stopwatch */}
          <div className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <span className="px-1.5 font-mono text-sm font-bold tabular-nums">
              {formatTimerClock(elapsedSec)}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              aria-label={timerRunning ? 'إيقاف المؤقت' : 'تشغيل المؤقت'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {timerRunning ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedSec(0);
              }}
              aria-label="تصفير المؤقت"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6B7280] hover:bg-black/5 dark:text-[#9CA3AF]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          {/* Text Size Switcher */}
          <div className="flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1 dark:border-[#262B38] dark:bg-[#1A1E28]">
            {FONT_SIZES.map((f, idx) => (
              <button
                key={f.label}
                type="button"
                onClick={() => setFontIdx(idx)}
                className={`min-h-9 rounded-lg px-2.5 text-xs font-bold ${
                  fontIdx === idx
                    ? 'bg-white text-[#0F766E] shadow-2xs dark:bg-[#12151C] dark:text-[#14B8A6]'
                    : 'text-[#6B7280]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCuePanel((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
          >
            <Presentation className="h-4 w-4 text-purple-600" />
            <span className="hidden sm:inline">
              {showCuePanel ? 'إخفاء نوتس التصوير' : 'إظهار نوتس التصوير'}
            </span>
          </button>

          {lesson.studyStatus !== 'filmed' && (
            <button
              type="button"
              onClick={() => void onMarkStatus('filmed')}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-bold text-white hover:bg-purple-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>تم التصوير 🎬</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق وضع التصوير"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main Content Split */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
        <div
          className={`mx-auto grid gap-6 ${
            showCuePanel
              ? 'max-w-6xl lg:grid-cols-[minmax(0,1fr)_320px]'
              : 'max-w-3xl'
          }`}
        >
          {/* Teleprompter Flow Column */}
          <div className="space-y-5">
            {prep.hook && (
              <div className="rounded-2xl border-2 border-purple-300 bg-purple-50 p-4 sm:p-5 dark:border-purple-800/60 dark:bg-purple-950/30">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-purple-800 dark:text-purple-200">
                  <Sparkles className="h-4 w-4" />
                  <span>الافتتاحية (Hook أول 15 ثانية)</span>
                </div>
                <p dir="auto" className={`${activeFont.sizeClass} font-bold`}>
                  {prep.hook}
                </p>
              </div>
            )}

            {prep.realLifeAnalogy && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800/60 dark:bg-amber-950/25">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-200">
                  <Lightbulb className="h-4 w-4" />
                  <span>التشبيه العملي من الواقع</span>
                </div>
                <p dir="auto" className={activeFont.sizeClass}>
                  {prep.realLifeAnalogy}
                </p>
              </div>
            )}

            <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-7 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
              {(doc.content ?? []).map((node, idx) => (
                <PresenterBlockNode
                  key={`pres-${idx}`}
                  node={node}
                  nodeKey={`pres-${idx}`}
                  proseClass={activeFont.sizeClass}
                />
              ))}
            </div>
          </div>

          {/* Sticky Teaching Cues Sidebar */}
          {showCuePanel && (
            <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
              {prep.estimatedMinutes && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-sm font-bold dark:border-[#262B38] dark:bg-[#12151C]">
                  ⏱️ المدة المستهدفة: ~{prep.estimatedMinutes} دقيقة
                </div>
              )}

              {slides.length > 0 && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
                  <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E] dark:text-[#14B8A6]">
                    <Presentation className="h-4 w-4" />
                    <span>قائمة الشرائح والرسوم ({coveredSlides.size}/{slides.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {slides.map((slide, idx) => {
                      const done = coveredSlides.has(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            setCoveredSlides((prev) => {
                              const next = new Set(prev);
                              if (next.has(idx)) next.delete(idx);
                              else next.add(idx);
                              return next;
                            })
                          }
                          className={`flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-start text-xs font-semibold transition-colors ${
                            done
                              ? 'border-emerald-300 bg-emerald-50 line-through opacity-75 dark:border-emerald-800 dark:bg-emerald-950/30'
                              : 'border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]'
                          }`}
                        >
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              done ? 'text-emerald-600' : 'text-[#9CA3AF]'
                            }`}
                          />
                          <span dir="auto">{slide}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {mistakes.length > 0 && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/50 dark:bg-rose-950/25">
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-rose-800 dark:text-rose-200">
                    <AlertCircle className="h-4 w-4" />
                    <span>أخطاء شائعة ننبّه عليها</span>
                  </h3>
                  <ul className="list-disc space-y-1.5 ps-4 text-xs leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
                    {mistakes.map((m, idx) => (
                      <li key={idx} dir="auto">
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {prep.scriptNotes && (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
                  <h3 className="mb-1.5 text-xs font-extrabold text-[#6B7280] dark:text-[#9CA3AF]">
                    ملاحظات الإلقاء
                  </h3>
                  <p
                    dir="auto"
                    className="whitespace-pre-line text-xs leading-relaxed"
                  >
                    {prep.scriptNotes}
                  </p>
                </div>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
