'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import katex from 'katex';
import {
  checkJournalBalance,
  formatAccountingNumber,
  formatStatementCellText,
  LESSON_STATUS_META,
} from '@/lib/courses/course-constants';
import {
  CALLOUT_TONE_META,
  formatArabicDate,
  type CalloutTone,
} from '@/lib/report-constants';
import type { TipTapNode } from '@/lib/tiptap-utils';
import type {
  CourseItem,
  CourseUnitItem,
  FinancialTableRow,
  FormulaVariableItem,
  JournalEntryLine,
  LessonItem,
  WorkedExampleStep,
} from '@/types';

function renderInlineNodes(nodes: TipTapNode[] | undefined, prefix: string) {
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
      else if (mark.type === 'code')
        el = (
          <code
            key={`${key}-c`}
            style={{
              backgroundColor: '#F3F4F6',
              padding: '1pt 3pt',
              borderRadius: '3pt',
              fontFamily: 'ui-monospace, monospace',
            }}
          >
            {el}
          </code>
        );
      else if (mark.type === 'highlight') {
        const bg =
          typeof mark.attrs?.color === 'string' ? mark.attrs.color : '#FEF08A';
        el = (
          <mark
            key={`${key}-hl`}
            style={{ backgroundColor: bg, padding: '0 2pt', borderRadius: '2pt' }}
          >
            {el}
          </mark>
        );
      }
    }
    return <React.Fragment key={key}>{el}</React.Fragment>;
  });
}

