'use client';

import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { createResearchEditorExtensions } from '@/components/editor/extensions';
import { FinancialTableNodeView } from '@/components/courses/blocks/FinancialTableNodeView';
import { FormulaNodeView } from '@/components/courses/blocks/FormulaNodeView';
import { JournalEntryNodeView } from '@/components/courses/blocks/JournalEntryNodeView';
import { WorkedExampleNodeView } from '@/components/courses/blocks/WorkedExampleNodeView';

export type CourseBlockKind =
  | 'formulaBlock'
  | 'journalEntryBlock'
  | 'workedExampleBlock'
  | 'financialTableBlock';

/**
 * 1. FormulaBlock: Interactive offline KaTeX formula card with variable breakdown.
 */
export const FormulaBlockExtension = Node.create({
  name: 'formulaBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      id: { default: '' },
      nameAr: { default: 'نقطة التعادل بالوحدات' },
      nameEn: { default: 'Break-Even Point (Units)' },
      latex: { default: String.raw`\text{BEP} = \frac{\text{Fixed Costs}}{P - V}` },
      variables: {
        default: [
          { symbol: 'Fixed Costs', meaning: 'التكاليف الثابتة الإجمالية' },
          { symbol: 'P - V', meaning: 'هامش المساهمة للوحدة (سعر البيع - المتغيرة)' },
        ],
      },
      practicalMeaning: {
        default: 'عدد الوحدات اللي لازم تبيعها عشان تغطي كل مصاريفك من غير ربح أو خسارة.',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-formula-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-formula-block': '' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FormulaNodeView);
  },
});

/**
 * 2. JournalEntryBlock: Interactive Accounting Journal Entry with Hide/Reveal & Balance Checker.
 */
export const JournalEntryBlockExtension = Node.create({
  name: 'journalEntryBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      title: { default: 'قيد يومية' },
      date: { default: '' },
      description: { default: 'شراء أصل ثابت بقيمة 25,000 نقدًا' },
      lines: {
        default: [
          { account: 'حـ/ الأصول الثابتة (المعدات)', debit: 25000, credit: 0, note: 'زيادة أصل (مدين)' },
          { account: 'حـ/ النقدية بالخزينة', debit: 0, credit: 25000, note: 'نقص أصل (دائن)' },
        ],
      },
      explanation: {
        default: 'الأصل عند زيادته يسجل في الجانب المدين، والنقدية عند خروجها تسجل في الجانب الدائن.',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-journal-entry-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-journal-entry-block': '' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(JournalEntryNodeView);
  },
});

/**
 * 3. WorkedExampleBlock: Step-by-step numerical problem with progressive step disclosure.
 */
export const WorkedExampleBlockExtension = Node.create({
  name: 'workedExampleBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      title: { default: 'مثال رقمي محلول بالخطوات' },
      given: {
        default: [
          'التكاليف الثابتة = 120,000 ج.م',
          'سعر بيع الوحدة = 50 ج.م',
          'التكلفة المتغيرة للوحدة = 30 ج.م',
        ],
      },
      required: { default: 'احسب نقطة التعادل بالوحدات والمبيعات المطلوبة.' },
      steps: {
        default: [
          {
            title: 'حساب هامش المساهمة للوحدة',
            calculation: '50 - 30 = 20 ج.م / وحدة',
            latex: String.raw`\text{CM} = P - V = 50 - 30 = 20`,
            explanation: 'كل وحدة مباعة تساهم بمبلغ 20 ج.م في تغطية التكاليف الثابتة.',
          },
          {
            title: 'قسمة التكاليف الثابتة على هامش المساهمة',
            calculation: '120,000 / 20 = 6,000 وحدة',
            latex: String.raw`\text{BEP} = \frac{120{,}000}{20} = 6{,}000`,
            explanation: 'نحتاج بيع 6,000 وحدة للوصول لصافي ربح صفر.',
          },
        ],
      },
      finalAnswer: { default: '6,000 وحدة (بقيمة 300,000 ج.م)' },
      accountingInsight: {
        default: 'أي وحدة إضافية بعد 6,000 وحدة تحقق ربحًا صافيًا قدره 20 ج.م مباشرة.',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-worked-example-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-worked-example-block': '' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(WorkedExampleNodeView);
  },
});

/**
 * 4. FinancialTableBlock: Mini financial statement, T-Account, or side-by-side comparison.
 */
export const FinancialTableBlockExtension = Node.create({
  name: 'financialTableBlock',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      title: { default: 'قائمة دخل مختصرة' },
      variant: { default: 'statement' },
      headers: { default: ['البند', 'المبلغ (ج.م)'] },
      rows: {
        default: [
          { cells: ['إيرادات المبيعات', '200000'], rowType: 'normal' },
          { cells: ['تكلفة البضاعة المباعة', '-120000'], rowType: 'normal' },
          { cells: ['مجمل الربح', '80000'], rowType: 'subtotal' },
          { cells: ['المصاريف التشغيلية', '-30000'], rowType: 'normal' },
          { cells: ['صافي الربح', '50000'], rowType: 'total' },
        ],
      },
      footnote: { default: 'الأرقام بين قوسين تشير إلى مبالغ مخصومة.' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-financial-table-block]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-financial-table-block': '' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FinancialTableNodeView);
  },
});

/**
 * Combines all Research TipTap extensions + the 4 Accounting/Educational blocks cleanly.
 */
export function createLessonEditorExtensions() {
  return [
    ...createResearchEditorExtensions(),
    FormulaBlockExtension,
    JournalEntryBlockExtension,
    WorkedExampleBlockExtension,
    FinancialTableBlockExtension,
  ];
}
