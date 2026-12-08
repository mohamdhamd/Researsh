import type { ReportItem } from '@/types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface ReviewDueEntry {
  report: ReportItem;
  daysSinceLastReview: number;
  cardsCount: number;
}

/**
 * Filters non-deleted reports that haven't been reviewed in `thresholdDays` (default 7).
 * Considers reports with active recall cards OR reports in studying/completed status.
 */
export function getReportsNeedingReview(
  reports: ReportItem[],
  thresholdDays = 7,
  nowMs: number = Date.now()
): ReviewDueEntry[] {
  const cutoffMs = thresholdDays * MS_PER_DAY;
  const due: ReviewDueEntry[] = [];

  for (const report of reports) {
    if (report.isDeleted) continue;

    const cardsCount = Array.isArray(report.recallCards)
      ? report.recallCards.length
      : 0;
    const isEligible =
      cardsCount > 0 ||
      report.status === 'studying' ||
      report.status === 'completed';

    if (!isEligible) continue;

    const referenceIso = report.lastReviewedAt || report.updatedAt || report.createdAt;
    const refMs = new Date(referenceIso).getTime();
    if (Number.isNaN(refMs)) continue;

    const elapsedMs = nowMs - refMs;
    if (elapsedMs >= cutoffMs) {
      due.push({
        report,
        daysSinceLastReview: Math.max(thresholdDays, Math.floor(elapsedMs / MS_PER_DAY)),
        cardsCount,
      });
    }
  }

  due.sort((a, b) => {
    if (b.cardsCount > 0 && a.cardsCount === 0) return 1;
    if (a.cardsCount > 0 && b.cardsCount === 0) return -1;
    return b.daysSinceLastReview - a.daysSinceLastReview;
  });

  return due;
}

export function formatDaysAgoArabic(days: number): string {
  if (days <= 0) return 'اليوم';
  if (days === 1) return 'منذ يوم واحد';
  if (days === 2) return 'منذ يومين';
  if (days <= 10) return `منذ ${days} أيام`;
  return `منذ ${days} يومًا`;
}
