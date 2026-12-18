import type { ReferenceType, ReportStatus } from '@/types';

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; badgeClass: string }
> = {
  new: {
    label: 'جديد',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-800/70',
  },
  studying: {
    label: 'قيد الدراسة',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70',
  },
  completed: {
    label: 'مكتمل',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70',
  },
};

export const REFERENCE_TYPE_LABELS: Record<ReferenceType, string> = {
  article: 'مقال',
  paper: 'ورقة بحثية',
  video: 'فيديو',
  book: 'كتاب',
  other: 'أخرى',
};

export const FOLDER_COLORS = [
  { hex: '#0F766E', label: 'زمردي' },
  { hex: '#0369A1', label: 'أزرق' },
  { hex: '#B45309', label: 'كهرماني' },
  { hex: '#6D28D9', label: 'بنفسجي' },
  { hex: '#BE123C', label: 'عنابي' },
  { hex: '#374151', label: 'رمادي' },
] as const;

export const NOTE_HIGHLIGHT_COLORS = [
  { hex: '#FEF3C7', label: 'أصفر هادئ' },
  { hex: '#CCFBF1', label: 'أخضر نعناعي' },
  { hex: '#DBEAFE', label: 'أزرق فاتح' },
  { hex: '#FCE7F3', label: 'وردي فاتح' },
] as const;

export const SEMANTIC_HIGHLIGHTS = [
  {
    color: '#FEF08A',
    label: 'فكرة رئيسية',
    swatchClass: 'bg-[#FEF08A] border-amber-400 text-[#713F12]',
    badgeClass:
      'bg-[#FEF08A] text-[#713F12] border-amber-300 dark:bg-yellow-500/25 dark:text-yellow-100 dark:border-yellow-700/70',
  },
  {
    color: '#BBF7D0',
    label: 'رقم / إحصائية',
    swatchClass: 'bg-[#BBF7D0] border-emerald-400 text-[#14532D]',
    badgeClass:
      'bg-[#BBF7D0] text-[#14532D] border-emerald-300 dark:bg-emerald-500/25 dark:text-emerald-100 dark:border-emerald-700/70',
  },
  {
    color: '#BFDBFE',
    label: 'تعريف / مصطلح',
    swatchClass: 'bg-[#BFDBFE] border-sky-400 text-[#1E3A8A]',
    badgeClass:
      'bg-[#BFDBFE] text-[#1E3A8A] border-sky-300 dark:bg-blue-500/25 dark:text-blue-100 dark:border-blue-700/70',
  },
  {
    color: '#FECDD3',
    label: 'محتاج مراجعة',
    swatchClass: 'bg-[#FECDD3] border-rose-400 text-[#881337]',
    badgeClass:
      'bg-[#FECDD3] text-[#881337] border-rose-300 dark:bg-rose-500/25 dark:text-rose-100 dark:border-rose-700/70',
  },
] as const;

export const EDITOR_TEXT_COLORS = [
  { color: null, label: 'افتراضي', previewHex: '#111827' },
  { color: '#0F766E', label: 'أساسي', previewHex: '#0F766E' },
  { color: '#6B7280', label: 'خافت', previewHex: '#6B7280' },
  { color: '#B91C1C', label: 'تنبيه', previewHex: '#B91C1C' },
  { color: '#15803D', label: 'إيجابي', previewHex: '#15803D' },
] as const;

export type CalloutTone = 'info' | 'warning' | 'key' | 'example' | 'youtube_tip';

export const CALLOUT_TONE_META: Record<
  CalloutTone,
  { label: string }
> = {
  info: { label: 'معلومة' },
  warning: { label: 'تنبيه' },
  key: { label: 'خلاصة مهمة' },
  example: { label: 'مثال عملي' },
  youtube_tip: { label: 'توجيه للتصوير 🎬' },
};

export function formatArabicDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('ar-EG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
