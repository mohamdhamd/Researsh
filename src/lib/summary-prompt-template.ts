import { extractPlainTextFromTipTapDoc } from '@/lib/import-to-tiptap';
import {
  extractHighlightsSummary,
  isValidTipTapDoc,
} from '@/lib/tiptap-utils';
import type { ReportItem, SummaryDepthStyle } from '@/types';

export interface SummaryDepthOption {
  key: SummaryDepthStyle;
  label: string;
  promptInstruction: string;
}

export const SUMMARY_DEPTH_OPTIONS: SummaryDepthOption[] = [
  {
    key: 'brief',
    label: 'سريع (30 ثانية)',
    promptInstruction:
      'سريع ومضغوط (قراءة في 30 ثانية): الزتونة في سطرين بالكتير + 3 إلى 4 نقاط مركزة جدًا بدون إطالة.',
  },
  {
    key: 'balanced',
    label: 'متوسط للمذاكرة',
    promptInstruction:
      'متوازن للمذاكرة والمراجعة: الزتونة في 2–3 سطور + 4 إلى 7 نقاط تغطي أهم الأفكار والأرقام + أهم المصطلحات + الخلاصة العملية.',
  },
  {
    key: 'detailed',
    label: 'شامل ومفصل',
    promptInstruction:
      'شامل ومفصل يغطي كل محاور البحث وأرقامه: الزتونة + 6 إلى 10 نقاط واضحة + جدول المصطلحات والأرقام المهمة + خطوات تطبيق عملية.',
  },
];

export const DEFAULT_SUMMARY_PROMPT_TEMPLATE = `أنت باحث خبير ومساعد مذاكرة شاطر. مهمتك تلخّصلي التقرير اللي تحت بأسلوب **العامية المصرية المنظمة والواضحة** مع الحفاظ على المصطلحات العلمية الإنجليزية المهمة بين قوسين.

## إعدادات التلخيص المطلوبة
- **عنوان التقرير:** {{REPORT_TITLE}}
- **حجم وتفصيل الملخص:** {{SUMMARY_DEPTH}}
- ركّز على الأفكار الجوهرية، الأرقام المهمة، والنتائج العملية بدون أي حشو أو تكرار.
{{HIGHLIGHTS_SECTION}}

## الصيغة المطلوبة (JSON سليم 100% فقط داخل \`\`\`json ... \`\`\` بدون أي كلام قبله أو بعده)
\`\`\`json
{
  "tldr": "الزتونة: ملخص مركز في سطرين أو تلاتة بالعامية المصرية يفهمني التقرير كله في 20 ثانية.",
  "keyPoints": [
    "النقطة الرئيسية الأولى بشكل واضح ومباشر",
    "النقطة الرئيسية التانية مع أي رقم أو حقيقة مهمة",
    "النقطة الرئيسية التالتة"
  ],
  "keyTerms": [
    { "term": "المصطلح أو الرقم المهم", "meaning": "شرحه في سطر واحد بسيط" }
  ],
  "actionableTakeaway": "الخلاصة العملية: إيه أهم حاجة أطلع بيها من التقرير ده أو أطبقها إزاي؟"
}
\`\`\`

## نص التقرير المطلوب تلخيصه:
"""
{{REPORT_TEXT}}
"""`;

const STORAGE_KEYS = {
  summaryPrompt: 'research_vault_summary_prompt_v1',
};

export interface GatheredReportSummaryContent {
  reportText: string;
  wordCount: number;
  charCount: number;
  highlightsCount: number;
  notesCount: number;
  highlightsSection: string;
}

/**
 * Automatically gathers report prose (TipTap JSON fallback -> plainText) + highlights & user study notes.
 */