function renderStaticLatex(latex: string): string {
  try {
    return katex.renderToString(latex || '', {
      displayMode: true,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return '';
  }
}

function PrintLessonBlockNode({
  node,
  nodeKey,
}: {
  node: TipTapNode;
  nodeKey: string;
}) {
  if (node.type === 'heading') {
    const level = Number(node.attrs?.level ?? 1);
    const children = renderInlineNodes(node.content, nodeKey);
    if (level === 1) return <h1 dir="auto">{children}</h1>;
    if (level === 2) return <h2 dir="auto">{children}</h2>;
    return <h3 dir="auto">{children}</h3>;
  }

  if (node.type === 'paragraph') {
    if (!node.content || node.content.length === 0) return null;
    return <p dir="auto">{renderInlineNodes(node.content, nodeKey)}</p>;
  }

  if (node.type === 'bulletList') {
    return (
      <ul>
        {(node.content ?? []).map((li, idx) => (
          <li key={`${nodeKey}-li-${idx}`} dir="auto">
            {(li.content ?? []).map((c, cIdx) => (
              <PrintLessonBlockNode
                key={`${nodeKey}-li-${idx}-${cIdx}`}
                node={c}
                nodeKey={`${nodeKey}-li-${idx}-${cIdx}`}
              />
            ))}
          </li>
        ))}
      </ul>
    );
  }

  if (node.type === 'orderedList') {
    return (
      <ol>
        {(node.content ?? []).map((li, idx) => (
          <li key={`${nodeKey}-ol-${idx}`} dir="auto">
            {(li.content ?? []).map((c, cIdx) => (
              <PrintLessonBlockNode
                key={`${nodeKey}-ol-${idx}-${cIdx}`}
                node={c}
                nodeKey={`${nodeKey}-ol-${idx}-${cIdx}`}
              />
            ))}
          </li>
        ))}
      </ol>
    );
  }

  if (node.type === 'blockquote') {
    return (
      <blockquote>
        {(node.content ?? []).map((c, idx) => (
          <PrintLessonBlockNode
            key={`${nodeKey}-bq-${idx}`}
            node={c}
            nodeKey={`${nodeKey}-bq-${idx}`}
          />
        ))}
      </blockquote>
    );
  }

  if (node.type === 'callout') {
    const tone = (String(node.attrs?.tone || 'info') as CalloutTone) || 'info';
    const meta = CALLOUT_TONE_META[tone] ?? CALLOUT_TONE_META.info;
    return (
      <div className="callout-box" style={{ backgroundColor: '#F8FAFC' }}>
        <strong style={{ display: 'block', marginBottom: '3pt' }}>
          {String(node.attrs?.title || meta.label)}
        </strong>
        {(node.content ?? []).map((c, idx) => (
          <PrintLessonBlockNode
            key={`${nodeKey}-co-${idx}`}
            node={c}
            nodeKey={`${nodeKey}-co-${idx}`}
          />
        ))}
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
    const html = renderStaticLatex(latex);

    return (
      <section
        style={{
          border: '1pt solid #99F6E4',
          backgroundColor: '#F0FDFA',
          borderRadius: '8pt',
          padding: '9pt 11pt',
          margin: '9pt 0',
          breakInside: 'avoid',
        }}
      >
        <strong style={{ color: '#0F766E' }}>
          {nameAr}
          {nameEn ? ` (${nameEn})` : ''}
        </strong>
        <div
          dir="ltr"
          style={{
            textAlign: 'center',
            margin: '6pt 0',
            padding: '5pt',
            backgroundColor: '#FFFFFF',
            borderRadius: '5pt',
          }}
          dangerouslySetInnerHTML={{ __html: html || latex }}
        />
        {vars.length > 0 && (
          <ul style={{ fontSize: '9pt', margin: '4pt 0' }}>
            {vars.map((v, idx) => (
              <li key={idx}>
                <strong dir="ltr">{v.symbol}:</strong> {v.meaning}
              </li>
            ))}
          </ul>
        )}
        {practical && (
          <p style={{ margin: '4pt 0 0', fontSize: '9pt' }}>
            <strong>يعني إيه عملياً؟ </strong>
            {practical}
          </p>
        )}
      </section>
    );
  }

  if (node.type === 'journalEntryBlock') {
    const title = String(node.attrs?.title ?? 'قيد يومية');
    const description = String(node.attrs?.description ?? '');
    const lines = (Array.isArray(node.attrs?.lines)
      ? node.attrs?.lines
      : []) as JournalEntryLine[];
    const explanation = String(node.attrs?.explanation ?? '');
    const balance = checkJournalBalance(lines);

    return (
      <section
        style={{
          border: '1pt solid #CBD5E1',
          borderRadius: '8pt',
          padding: '9pt 11pt',
          margin: '9pt 0',
          breakInside: 'avoid',
        }}
      >
        <strong>{title}</strong>
        {description && (
          <p style={{ fontSize: '9pt', color: '#475569', margin: '3pt 0 6pt' }}>
            {description}
          </p>
        )}
        <table>
          <thead>
            <tr>
              <th>الحساب / البيان</th>
              <th>مدين (Dr)</th>
              <th>دائن (Cr)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => (
              <tr key={idx}>
                <td>{line.account}</td>
                <td dir="ltr">{formatAccountingNumber(line.debit)}</td>
                <td dir="ltr">{formatAccountingNumber(line.credit)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>الإجمالي ({balance.balanced ? 'متزن ✓' : 'غير متزن'})</th>
              <th dir="ltr">{formatAccountingNumber(balance.totalDebit)}</th>
              <th dir="ltr">{formatAccountingNumber(balance.totalCredit)}</th>
            </tr>
          </tfoot>
        </table>
        {explanation && (
          <p style={{ fontSize: '8.5pt', color: '#374151', margin: '4pt 0 0' }}>
            <strong>التفسير: </strong>
            {explanation}
          </p>
        )}
      </section>
    );
  }

  if (node.type === 'workedExampleBlock') {
    const title = String(node.attrs?.title ?? 'مثال محلول');
    const given = (Array.isArray(node.attrs?.given)
      ? node.attrs?.given
      : []) as string[];
    const required = String(node.attrs?.required ?? '');
    const steps = (Array.isArray(node.attrs?.steps)
      ? node.attrs?.steps
      : []) as WorkedExampleStep[];
    const finalAnswer = String(node.attrs?.finalAnswer ?? '');

    return (
      <section
        style={{
          border: '1pt solid #FDE68A',
          backgroundColor: '#FFFBEB',
          borderRadius: '8pt',
          padding: '9pt 11pt',
          margin: '9pt 0',
          breakInside: 'avoid',
        }}
      >
        <strong style={{ color: '#92400E' }}>{title}</strong>
        {given.length > 0 && (
          <ul style={{ fontSize: '9pt', margin: '4pt 0' }}>
            {given.map((g, idx) => (
              <li key={idx}>{g}</li>
            ))}
          </ul>
        )}
        {required && (
          <p style={{ fontSize: '9pt', margin: '4pt 0' }}>
            <strong>المطلوب: </strong>
            {required}
          </p>
        )}
        {steps.map((s, idx) => (
          <div key={idx} style={{ fontSize: '9pt', marginTop: '4pt' }}>
            <strong>
              خطوة {idx + 1}: {s.title}
            </strong>
            {s.calculation && <div dir="ltr">{s.calculation}</div>}
            <div>{s.explanation}</div>
          </div>
        ))}
        {finalAnswer && (
          <p style={{ fontSize: '9.5pt', marginTop: '5pt', color: '#065F46' }}>
            <strong>الإجابة النهائية: </strong>
            {finalAnswer}
          </p>
        )}
      </section>
    );
  }

  if (node.type === 'financialTableBlock') {
    const title = String(node.attrs?.title ?? 'جدول مالي');
    const headers = (Array.isArray(node.attrs?.headers)
      ? node.attrs?.headers
      : []) as string[];
    const rows = (Array.isArray(node.attrs?.rows)
      ? node.attrs?.rows
      : []) as FinancialTableRow[];
    const footnote = String(node.attrs?.footnote ?? '');

    return (
      <section style={{ margin: '9pt 0', breakInside: 'avoid' }}>
        <strong>{title}</strong>
        <table>
          {headers.length > 0 && (
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{h}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((r, rIdx) => (
              <tr
                key={rIdx}
                style={{
                  fontWeight:
                    r.rowType === 'total' || r.rowType === 'subtotal' ? 700 : 400,
                  borderBottom:
                    r.rowType === 'total' ? '2pt double #111827' : undefined,
                }}
              >
                {r.cells.map((cell, cIdx) => (
                  <td key={cIdx} dir={cIdx > 0 ? 'ltr' : 'auto'}>
                    {formatStatementCellText(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {footnote && (
          <p style={{ fontSize: '8pt', color: '#64748B' }}>{footnote}</p>
        )}
      </section>
    );
  }

  return null;
}

export function PrintableLessonPortal({
  active,
  course,
  unit,
  lesson,
  doc,
}: {
  active: boolean;
  course: CourseItem;
  unit: CourseUnitItem | null;
  lesson: LessonItem;
  doc: TipTapNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !active) return null;

  const statusMeta =
    LESSON_STATUS_META[lesson.studyStatus] ?? LESSON_STATUS_META.not_started;

  return createPortal(
    <div id="research-print-root" className="research-print-portal">
      <article className="research-print-doc">
        <header
          style={{
            borderBottom: '2pt solid #0F766E',
            paddingBottom: '10pt',
            marginBottom: '14pt',
          }}
        >
          <div style={{ fontSize: '9pt', color: '#0F766E', fontWeight: 700 }}>
            {course.title}
            {unit ? ` • ${unit.title}` : ''} — {statusMeta.label}
          </div>
          <h1 style={{ margin: '4pt 0 0', borderBottom: 'none', paddingBottom: 0 }}>
            {lesson.title}
          </h1>
          {lesson.summary && (
            <p style={{ margin: '5pt 0 0', fontSize: '9.5pt', color: '#374151' }}>
              {lesson.summary}
            </p>
          )}
        </header>

        {(doc.content ?? []).map((node, idx) => (
          <PrintLessonBlockNode
            key={`p-${idx}`}
            node={node}
            nodeKey={`p-${idx}`}
          />
        ))}

        {lesson.quiz.length > 0 && (
          <section style={{ marginTop: '14pt' }}>
            <h2>اختبار فهم الدرس</h2>
            {lesson.quiz.map((q, idx) => (
              <div
                key={q.id}
                style={{
                  border: '1pt solid #E5E7EB',
                  borderRadius: '6pt',
                  padding: '7pt 9pt',
                  marginBottom: '7pt',
                  breakInside: 'avoid',
                }}
              >
                <strong>
                  س{idx + 1}: {q.question}
                </strong>
                <ul style={{ margin: '4pt 0', fontSize: '9pt' }}>
                  {q.options.map((o, oIdx) => (
                    <li key={oIdx}>
                      {o} {oIdx === q.correctIndex ? '✓' : ''}
                    </li>
                  ))}
                </ul>
                {q.explanation && (
                  <p style={{ margin: 0, fontSize: '8.5pt', color: '#4B5563' }}>
                    {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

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
          <span>{lesson.title}</span>
          <span>{formatArabicDate(new Date().toISOString())}</span>
        </footer>
      </article>
    </div>,
    document.body
  );
}
