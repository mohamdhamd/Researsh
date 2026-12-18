import type { StudySectionStatus } from '@/types';

export const STUDY_TOPIC_CATEGORIES = [
  'تقنية وبرمجة',
  'إكسيل وبيانات',
  'مال وأعمال',
  'مهارات وتطوير ذات',
  'لغات',
  'علوم وثقافة',
  'عام',
] as const;

export const STUDY_SECTION_STATUS_ORDER: StudySectionStatus[] = [
  'not_started',
  'studying',
  'understood',
];

export const STUDY_SECTION_STATUS_META: Record<
  StudySectionStatus,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  not_started: {
    label: 'لسه ما بدأش',
    shortLabel: 'لسه',
    badgeClass:
      'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]',
  },
  studying: {
    label: 'بذاكره دلوقتي',
    shortLabel: 'بذاكره',
    badgeClass:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200',
  },
  understood: {
    label: 'فهمته ✓',
    shortLabel: 'فهمته ✓',
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200',
  },
};

export const STUDY_TOPIC_ACCENT_COLORS = [
  { hex: '#0F766E', label: 'زمردي' },
  { hex: '#2563EB', label: 'أزرق' },
  { hex: '#7C3AED', label: 'بنفسجي' },
  { hex: '#D97706', label: 'كهرماني' },
  { hex: '#E11D48', label: 'وردي' },
] as const;
