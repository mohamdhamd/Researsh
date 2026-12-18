'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import katex from 'katex';
import {
  BookOpen,
  FileDown,
  Lightbulb,
  Search,
  Sigma,
} from 'lucide-react';
import { KatexDisplay } from '@/components/courses/KatexDisplay';
import { formatArabicDate } from '@/lib/report-constants';
import type {
  CourseItem,
  CourseUnitItem,
  ExtractedFormulaItem,
  LessonItem,
} from '@/types';

interface FormulaEntry {
  key: string;
  formula: ExtractedFormulaItem;
  lesson: LessonItem;
  unit: CourseUnitItem | null;
}

export function FormulaSheetTab({
  course,
  units,
  lessons,
}: {
  course: CourseItem;
  units: CourseUnitItem[];
  lessons: LessonItem[];
}) {
  const [selectedUnitId, setSelectedUnitId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [printing, setPrinting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const unitMap = useMemo(() => {
    const map = new Map<string, CourseUnitItem>();
    for (const u of units) map.set(u.clientId, u);
    return map;
  }, [units]);

  const orderedEntries = useMemo<FormulaEntry[]>(() => {
    const unitOrderMap = new Map<string, number>();
    units.forEach((u, idx) => unitOrderMap.set(u.clientId, u.orderIndex ?? idx));

    const sortedLessons = [...lessons].sort((a, b) => {
      const ua = unitOrderMap.get(a.unitClientId) ?? 9999;
      const ub = unitOrderMap.get(b.unitClientId) ?? 9999;
      if (ua !== ub) return ua - ub;
      return a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt);
    });

    const list: FormulaEntry[] = [];
    for (const lesson of sortedLessons) {
      const unit = unitMap.get(lesson.unitClientId) ?? null;
      for (const formula of lesson.extractedFormulas ?? []) {
        list.push({
          key: `${lesson.clientId}:${formula.id}`,
          formula,
          lesson,
          unit,
        });
      }
    }
    return list;
  }, [lessons, units, unitMap]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderedEntries.filter((entry) => {
      if (
        selectedUnitId !== 'all' &&
        entry.lesson.unitClientId !== selectedUnitId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.formula.nameAr.toLowerCase().includes(q) ||
        (entry.formula.nameEn ?? '').toLowerCase().includes(q) ||
        entry.formula.latex.toLowerCase().includes(q) ||
        (entry.formula.practicalMeaning ?? '').toLowerCase().includes(q) ||
        entry.lesson.title.toLowerCase().includes(q) ||
        entry.formula.variables.some(
          (v) =>
            v.symbol.toLowerCase().includes(q) ||
            v.meaning.toLowerCase().includes(q)
        )
      );
    });
  }, [orderedEntries, selectedUnitId, query]);

  async function handleExportPdf() {
    if (filteredEntries.length === 0) return;
    setPrinting(true);

    const cleanup = () => {
      setPrinting(false);
    };
    window.addEventListener('afterprint', cleanup, { once: true });
    const fallbackTimer = window.setTimeout(cleanup, 60000);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      );
      window.print();
    } catch {
      window.clearTimeout(fallbackTimer);
      setPrinting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sigma className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
            <div>
              <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
                ورقة قوانين الكورس ({filteredEntries.length} معادلة)
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                تُجمع تلقائيًا من كل الدروس وتعمل 100% أوفلاين.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={handleExportPdf}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <FileDown className="h-4 w-4 shrink-0" />
            <span>تصدير ورقة القوانين PDF</span>
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث باسم المعادلة، الرمز، أو المعنى العملي..."
            className="min-h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] pe-4 ps-10 text-base text-[#111827] outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          />
        </div>

        {units.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedUnitId('all')}
              className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold transition-colors ${
                selectedUnitId === 'all'
                  ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                  : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
              }`}
            >
              كل الوحدات ({orderedEntries.length})
            </button>
            {units.map((u) => (
              <button
                key={u.clientId}
                type="button"
                onClick={() => setSelectedUnitId(u.clientId)}
                className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  selectedUnitId === u.clientId
                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                }`}
              >
                {u.title}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Formula Cards */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-10 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <Sigma className="mx-auto mb-2.5 h-8 w-8 text-[#0F766E]/60 dark:text-[#14B8A6]/60" />
          <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
            {orderedEntries.length === 0
              ? 'لا توجد معادلات محفوظة في دروس هذا الكورس بعد'
              : 'لا توجد معادلات مطابقة للبحث'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            أضف بلوك «معادلة» داخل أي درس وسينعكس هنا تلقائيًا عند الحفظ.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredEntries.map(({ key, formula, lesson, unit }) => (
            <article
              key={key}
              className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3
                    dir="auto"
                    className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]"
                  >
                    {formula.nameAr}
                  </h3>
                  {formula.nameEn && (
                    <p dir="ltr" className="text-xs font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                      {formula.nameEn}
                    </p>
                  )}
                </div>

                <Link
                  href={`/courses/${course.clientId}/lessons/${lesson.clientId}`}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 text-xs font-semibold text-[#0F766E] transition-colors hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#14B8A6]"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[160px] truncate" dir="auto">
                    {unit ? `${unit.title} • ` : ''}
                    {lesson.title}
                  </span>
                </Link>
              </div>

              <div className="my-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 dark:border-[#262B38] dark:bg-[#1A1E28]">
                <KatexDisplay latex={formula.latex} />
              </div>

              {formula.variables.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                    دلالة الرموز والمتغيرات:
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {formula.variables.map((v, idx) => (
                      <div
                        key={`${v.symbol}-${idx}`}
                        className="flex items-baseline gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs dark:border-[#262B38] dark:bg-[#1A1E28]"
                      >
                        <code
                          dir="ltr"
                          className="shrink-0 font-bold text-[#0F766E] dark:text-[#14B8A6]"
                        >
                          {v.symbol}
                        </code>
                        <span
                          dir="auto"
                          className="text-[#374151] dark:text-[#D1D5DB]"
                        >
                          {v.meaning}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {formula.practicalMeaning && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/25 dark:text-amber-100">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <p dir="auto">
                    <strong className="font-bold">يعني إيه عملياً؟ </strong>
                    {formula.practicalMeaning}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Isolated A4 Vector Formula Sheet Portal */}
      {mounted &&
        printing &&
        createPortal(
          <div id="research-print-root" className="research-print-portal">
            <article className="research-print-doc">
              <header
                style={{
                  borderBottom: '2pt solid #0F766E',
                  paddingBottom: '10pt',
                  marginBottom: '14pt',
                }}
              >
                <div
                  style={{
                    fontSize: '9pt',
                    color: '#0F766E',
                    fontWeight: 700,
                    marginBottom: '4pt',
                  }}
                >
                  ورقة القوانين والمعادلات — {course.category}
                </div>
                <h1 style={{ margin: 0, borderBottom: 'none', paddingBottom: 0 }}>
                  {course.title}
                </h1>
                <p
                  style={{
                    margin: '4pt 0 0',
                    fontSize: '9pt',
                    color: '#4B5563',
                  }}
                >
                  إجمالي المعادلات المجمعة: {filteredEntries.length} معادلة
                </p>
              </header>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10pt' }}>
                {filteredEntries.map(({ key, formula, lesson, unit }, idx) => {
                  let katexHtml = '';
                  try {
                    katexHtml = katex.renderToString(formula.latex || '', {
                      displayMode: true,
                      throwOnError: false,
                      strict: false,
                      output: 'htmlAndMathml',
                    });
                  } catch {
                    katexHtml = '';
                  }

                  return (
                    <section
                      key={key}
                      style={{
                        border: '1pt solid #CBD5E1',
                        borderRadius: '8pt',
                        padding: '10pt 12pt',
                        backgroundColor: '#FFFFFF',
                        breakInside: 'avoid',
                        pageBreakInside: 'avoid',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'baseline',
                          gap: '8pt',
                          marginBottom: '4pt',
                        }}
                      >
                        <strong style={{ fontSize: '11pt', color: '#0F172A' }}>
                          {idx + 1}. {formula.nameAr}
                          {formula.nameEn ? ` (${formula.nameEn})` : ''}
                        </strong>
                        <span style={{ fontSize: '8pt', color: '#64748B' }}>
                          {unit ? `${unit.title} — ` : ''}
                          {lesson.title}
                        </span>
                      </div>

                      <div
                        dir="ltr"
                        style={{
                          textAlign: 'center',
                          padding: '6pt 8pt',
                          margin: '6pt 0',
                          backgroundColor: '#F8FAFC',
                          borderRadius: '6pt',
                          border: '1pt solid #E2E8F0',
                        }}
                        dangerouslySetInnerHTML={{
                          __html:
                            katexHtml ||
                            `<code>${formula.latex.replace(/</g, '&lt;')}</code>`,
                        }}
                      />

                      {formula.variables.length > 0 && (
                        <ul style={{ margin: '4pt 0', fontSize: '9pt' }}>
                          {formula.variables.map((v, vIdx) => (
                            <li key={`${v.symbol}-${vIdx}`}>
                              <strong dir="ltr">{v.symbol}:</strong> {v.meaning}
                            </li>
                          ))}
                        </ul>
                      )}

                      {formula.practicalMeaning && (
                        <p
                          style={{
                            margin: '5pt 0 0',
                            padding: '5pt 8pt',
                            backgroundColor: '#FFFBEB',
                            border: '1pt solid #FDE68A',
                            borderRadius: '5pt',
                            fontSize: '9pt',
                            color: '#78350F',
                          }}
                        >
                          <strong>يعني إيه عملياً؟ </strong>
                          {formula.practicalMeaning}
                        </p>
                      )}
                    </section>
                  );
                })}
              </div>

              <footer
                style={{
                  marginTop: '16pt',
                  paddingTop: '8pt',
                  borderTop: '1pt solid #E2E8F0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '8pt',
                  color: '#6B7280',
                }}
              >
                <span>{course.title} — ورقة القوانين</span>
                <span>{formatArabicDate(new Date().toISOString())}</span>
              </footer>
            </article>
          </div>,
          document.body
        )}
    </div>
  );
}
