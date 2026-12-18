import type { CourseLevel, JournalEntryLine, LessonStudyStatus } from '@/types';

export const COURSE_CATEGORIES = [
  'محاسبة مالية',
  'محاسبة تكاليف',
  'FP&A وتحليل مالي',
  'معايير محاسبية',
  'مراجعة وتدقيق',
  'عام',
] as const;

export const COURSE_LEVEL_META: Record<CourseLevel, string> = {
  beginner: 'مبتدئ',
  intermediate: 'متوسط',
  advanced: 'متقدم',
};

export const LESSON_STATUS_ORDER: LessonStudyStatus[] = [
  'not_started',
  'studying',
  'mastered',
  'ready_to_film',
  'filmed',
];

export const LESSON_STATUS_META: Record<
  LessonStudyStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  not_started: {
    label: 'لم يبدأ',
    shortLabel: 'لم يبدأ',
    badgeClass:
      'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]',
  },
  studying: {
    label: 'بذاكره',
    shortLabel: 'بذاكره',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200',
  },
  mastered: {
    label: 'أتقنته ✓',
    shortLabel: 'أتقنته ✓',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200',
  },
  ready_to_film: {
    label: 'جاهز للشرح',
    shortLabel: 'جاهز للشرح',
    badgeClass:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200',
  },
  filmed: {
    label: 'تم التصوير 🎬',
    shortLabel: 'تم التصوير 🎬',
    badgeClass:
      'border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-800/60 dark:bg-purple-950/50 dark:text-purple-200',
  },
};

export const COURSE_ACCENT_COLORS = [
  { hex: '#0F766E', label: 'زمردي' },
  { hex: '#0369A1', label: 'أزرق مالي' },
  { hex: '#B45309', label: 'كهرماني' },
  { hex: '#6D28D9', label: 'بنفسجي' },
  { hex: '#BE123C', label: 'عنابي' },
] as const;

export function formatAccountingNumber(value: number | string): string {
  const num = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return String(value ?? '');
  if (num === 0) return '—';
  const absFormatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return num < 0 ? `(${absFormatted})` : absFormatted;
}

export function formatStatementCellText(rawCell: string): string {
  const trimmed = rawCell.trim();
  if (!trimmed) return '—';
  // Detect numeric or accounting parenthesized numbers e.g. -12500 or 45000.5
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    const abs = new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
    }).format(Math.abs(n));
    return n < 0 ? `(${abs})` : abs;
  }
  return trimmed;
}

export function checkJournalBalance(lines: JournalEntryLine[]): {
  totalDebit: number;
  totalCredit: number;
  diff: number;
  balanced: boolean;
} {
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines) {
    totalDebit += Number(line.debit) || 0;
    totalCredit += Number(line.credit) || 0;
  }
  const roundedDebit = Math.round(totalDebit * 100) / 100;
  const roundedCredit = Math.round(totalCredit * 100) / 100;
  const diff = Math.round(Math.abs(roundedDebit - roundedCredit) * 100) / 100;
  return {
    totalDebit: roundedDebit,
    totalCredit: roundedCredit,
    diff,
    balanced: diff < 0.01,
  };
}
