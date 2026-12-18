'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileQuestion,
  FileText,
  Film,
  GraduationCap,
  HelpCircle,
  Layers,
  Link2,
  Plus,
  Sigma,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { AiCourseStudioModal } from '@/components/courses/AiCourseStudioModal';
import { FormulaSheetTab } from '@/components/courses/FormulaSheetTab';
import { isCourseArchived, MASTERED_LESSON_STATUSES } from '@/lib/archive';
import type { CourseAiImportMode } from '@/lib/courses/course-json-doctor';
import {
  COURSE_LEVEL_META,
  LESSON_STATUS_META,
} from '@/lib/courses/course-constants';
import {
  createCourseUnitLocalFirst,
  createLessonLocalFirst,
  hydrateCoursesWorkspaceIntoDexie,
  patchCourseLocalFirst,
  patchCourseUnitLocalFirst,
  patchLessonLocalFirst,
  softDeleteCourseUnitLocalFirst,
  softDeleteLessonLocalFirst,
  useLiveSingleCourseBundle,
} from '@/lib/offline/courses-repository';
import { useLiveUserReports } from '@/lib/offline/repository';
import { REPORT_STATUS_META } from '@/lib/report-constants';
import type {
  CourseItem,
  CourseUnitItem,
  LessonItem,
  LessonStudyStatus,
  ReportItem,
} from '@/types';

type CourseTab = 'syllabus' | 'formulas' | 'reports';

const MASTERED_STATUSES = MASTERED_LESSON_STATUSES;

