import type { CourseItem, LessonStudyStatus, ReportItem, StudyTopicItem } from '@/types';

export const MASTERED_LESSON_STATUSES = new Set<LessonStudyStatus>([
  'mastered',
  'ready_to_film',
  'filmed',
]);

/**
 * Determines whether a Report belongs in the Archive tab.
 * - Explicit `isArchived` boolean always takes precedence (manual Archive or Restore).
 * - Legacy reports without `isArchived` fall back to `status === 'completed'`.
 */
export function isReportArchived(
  report: Pick<ReportItem, 'status' | 'isArchived'>
): boolean {
  if (typeof report.isArchived === 'boolean') {
    return report.isArchived;
  }
  return report.status === 'completed';
}

/**
 * Determines whether a StudyTopic belongs in the Archive tab.
 * - Explicit `isArchived` boolean always takes precedence (manual Archive or Restore).
 * - Legacy topics without `isArchived` fall back to 100% understood sections (when total > 0).
 */
export function isStudyTopicArchived(
  topic: Pick<StudyTopicItem, 'isArchived'>,
  stats?: { total: number; understood: number }
): boolean {
  if (typeof topic.isArchived === 'boolean') {
    return topic.isArchived;
  }
  return Boolean(stats && stats.total > 0 && stats.understood >= stats.total);
}

/**
 * Determines whether a Course belongs in the Archive tab.
 * - Explicit `isArchived` boolean always takes precedence (manual Archive or Restore).
 * - Legacy courses without `isArchived` fall back to 100% mastered/filmed lessons (when lessonCount > 0).
 */
export function isCourseArchived(
  course: Pick<CourseItem, 'isArchived'>,
  stats?: { lessonCount: number; masteredCount: number }
): boolean {
  if (typeof course.isArchived === 'boolean') {
    return course.isArchived;
  }
  return Boolean(
    stats && stats.lessonCount > 0 && stats.masteredCount >= stats.lessonCount
  );
}