export function gatherReportContentForSummary(
  report: Pick<
    ReportItem,
    'title' | 'plainText' | 'contentJson' | 'notes' | 'personalDecision'
  >,
  includeHighlights: boolean
): GatheredReportSummaryContent {
  let text = (report.plainText ?? '').trim();
  if (!text && isValidTipTapDoc(report.contentJson)) {
    text = extractPlainTextFromTipTapDoc(report.contentJson).trim();
  }
  if (!text) {
    text = report.title.trim();
  }

  const highlights = isValidTipTapDoc(report.contentJson)
    ? extractHighlightsSummary(report.contentJson)
    : [];
  const notes = report.notes ?? [];

  let highlightsSection = '';
  if (includeHighlights && (highlights.length > 0 || notes.length > 0)) {
    const lines: string[] = [
      '\n- **ركّز بشكل خاص على هذه الهايلايتس والملاحظات التي حدّدها الباحث بنفسه:**',
    ];
    for (const h of highlights.slice(0, 20)) {
      lines.push(`  - [تظليل ${h.label}]: «${h.text}»`);
    }
    for (const n of notes.slice(0, 15)) {
      const quotePart = n.quote.trim() ? `«${n.quote.trim()}» -> ` : '';
      lines.push(`  - [ملاحظة]: ${quotePart}${n.noteText.trim()}`);
    }
    highlightsSection = lines.join('\n');
  }

  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;

  return {
    reportText: text,
    wordCount: words,
    charCount: text.length,
    highlightsCount: highlights.length,
    notesCount: notes.length,
    highlightsSection,
  };
}

export function compileSummaryPrompt(params: {
  template: string;
  reportTitle: string;
  reportText: string;
  depth: SummaryDepthStyle;
  highlightsSection?: string;
}): string {
  const depthMeta =
    SUMMARY_DEPTH_OPTIONS.find((opt) => opt.key === params.depth) ??
    SUMMARY_DEPTH_OPTIONS[1];

  let output = params.template.trim() || DEFAULT_SUMMARY_PROMPT_TEMPLATE;
  output = output.replaceAll(
    '{{REPORT_TITLE}}',
    params.reportTitle.trim() || 'تقرير بحثي'
  );
  output = output.replaceAll('{{SUMMARY_DEPTH}}', depthMeta.promptInstruction);

  const hlBlock = (params.highlightsSection ?? '').trim();
  if (hlBlock) {
    output = output.includes('{{HIGHLIGHTS_SECTION}}')
      ? output.replaceAll('{{HIGHLIGHTS_SECTION}}', `\n${hlBlock}`)
      : `${output}\n${hlBlock}`;
  } else {
    output = output.replace(/\n?\{\{HIGHLIGHTS_SECTION\}\}/g, '');
  }

  const safeBody =
    params.reportText.trim() || '[لا يوجد نص كافٍ داخل التقرير]';
  output = output.includes('{{REPORT_TEXT}}')
    ? output.replaceAll('{{REPORT_TEXT}}', safeBody)
    : `${output}\n\n## نص التقرير:\n"""\n${safeBody}\n"""`;

  return output.trim();
}

export function loadSavedSummaryPrompt(): {
  template: string;
  isCustom: boolean;
} {
  if (typeof window === 'undefined') {
    return { template: DEFAULT_SUMMARY_PROMPT_TEMPLATE, isCustom: false };
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.summaryPrompt);
    if (saved && saved.trim()) {
      return {
        template: saved,
        isCustom: saved.trim() !== DEFAULT_SUMMARY_PROMPT_TEMPLATE.trim(),
      };
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return { template: DEFAULT_SUMMARY_PROMPT_TEMPLATE, isCustom: false };
}

export function saveSummaryPrompt(template: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (template.trim() === DEFAULT_SUMMARY_PROMPT_TEMPLATE.trim()) {
      window.localStorage.removeItem(STORAGE_KEYS.summaryPrompt);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.summaryPrompt, template);
    }
  } catch {
    // Ignore
  }
}

export function resetSavedSummaryPrompt(): string {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEYS.summaryPrompt);
    } catch {
      // Ignore
    }
  }
  return DEFAULT_SUMMARY_PROMPT_TEMPLATE;
}