export function CourseDetailClient({
  userId,
  courseId,
  initialCourse,
  initialUnits,
  initialLessons,
  initialReports,
  dbError,
}: {
  userId: string;
  courseId: string;
  initialCourse: CourseItem | null;
  initialUnits: CourseUnitItem[];
  initialLessons: LessonItem[];
  initialReports: ReportItem[];
  dbError: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isOnline, showToast } = useAppContext();
  const activeUserId = user?.id || userId;

  // Resolve real courseId when served from /courses/offline App Shell fallback
  const resolvedCourseId = useMemo(() => {
    if (courseId !== 'offline') return courseId;
    const segments = (pathname ?? '').split('/').filter(Boolean);
    return segments[1] || courseId;
  }, [courseId, pathname]);

  useEffect(() => {
    if (activeUserId && initialCourse) {
      void hydrateCoursesWorkspaceIntoDexie(
        activeUserId,
        [initialCourse],
        initialUnits,
        initialLessons
      );
    }
  }, [activeUserId, initialCourse, initialUnits, initialLessons]);

  const { course: liveCourse, units, lessons } = useLiveSingleCourseBundle(
    activeUserId,
    resolvedCourseId,
    {
      course: initialCourse,
      units: initialUnits,
      lessons: initialLessons,
    }
  );
  const { reports } = useLiveUserReports(activeUserId, initialReports);

  const effectiveCourse =
    liveCourse !== undefined ? liveCourse : initialCourse;

  const [activeTab, setActiveTab] = useState<CourseTab>('syllabus');
  const [collapsedUnitIds, setCollapsedUnitIds] = useState<Set<string>>(
    () => new Set()
  );

  // Unit Form Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<CourseUnitItem | null>(null);
  const [unitTitle, setUnitTitle] = useState('');
  const [unitDescription, setUnitDescription] = useState('');
  const [savingUnit, setSavingUnit] = useState(false);

  // Lesson Create Modal
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [lessonTargetUnitId, setLessonTargetUnitId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonStatus, setLessonStatus] =
    useState<LessonStudyStatus>('not_started');
  const [creatingLesson, setCreatingLesson] = useState(false);

  // Edit Course Quick Modal
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [editCourseTitle, setEditCourseTitle] = useState('');
  const [editCourseDesc, setEditCourseDesc] = useState('');
  const [savingCourse, setSavingCourse] = useState(false);

  // AI Course Studio Modal
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] =
    useState<CourseAiImportMode>('unit_with_lessons');
  const [aiTargetUnitId, setAiTargetUnitId] = useState('');

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'unit'; item: CourseUnitItem }
    | { kind: 'lesson'; item: LessonItem }
    | null
  >(null);
  const [deletingTarget, setDeletingTarget] = useState(false);

  const lessonsByUnit = useMemo(() => {
    const map = new Map<string, LessonItem[]>();
    for (const u of units) map.set(u.clientId, []);
    const orphans: LessonItem[] = [];
    for (const l of lessons) {
      const bucket = map.get(l.unitClientId);
      if (bucket) {
        bucket.push(l);
      } else {
        orphans.push(l);
      }
    }
    return { map, orphans };
  }, [units, lessons]);

  const progressStats = useMemo(() => {
    const total = lessons.length;
    const mastered = lessons.filter((l) =>
      MASTERED_STATUSES.has(l.studyStatus)
    ).length;
    const filmed = lessons.filter((l) => l.studyStatus === 'filmed').length;
    const formulasCount = lessons.reduce(
      (sum, l) => sum + (l.extractedFormulas?.length ?? 0),
      0
    );
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
    return { total, mastered, filmed, formulasCount, pct };
  }, [lessons]);

  const linkedReportEntries = useMemo(() => {
    const reportMap = new Map<string, ReportItem>();
    for (const r of reports) reportMap.set(r.clientId, r);

    const byReport = new Map<
      string,
      { report: ReportItem; linkedLessons: LessonItem[] }
    >();
    for (const l of lessons) {
      for (const rId of l.linkedReportClientIds ?? []) {
        const rep = reportMap.get(rId);
        if (!rep) continue;
        const existing = byReport.get(rep.clientId);
        if (existing) {
          existing.linkedLessons.push(l);
        } else {
          byReport.set(rep.clientId, { report: rep, linkedLessons: [l] });
        }
      }
    }
    return Array.from(byReport.values());
  }, [lessons, reports]);

  function toggleUnitCollapse(unitClientId: string) {
    setCollapsedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitClientId)) next.delete(unitClientId);
      else next.add(unitClientId);
      return next;
    });
  }

  function openCreateUnitModal() {
    setEditingUnit(null);
    setUnitTitle('');
    setUnitDescription('');
    setUnitModalOpen(true);
  }

  function openEditUnitModal(unit: CourseUnitItem) {
    setEditingUnit(unit);
    setUnitTitle(unit.title);
    setUnitDescription(unit.description);
    setUnitModalOpen(true);
  }

  async function handleSaveUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || !effectiveCourse || savingUnit) return;
    const clean = unitTitle.trim();
    if (clean.length < 2) {
      showToast('اكتب اسم الوحدة (حرفان على الأقل).', 'error');
      return;
    }

    setSavingUnit(true);
    try {
      if (editingUnit) {
        await patchCourseUnitLocalFirst({
          userId: activeUserId,
          clientId: editingUnit.clientId,
          patch: { title: clean, description: unitDescription.trim() },
        });
        showToast('تم تحديث الوحدة بنجاح ✓', 'success');
      } else {
        await createCourseUnitLocalFirst({
          userId: activeUserId,
          courseClientId: effectiveCourse.clientId,
          title: clean,
          description: unitDescription.trim(),
          orderIndex: units.length,
        });
        showToast('تمت إضافة الوحدة بنجاح ✓', 'success');
      }
      setUnitModalOpen(false);
    } catch {
      showToast('تعذر حفظ الوحدة.', 'error');
    } finally {
      setSavingUnit(false);
    }
  }

  function openCreateLessonModal(unitClientId: string) {
    setLessonTargetUnitId(unitClientId);
    setLessonTitle('');
    setLessonSummary('');
    setLessonStatus('studying');
    setLessonModalOpen(true);
  }

  async function handleCreateLesson(e: React.FormEvent) {
    e.preventDefault();
    if (
      !activeUserId ||
      !effectiveCourse ||
      !lessonTargetUnitId ||
      creatingLesson
    ) {
      return;
    }
    const clean = lessonTitle.trim();
    if (clean.length < 2) {
      showToast('اكتب عنوان الدرس.', 'error');
      return;
    }

    const currentUnitLessons = lessonsByUnit.map.get(lessonTargetUnitId) ?? [];
    setCreatingLesson(true);
    try {
      const created = await createLessonLocalFirst({
        userId: activeUserId,
        courseClientId: effectiveCourse.clientId,
        unitClientId: lessonTargetUnitId,
        title: clean,
        summary: lessonSummary.trim(),
        orderIndex: currentUnitLessons.length,
        studyStatus: lessonStatus,
      });
      if (
        !MASTERED_STATUSES.has(lessonStatus) &&
        isCourseArchived(effectiveCourse, {
          lessonCount: progressStats.total,
          masteredCount: progressStats.mastered,
        })
      ) {
        await patchCourseLocalFirst({
          userId: activeUserId,
          clientId: effectiveCourse.clientId,
          patch: { isArchived: false },
        });
      }
      setLessonModalOpen(false);
      showToast('تم إنشاء الدرس ✓', 'success');
      router.push(
        `/courses/${effectiveCourse.clientId}/lessons/${created.clientId}?edit=1`
      );
    } catch {
      showToast('تعذر إنشاء الدرس.', 'error');
    } finally {
      setCreatingLesson(false);
    }
  }

  async function handleMoveUnit(index: number, direction: -1 | 1) {
    if (!activeUserId) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= units.length) return;
    const current = units[index];
    const swapWith = units[targetIdx];
    await Promise.all([
      patchCourseUnitLocalFirst({
        userId: activeUserId,
        clientId: current.clientId,
        patch: { orderIndex: targetIdx },
      }),
      patchCourseUnitLocalFirst({
        userId: activeUserId,
        clientId: swapWith.clientId,
        patch: { orderIndex: index },
      }),
    ]);
  }

  async function handleMoveLesson(
    unitLessons: LessonItem[],
    index: number,
    direction: -1 | 1
  ) {
    if (!activeUserId) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= unitLessons.length) return;
    const current = unitLessons[index];
    const swapWith = unitLessons[targetIdx];
    await Promise.all([
      patchLessonLocalFirst({
        userId: activeUserId,
        clientId: current.clientId,
        patch: { orderIndex: targetIdx },
      }),
      patchLessonLocalFirst({
        userId: activeUserId,
        clientId: swapWith.clientId,
        patch: { orderIndex: index },
      }),
    ]);
  }

  async function handleConfirmDelete() {
    if (!activeUserId || !deleteTarget || deletingTarget) return;
    setDeletingTarget(true);
    try {
      if (deleteTarget.kind === 'unit') {
        await softDeleteCourseUnitLocalFirst({
          userId: activeUserId,
          clientId: deleteTarget.item.clientId,
        });
        showToast('تم حذف الوحدة.', 'info');
      } else {
        await softDeleteLessonLocalFirst({
          userId: activeUserId,
          clientId: deleteTarget.item.clientId,
        });
        showToast('تم حذف الدرس.', 'info');
      }
      setDeleteTarget(null);
    } catch {
      showToast('تعذر الحذف حاليًا.', 'error');
    } finally {
      setDeletingTarget(false);
    }
  }

  async function handleSaveCourseQuickEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || !effectiveCourse || savingCourse) return;
    const clean = editCourseTitle.trim();
    if (clean.length < 2) return;
    setSavingCourse(true);
    try {
      await patchCourseLocalFirst({
        userId: activeUserId,
        clientId: effectiveCourse.clientId,
        patch: { title: clean, description: editCourseDesc.trim() },
      });
      setEditCourseOpen(false);
      showToast('تم تحديث الكورس ✓', 'success');
    } finally {
      setSavingCourse(false);
    }
  }

  if (liveCourse === undefined && !initialCourse) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
      </div>
    );
  }

  if (!effectiveCourse) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
          الكورس غير متاح حاليًا
        </h1>
        <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          {dbError && isOnline
            ? dbError
            : 'ربما تم حذف الكورس أو لم تتم مزامنته على هذا الجهاز بعد.'}
        </p>
        <Link
          href="/courses"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة للكورسات</span>
        </Link>
      </div>
    );
  }

  const tabs: Array<{ key: CourseTab; label: string; count: number; icon: React.ReactNode }> = [
    {
      key: 'syllabus',
      label: 'المنهج والوحدات',
      count: units.length,
      icon: <Layers className="h-4 w-4" />,
    },
    {
      key: 'formulas',
      label: 'ورقة القوانين',
      count: progressStats.formulasCount,
      icon: <Sigma className="h-4 w-4" />,
    },
    {
      key: 'reports',
      label: 'تقارير مرتبطة',
      count: linkedReportEntries.length,
      icon: <Link2 className="h-4 w-4" />,
    },
  ];

  const courseArchived = isCourseArchived(effectiveCourse, {
    lessonCount: progressStats.total,
    masteredCount: progressStats.mastered,
  });

  async function handleToggleArchiveCourse() {
    if (!activeUserId || !effectiveCourse) return;
    const nextArchived = !courseArchived;
    const updated = await patchCourseLocalFirst({
      userId: activeUserId,
      clientId: effectiveCourse.clientId,
      patch: { isArchived: nextArchived },
    });
    if (updated) {
      showToast(
        nextArchived
          ? 'تم نقل الكورس إلى الأرشيف ✓'
          : 'تم إرجاع الكورس لقائمة المذاكرة النشطة ✓',
        'success'
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* Course Header Card */}
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div
          className="h-2 w-full"
          style={{ backgroundColor: effectiveCourse.accentColor || '#0F766E' }}
        />

        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/courses"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <ArrowRight className="h-4 w-4 ltr:rotate-180" />
              <span>كل الكورسات</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleArchiveCourse()}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  courseArchived
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                }`}
              >
                {courseArchived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4 shrink-0" />
                    <span>إرجاع للمذاكرة</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4 shrink-0" />
                    <span>أرشفة الكورس</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditCourseTitle(effectiveCourse.title);
                  setEditCourseDesc(effectiveCourse.description);
                  setEditCourseOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
              >
                <Edit3 className="h-4 w-4" />
                <span>تعديل العنوان</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                <GraduationCap className="h-3.5 w-3.5" />
                {effectiveCourse.category}
              </span>
              <span className="inline-flex items-center rounded-full border border-[#E5E7EB] px-2.5 py-0.5 text-xs font-semibold text-[#4B5563] dark:border-[#262B38] dark:text-[#9CA3AF]">
                {COURSE_LEVEL_META[effectiveCourse.level]}
              </span>
              {courseArchived && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/30 bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                  <Archive className="h-3 w-3" />
                  <span>في الأرشيف</span>
                </span>
              )}
              {effectiveCourse.youtubeTarget && (
                <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-800 tabular-nums dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-200">
                  <Film className="h-3.5 w-3.5" />
                  {progressStats.filmed} / {progressStats.total} اتصوّر
                </span>
              )}
            </div>

            <h1
              dir="auto"
              className="text-xl font-bold text-[#111827] sm:text-2xl dark:text-[#F3F4F6]"
            >
              {effectiveCourse.title}
            </h1>
            {effectiveCourse.description && (
              <p
                dir="auto"
                className="mt-1.5 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]"
              >
                {effectiveCourse.description}
              </p>
            )}
          </div>

          {/* Course Mastery Bar */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#374151] dark:text-[#D1D5DB]">
                تقدم المنهج والإتقان
              </span>
              <span className="font-bold text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                {progressStats.mastered} / {progressStats.total} درس ({progressStats.pct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-[#1A1E28]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressStats.pct}%`,
                  backgroundColor: effectiveCourse.accentColor || '#0F766E',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3-Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition-colors ${
                active
                  ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                  : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  active
                    ? 'bg-white/20 text-white dark:bg-black/15 dark:text-[#0B0D11]'
                    : 'bg-[#F3F4F6] text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Syllabus & Units */}
      {activeTab === 'syllabus' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openCreateUnitModal}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Plus className="h-4 w-4" />
                <span>+ وحدة جديدة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAiModalMode('unit_with_lessons');
                  setAiTargetUnitId('');
                  setAiModalOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
              >
                <Sparkles className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>إضافة وحدة/دروس بالـ AI</span>
              </button>
            </div>
          </div>

          {units.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-10 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
              <Layers className="mx-auto mb-2.5 h-8 w-8 text-[#0F766E]/60 dark:text-[#14B8A6]/60" />
              <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                لا توجد وحدات دراسية بعد
              </p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                أنشئ أول وحدة (مثال: أساسيات تحليل التعادل CVP) ثم أضف بداخلها الدروس.
              </p>
              <button
                type="button"
                onClick={openCreateUnitModal}
                className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Plus className="h-4 w-4" />
                <span>إضافة أول وحدة</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {units.map((unit, uIdx) => {
                const unitLessons = lessonsByUnit.map.get(unit.clientId) ?? [];
                const collapsed = collapsedUnitIds.has(unit.clientId);
                const unitMastered = unitLessons.filter((l) =>
                  MASTERED_STATUSES.has(l.studyStatus)
                ).length;

                return (
                  <section
                    key={unit.clientId}
                    className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs dark:border-[#262B38] dark:bg-[#12151C]"
                  >
                    {/* Unit Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F9FAFB] px-4 py-3 dark:bg-[#1A1E28]">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleUnitCollapse(unit.clientId)}
                          aria-label={collapsed ? 'فتح الوحدة' : 'طي الوحدة'}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                        >
                          {collapsed ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronUp className="h-4 w-4" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#0F766E]/10 px-2 py-0.5 text-xs font-bold text-[#0F766E] tabular-nums dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                              الوحدة {uIdx + 1}
                            </span>
                            <span className="text-xs font-medium text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                              {unitMastered} / {unitLessons.length} دروس
                            </span>
                          </div>
                          <h2
                            dir="auto"
                            className="mt-1 text-base font-bold text-[#111827] dark:text-[#F3F4F6]"
                          >
                            {unit.title}
                          </h2>
                          {unit.description && (
                            <p
                              dir="auto"
                              className="mt-0.5 text-xs text-[#6B7280] dark:text-[#9CA3AF]"
                            >
                              {unit.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Unit Controls */}
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={uIdx === 0}
                          onClick={() => handleMoveUnit(uIdx, -1)}
                          aria-label="تحريك الوحدة لأعلى"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] disabled:opacity-35 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={uIdx === units.length - 1}
                          onClick={() => handleMoveUnit(uIdx, 1)}
                          aria-label="تحريك الوحدة لأسفل"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] disabled:opacity-35 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUnitModal(unit)}
                          aria-label="تعديل الوحدة"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ kind: 'unit', item: unit })
                          }
                          aria-label="حذف الوحدة"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-rose-600 dark:border-[#262B38] dark:bg-[#12151C] dark:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAiModalMode('single_lesson');
                            setAiTargetUnitId(unit.clientId);
                            setAiModalOpen(true);
                          }}
                          title="توليد درس بالـ AI داخل هذه الوحدة"
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#0F766E]/40 bg-white px-2.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#12151C] dark:text-[#14B8A6]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">درس AI</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateLessonModal(unit.clientId)}
                          className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#0F766E] px-3 text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                        >
                          <Plus className="h-4 w-4" />
                          <span>+ درس جديد</span>
                        </button>
                      </div>
                    </div>

                    {/* Lessons List inside Unit */}
                    {!collapsed && (
                      <div className="divide-y divide-[#E5E7EB] dark:divide-[#262B38]">
                        {unitLessons.length === 0 ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                            <span>لا توجد دروس داخل هذه الوحدة بعد.</span>
                            <button
                              type="button"
                              onClick={() => openCreateLessonModal(unit.clientId)}
                              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/5 px-3 font-bold text-[#0F766E] dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
                            >
                              <Plus className="h-4 w-4" />
                              <span>أضف أول درس</span>
                            </button>
                          </div>
                        ) : (
                          unitLessons.map((lesson, lIdx) => {
                            const statusMeta =
                              LESSON_STATUS_META[lesson.studyStatus] ??
                              LESSON_STATUS_META.not_started;

                            return (
                              <div
                                key={lesson.clientId}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[#F9FAFB] dark:hover:bg-[#1A1E28]/60"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-xs font-bold text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                                      {lIdx + 1}.
                                    </span>
                                    <Link
                                      href={`/courses/${effectiveCourse.clientId}/lessons/${lesson.clientId}`}
                                      dir="auto"
                                      className="text-sm font-bold text-[#111827] hover:text-[#0F766E] dark:text-[#F3F4F6] dark:hover:text-[#14B8A6]"
                                    >
                                      {lesson.title}
                                    </Link>
                                    <span
                                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeClass}`}
                                    >
                                      {statusMeta.label}
                                    </span>
                                  </div>

                                  {lesson.summary && (
                                    <p
                                      dir="auto"
                                      className="mt-1 line-clamp-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]"
                                    >
                                      {lesson.summary}
                                    </p>
                                  )}

                                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                                    {(lesson.extractedFormulas?.length ?? 0) >
                                      0 && (
                                      <span className="inline-flex items-center gap-1">
                                        <Sigma className="h-3 w-3 text-[#0F766E] dark:text-[#14B8A6]" />
                                        {lesson.extractedFormulas.length} معادلة
                                      </span>
                                    )}
                                    {(lesson.quiz?.length ?? 0) > 0 && (
                                      <span className="inline-flex items-center gap-1">
                                        <HelpCircle className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                                        {lesson.quiz.length} سؤال اختبار
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={lIdx === 0}
                                    onClick={() =>
                                      handleMoveLesson(unitLessons, lIdx, -1)
                                    }
                                    aria-label="تحريك الدرس لأعلى"
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-30 dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={lIdx === unitLessons.length - 1}
                                    onClick={() =>
                                      handleMoveLesson(unitLessons, lIdx, 1)
                                    }
                                    aria-label="تحريك الدرس لأسفل"
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#4B5563] hover:bg-[#F3F4F6] disabled:opacity-30 dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]"
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </button>
                                  <Link
                                    href={`/courses/${effectiveCourse.clientId}/lessons/${lesson.clientId}`}
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#0F766E] hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#14B8A6]"
                                  >
                                    <BookOpen className="h-4 w-4" />
                                    <span>فتح</span>
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: 'lesson',
                                        item: lesson,
                                      })
                                    }
                                    aria-label="حذف الدرس"
                                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </section>
                );
              })}

              {/* Fallback section for any lessons not linked to an active unit */}
              {lessonsByUnit.orphans.length > 0 && (
                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
                  <h3 className="mb-2 text-sm font-bold text-[#374151] dark:text-[#D1D5DB]">
                    دروس إضافية
                  </h3>
                  <div className="space-y-2">
                    {lessonsByUnit.orphans.map((lesson) => (
                      <Link
                        key={lesson.clientId}
                        href={`/courses/${effectiveCourse.clientId}/lessons/${lesson.clientId}`}
                        className="flex min-h-11 items-center justify-between rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm font-semibold text-[#111827] hover:border-[#0F766E]/40 dark:border-[#262B38] dark:text-[#F3F4F6]"
                      >
                        <span dir="auto">{lesson.title}</span>
                        <BookOpen className="h-4 w-4 text-[#0F766E]" />
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Formula Sheet */}
      {activeTab === 'formulas' && (
        <FormulaSheetTab
          course={effectiveCourse}
          units={units}
          lessons={lessons}
        />
      )}

      {/* Tab 3: Linked Research Reports */}
      {activeTab === 'reports' && (
        <div className="space-y-3">
          {linkedReportEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-10 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
              <FileText className="mx-auto mb-2.5 h-8 w-8 text-[#0F766E]/60 dark:text-[#14B8A6]/60" />
              <p className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                لا توجد تقارير أبحاث مرتبطة بهذا الكورس بعد
              </p>
              <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                افتح أي درس ثم اضغط على «ربط بتقرير بحثي» لربط أبحاثك العملية بالمنهج.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {linkedReportEntries.map(({ report, linkedLessons }) => {
                const stMeta = REPORT_STATUS_META[report.status];
                return (
                  <article
                    key={report.clientId}
                    className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${stMeta?.badgeClass ?? ''}`}
                      >
                        {stMeta?.label ?? report.status}
                      </span>
                      <span className="text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                        مرتبط بـ {linkedLessons.length} درس
                      </span>
                    </div>

                    <Link
                      href={`/reports/${report.clientId}`}
                      dir="auto"
                      className="text-base font-bold text-[#111827] hover:text-[#0F766E] dark:text-[#F3F4F6] dark:hover:text-[#14B8A6]"
                    >
                      {report.title}
                    </Link>

                    {report.summary && (
                      <p
                        dir="auto"
                        className="mt-1.5 line-clamp-2 text-xs text-[#6B7280] dark:text-[#9CA3AF]"
                      >
                        {report.summary}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {linkedLessons.map((l) => (
                        <Link
                          key={l.clientId}
                          href={`/courses/${effectiveCourse.clientId}/lessons/${l.clientId}`}
                          className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[11px] font-semibold text-[#0F766E] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#14B8A6]"
                        >
                          {l.title}
                        </Link>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Unit Modal */}
      <BottomSheet
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={editingUnit ? 'تعديل الوحدة' : 'إضافة وحدة جديدة'}
        badge={effectiveCourse.title}
      >
        <form onSubmit={handleSaveUnit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="unit-title-input" className="block text-sm font-semibold">
              عنوان الوحدة *
            </label>
            <input
              id="unit-title-input"
              type="text"
              required
              value={unitTitle}
              onChange={(e) => setUnitTitle(e.target.value)}
              placeholder="مثال: سلوك التكاليف ونقطة التعادل"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="unit-desc-input" className="block text-sm font-semibold">
              وصف مختصر (اختياري)
            </label>
            <textarea
              id="unit-desc-input"
              rows={2}
              value={unitDescription}
              onChange={(e) => setUnitDescription(e.target.value)}
              placeholder="أهم النقاط التي تغطيها الوحدة..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setUnitModalOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={savingUnit}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {savingUnit ? 'جارٍ الحفظ...' : editingUnit ? 'حفظ' : 'إضافة الوحدة'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Create Lesson Modal */}
      <BottomSheet
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        title="إضافة درس جديد"
      >
        <form onSubmit={handleCreateLesson} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="lesson-title-input" className="block text-sm font-semibold">
              عنوان الدرس *
            </label>
            <input
              id="lesson-title-input"
              type="text"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="مثال: حساب هامش المساهمة ونقطة التعادل"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lesson-summary-input" className="block text-sm font-semibold">
              ملخص سريع (اختياري)
            </label>
            <textarea
              id="lesson-summary-input"
              rows={2}
              value={lessonSummary}
              onChange={(e) => setLessonSummary(e.target.value)}
              placeholder="ملخص ما ستتعلمه أو تشرحه في هذا الدرس..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lesson-status-select" className="block text-sm font-semibold">
              حالة الدرس المبدئية
            </label>
            <select
              id="lesson-status-select"
              value={lessonStatus}
              onChange={(e) =>
                setLessonStatus(e.target.value as LessonStudyStatus)
              }
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <option value="not_started">لم يبدأ</option>
              <option value="studying">بذاكره</option>
              <option value="mastered">أتقنته ✓</option>
              <option value="ready_to_film">جاهز للشرح</option>
              <option value="filmed">تم التصوير 🎬</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setLessonModalOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={creatingLesson}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {creatingLesson ? 'جارٍ الإنشاء...' : 'إنشاء وفتح الدرس'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Edit Course Quick Modal */}
      <BottomSheet
        open={editCourseOpen}
        onClose={() => setEditCourseOpen(false)}
        title="تعديل تفاصيل الكورس"
      >
        <form onSubmit={handleSaveCourseQuickEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-course-title" className="block text-sm font-semibold">
              عنوان الكورس *
            </label>
            <input
              id="edit-course-title"
              type="text"
              required
              value={editCourseTitle}
              onChange={(e) => setEditCourseTitle(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="edit-course-desc" className="block text-sm font-semibold">
              الوصف
            </label>
            <textarea
              id="edit-course-desc"
              rows={3}
              value={editCourseDesc}
              onChange={(e) => setEditCourseDesc(e.target.value)}
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditCourseOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={savingCourse}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              حفظ
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Confirmation Modal */}
      <BottomSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget?.kind === 'unit' ? 'حذف الوحدة' : 'حذف الدرس'}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
            هل تريد حذف{' '}
            <strong className="text-[#111827] dark:text-[#F3F4F6]">
              «{deleteTarget?.item.title}»
            </strong>
            ؟
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              تراجع
            </button>
            <button
              type="button"
              disabled={deletingTarget}
              onClick={handleConfirmDelete}
              className="min-h-11 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deletingTarget ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
            </button>
          </div>
        </div>
      </BottomSheet>

      <AiCourseStudioModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        userId={activeUserId}
        initialMode={aiModalMode}
        courses={[effectiveCourse]}
        units={units}
        existingLessonsCountByUnit={Object.fromEntries(
          Array.from(lessonsByUnit.map.entries()).map(([uid, arr]) => [
            uid,
            arr.length,
          ])
        )}
        defaultCourse={effectiveCourse}
        defaultUnitClientId={aiTargetUnitId}
      />
    </div>
  );
}
