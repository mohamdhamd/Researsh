'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  BookOpen,
  Edit3,
  Film,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { AiCourseStudioModal } from '@/components/courses/AiCourseStudioModal';
import { isCourseArchived, MASTERED_LESSON_STATUSES } from '@/lib/archive';
import {
  COURSE_ACCENT_COLORS,
  COURSE_CATEGORIES,
  COURSE_LEVEL_META,
} from '@/lib/courses/course-constants';
import {
  createCourseLocalFirst,
  hydrateCoursesWorkspaceIntoDexie,
  patchCourseLocalFirst,
  softDeleteCourseLocalFirst,
  useLiveUserCoursesWorkspace,
} from '@/lib/offline/courses-repository';
import type {
  CourseItem,
  CourseLevel,
  CourseUnitItem,
  LessonItem,
} from '@/types';

export interface CoursesIndexClientProps {
  userId: string;
  initialCourses: CourseItem[];
  initialUnits: CourseUnitItem[];
  initialLessons: LessonItem[];
  dbError: string | null;
}

const MASTERED_STATUSES = MASTERED_LESSON_STATUSES;

export function CoursesIndexClient({
  userId,
  initialCourses,
  initialUnits,
  initialLessons,
  dbError,
}: CoursesIndexClientProps) {
  const { user, showToast } = useAppContext();
  const activeUserId = user?.id || userId;

  useEffect(() => {
    if (
      activeUserId &&
      (initialCourses.length > 0 ||
        initialUnits.length > 0 ||
        initialLessons.length > 0)
    ) {
      void hydrateCoursesWorkspaceIntoDexie(
        activeUserId,
        initialCourses,
        initialUnits,
        initialLessons
      );
    }
  }, [activeUserId, initialCourses, initialUnits, initialLessons]);

  const { courses, units, lessons } = useLiveUserCoursesWorkspace(
    activeUserId,
    initialCourses,
    initialUnits,
    initialLessons
  );

  const [archiveView, setArchiveView] = useState<'active' | 'archive'>('active');
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit Course Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CourseItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(COURSE_CATEGORIES[0]);
  const [level, setLevel] = useState<CourseLevel>('beginner');
  const [accentColor, setAccentColor] = useState<string>(
    COURSE_ACCENT_COLORS[0].hex
  );
  const [tagsText, setTagsText] = useState('');
  const [youtubeTarget, setYoutubeTarget] = useState(true);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [confirmDeleteCourse, setConfirmDeleteCourse] =
    useState<CourseItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // AI Course Studio Modal State
  const [aiStudioOpen, setAiStudioOpen] = useState(false);

  const allCategories = useMemo(() => {
    const set = new Set<string>(COURSE_CATEGORIES);
    for (const c of courses) {
      if (c.category?.trim()) set.add(c.category.trim());
    }
    return ['الكل', ...Array.from(set)];
  }, [courses]);

  const statsByCourse = useMemo(() => {
    const map = new Map<
      string,
      {
        unitCount: number;
        lessonCount: number;
        masteredCount: number;
        filmedCount: number;
        readyCount: number;
      }
    >();

    for (const c of courses) {
      map.set(c.clientId, {
        unitCount: 0,
        lessonCount: 0,
        masteredCount: 0,
        filmedCount: 0,
        readyCount: 0,
      });
    }

    for (const u of units) {
      const entry = map.get(u.courseClientId);
      if (entry) entry.unitCount += 1;
    }

    for (const l of lessons) {
      const entry = map.get(l.courseClientId);
      if (!entry) continue;
      entry.lessonCount += 1;
      if (MASTERED_STATUSES.has(l.studyStatus)) {
        entry.masteredCount += 1;
      }
      if (l.studyStatus === 'filmed') {
        entry.filmedCount += 1;
      } else if (l.studyStatus === 'ready_to_film') {
        entry.readyCount += 1;
      }
    }

    return map;
  }, [courses, units, lessons]);

  const archiveCounts = useMemo(() => {
    let activeCount = 0;
    let archivedCount = 0;
    for (const c of courses) {
      if (isCourseArchived(c, statsByCourse.get(c.clientId))) {
        archivedCount += 1;
      } else {
        activeCount += 1;
      }
    }
    return { activeCount, archivedCount };
  }, [courses, statsByCourse]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((c) => {
      const archived = isCourseArchived(c, statsByCourse.get(c.clientId));
      if (archiveView === 'active' && archived) return false;
      if (archiveView === 'archive' && !archived) return false;
      if (selectedCategory !== 'الكل' && c.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [courses, statsByCourse, archiveView, selectedCategory, searchQuery]);

  async function handleToggleArchiveCourse(course: CourseItem) {
    if (!activeUserId) return;
    const currentlyArchived = isCourseArchived(
      course,
      statsByCourse.get(course.clientId)
    );
    const nextArchived = !currentlyArchived;
    const updated = await patchCourseLocalFirst({
      userId: activeUserId,
      clientId: course.clientId,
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

  function openCreateModal() {
    setEditingCourse(null);
    setTitle('');
    setDescription('');
    setCategory(
      selectedCategory !== 'الكل' ? selectedCategory : COURSE_CATEGORIES[0]
    );
    setLevel('beginner');
    setAccentColor(COURSE_ACCENT_COLORS[0].hex);
    setTagsText('');
    setYoutubeTarget(true);
    setFormOpen(true);
  }

  function openEditModal(course: CourseItem) {
    setEditingCourse(course);
    setTitle(course.title);
    setDescription(course.description);
    setCategory(course.category || COURSE_CATEGORIES[0]);
    setLevel(course.level);
    setAccentColor(course.accentColor || COURSE_ACCENT_COLORS[0].hex);
    setTagsText(course.tags.join('، '));
    setYoutubeTarget(Boolean(course.youtubeTarget));
    setFormOpen(true);
  }

  async function handleSaveCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || saving) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      showToast('اكتب عنوانًا واضحًا للكورس (حرفان على الأقل).', 'error');
      return;
    }

    const parsedTags = tagsText
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editingCourse) {
        await patchCourseLocalFirst({
          userId: activeUserId,
          clientId: editingCourse.clientId,
          patch: {
            title: cleanTitle,
            description: description.trim(),
            category: category.trim() || 'عام',
            level,
            accentColor,
            tags: parsedTags,
            youtubeTarget,
          },
        });
        showToast('تم تحديث بيانات الكورس بنجاح ✓', 'success');
      } else {
        await createCourseLocalFirst({
          userId: activeUserId,
          title: cleanTitle,
          description: description.trim(),
          category: category.trim() || 'محاسبة مالية',
          level,
          accentColor,
          tags: parsedTags,
          youtubeTarget,
        });
        showToast('تم إنشاء الكورس وحفظه أوفلاين بنجاح ✓', 'success');
      }
      setFormOpen(false);
    } catch {
      showToast('تعذر حفظ الكورس حاليًا.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!activeUserId || !confirmDeleteCourse || deleting) return;
    setDeleting(true);
    try {
      await softDeleteCourseLocalFirst({
        userId: activeUserId,
        clientId: confirmDeleteCourse.clientId,
      });
      showToast('تم حذف الكورس.', 'info');
      setConfirmDeleteCourse(null);
    } catch {
      showToast('تعذر حذف الكورس.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[#111827] sm:text-xl dark:text-[#F3F4F6]">
              الكورسات والمناهج الدراسية
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280] sm:text-sm dark:text-[#9CA3AF]">
              نظّم رحلة إتقانك للمحاسبة والتحليل المالي وتجهيز دروس الشرح والتصوير — يعمل 100% أوفلاين.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiStudioOpen(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] transition-colors hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>إنشاء كورس بالـ AI</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>إنشاء كورس جديد</span>
          </button>
        </div>
      </div>

      {dbError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          {dbError}
        </div>
      )}

      {/* Active vs Archive Segmented Tabs */}
      <div
        role="tablist"
        aria-label="الكورسات النشطة والأرشيف"
        className="inline-flex w-full sm:w-auto rounded-2xl border border-[#E5E7EB] bg-[#F3F4F6] p-1 dark:border-[#262B38] dark:bg-[#1A1E28]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={archiveView === 'active'}
          onClick={() => setArchiveView('active')}
          className={`flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            archiveView === 'active'
              ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
              : 'text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
          }`}
        >
          <GraduationCap className="h-4 w-4 shrink-0" />
          <span>كورسات نشطة</span>
          <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-xs tabular-nums dark:bg-[#14B8A6]/15">
            {archiveCounts.activeCount}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={archiveView === 'archive'}
          onClick={() => setArchiveView('archive')}
          className={`flex min-h-11 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
            archiveView === 'archive'
              ? 'bg-white text-[#0F766E] shadow-xs dark:bg-[#12151C] dark:text-[#14B8A6]'
              : 'text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]'
          }`}
        >
          <Archive className="h-4 w-4 shrink-0" />
          <span>الأرشيف (المكتملة)</span>
          <span className="rounded-full bg-[#E5E7EB] px-2 py-0.5 text-xs tabular-nums text-[#374151] dark:bg-[#262B38] dark:text-[#D1D5DB]">
            {archiveCounts.archivedCount}
          </span>
        </button>
      </div>

      {/* Search + Category Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن كورس، تخصص، أو وسم..."
            className="min-h-11 w-full rounded-xl border border-[#E5E7EB] bg-white pe-4 ps-10 text-base text-[#111827] outline-none focus:border-[#0F766E] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6] dark:focus:border-[#14B8A6]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {allCategories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex min-h-11 items-center rounded-xl border px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Course Grid or Empty State */}
      {filteredCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <GraduationCap className="mx-auto mb-3 h-10 w-10 text-[#0F766E]/70 dark:text-[#14B8A6]/70" />
          <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
            {courses.length === 0
              ? 'لا توجد كورسات بعد'
              : searchQuery.trim() || selectedCategory !== 'الكل'
              ? 'لا توجد نتائج مطابقة للبحث'
              : archiveView === 'archive'
              ? 'أرشيف الكورسات فارغ حاليًا'
              : 'ممتاز! خلّصت كل كورساتك النشطة'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6B7280] sm:text-sm dark:text-[#9CA3AF]">
            {courses.length === 0
              ? 'ابدأ بإنشاء أول كورس لإضافة الوحدات والدروس التفاعلية بالمعادلات المحاسبية وقيود اليومية والأمثلة المحلولة.'
              : searchQuery.trim() || selectedCategory !== 'الكل'
              ? 'جرّب تغيير التصنيف أو مسح كلمات البحث.'
              : archiveView === 'archive'
              ? 'أي كورس تخلص كل دروسه أو تضغط على زر الأرشفة سينتقل هنا تلقائيًا للرجوع له في أي وقت.'
              : 'كل كورساتك المكتملة محفوظة بأمان في الأرشيف، وتقدر تبدأ كورس جديد أو تسترجع كورس للمراجعة.'}
          </p>
          {courses.length > 0 &&
            !searchQuery.trim() &&
            selectedCategory === 'الكل' &&
            archiveView === 'active' &&
            archiveCounts.archivedCount > 0 && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => setArchiveView('archive')}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  <Archive className="h-4 w-4" />
                  <span>فتح الأرشيف ({archiveCounts.archivedCount})</span>
                </button>
              </div>
            )}
          {courses.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-5 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <Plus className="h-4 w-4" />
              <span>إنشاء أول كورس</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => {
            const st = statsByCourse.get(course.clientId) ?? {
              unitCount: 0,
              lessonCount: 0,
              masteredCount: 0,
              filmedCount: 0,
              readyCount: 0,
            };
            const progressPct =
              st.lessonCount > 0
                ? Math.round((st.masteredCount / st.lessonCount) * 100)
                : 0;

            return (
              <article
                key={course.clientId}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs transition-shadow hover:shadow-md dark:border-[#262B38] dark:bg-[#12151C]"
              >
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: course.accentColor || '#0F766E' }}
                />

                <div className="flex flex-1 flex-col p-4">
                  {/* Top Badges */}
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-xs font-semibold text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                      {course.category || 'عام'}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                      {COURSE_LEVEL_META[course.level] ?? 'مبتدئ'}
                    </span>
                  </div>

                  {/* Title + Description */}
                  <Link
                    href={`/courses/${course.clientId}`}
                    className="group block focus:outline-none"
                  >
                    <h2
                      dir="auto"
                      className="text-base font-bold leading-snug text-[#111827] transition-colors group-hover:text-[#0F766E] dark:text-[#F3F4F6] dark:group-hover:text-[#14B8A6]"
                    >
                      {course.title}
                    </h2>
                  </Link>
                  {course.description && (
                    <p
                      dir="auto"
                      className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]"
                    >
                      {course.description}
                    </p>
                  )}

                  {/* Units & Lessons Counts + YouTube Filming Pill */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Layers className="h-3.5 w-3.5" />
                      {st.unitCount} وحدة
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <BookOpen className="h-3.5 w-3.5" />
                      {st.lessonCount} درس
                    </span>
                    {course.youtubeTarget && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800 tabular-nums dark:border-purple-900/50 dark:bg-purple-950/40 dark:text-purple-200">
                        <Film className="h-3 w-3" />
                        {st.filmedCount} / {st.lessonCount} اتصوّر
                      </span>
                    )}
                  </div>

                  {/* Mastery Progress Bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#374151] dark:text-[#D1D5DB]">
                        تقدم الإتقان
                      </span>
                      <span className="font-bold text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                        {st.masteredCount} / {st.lessonCount} درس ({progressPct}
                        %)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-[#1A1E28]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor: course.accentColor || '#0F766E',
                        }}
                      />
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="mt-auto flex items-center gap-2 border-t border-[#E5E7EB] pt-3.5 mt-4 dark:border-[#262B38]">
                    <Link
                      href={`/courses/${course.clientId}`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-sm font-bold text-white transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <BookOpen className="h-4 w-4 shrink-0" />
                      <span>متابعة الدراسة</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => void handleToggleArchiveCourse(course)}
                      aria-label={
                        archiveView === 'archive'
                          ? `إرجاع كورس ${course.title} للمذاكرة`
                          : `أرشفة كورس ${course.title}`
                      }
                      title={
                        archiveView === 'archive'
                          ? 'إرجاع لقائمة المذاكرة'
                          : 'نقل للأرشيف'
                      }
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#0F766E] dark:border-[#262B38] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28] dark:hover:text-[#14B8A6]"
                    >
                      {archiveView === 'archive' ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(course)}
                      aria-label={`تعديل كورس ${course.title}`}
                      title="تعديل بيانات الكورس"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#4B5563] transition-colors hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCourse(course)}
                      aria-label={`حذف كورس ${course.title}`}
                      title="حذف الكورس"
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50 dark:border-[#262B38] dark:text-rose-400 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Course Modal */}
      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCourse ? 'تعديل بيانات الكورس' : 'إنشاء كورس جديد'}
        badge="الكورسات"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="course-title-input"
              className="block text-sm font-semibold"
            >
              عنوان الكورس *
            </label>
            <input
              id="course-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: أساسيات محاسبة التكاليف والـ CVP"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="course-category-select"
                className="block text-sm font-semibold"
              >
                التصنيف
              </label>
              <select
                id="course-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                {COURSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="course-level-select"
                className="block text-sm font-semibold"
              >
                المستوى
              </label>
              <select
                id="course-level-select"
                value={level}
                onChange={(e) => setLevel(e.target.value as CourseLevel)}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              >
                <option value="beginner">مبتدئ</option>
                <option value="intermediate">متوسط</option>
                <option value="advanced">متقدم</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="course-desc-input"
              className="block text-sm font-semibold"
            >
              وصف مختصر للكورس
            </label>
            <textarea
              id="course-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="الهدف من الكورس أو المحاور الأساسية..."
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="course-tags-input"
              className="block text-sm font-semibold"
            >
              وسوم (مفصولة بفاصلة)
            </label>
            <input
              id="course-tags-input"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="محاسبة، تكاليف، يوتيوب"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-semibold">لون البطاقة</span>
            <div className="flex flex-wrap items-center gap-2">
              {COURSE_ACCENT_COLORS.map((swatch) => {
                const selected = accentColor === swatch.hex;
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setAccentColor(swatch.hex)}
                    aria-label={swatch.label}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                      selected
                        ? 'border-[#111827] bg-[#F3F4F6] dark:border-white dark:bg-[#1A1E28]'
                        : 'border-[#E5E7EB] dark:border-[#262B38]'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <span className="flex items-center gap-2 text-sm font-medium text-[#111827] dark:text-[#F3F4F6]">
              <Video className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <span>أخطط لشرح وتصوير هذا الكورس لليوتيوب</span>
            </span>
            <input
              type="checkbox"
              checked={youtubeTarget}
              onChange={(e) => setYoutubeTarget(e.target.checked)}
              className="h-5 w-5 rounded accent-[#0F766E]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-sm disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving
                ? 'جارٍ الحفظ...'
                : editingCourse
                ? 'حفظ التعديلات'
                : 'إنشاء الكورس'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Confirmation Modal */}
      <BottomSheet
        open={Boolean(confirmDeleteCourse)}
        onClose={() => setConfirmDeleteCourse(null)}
        title="تأكيد حذف الكورس"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#374151] dark:text-[#D1D5DB]">
            هل أنت متأكد من حذف الكورس{' '}
            <strong className="text-[#111827] dark:text-[#F3F4F6]">
              «{confirmDeleteCourse?.title}»
            </strong>
            ؟ يمكنك إنشاء كورس جديد في أي وقت.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteCourse(null)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold text-[#374151] dark:border-[#262B38] dark:text-[#D1D5DB]"
            >
              تراجع
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="min-h-11 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
            </button>
          </div>
        </div>
      </BottomSheet>

      <AiCourseStudioModal
        open={aiStudioOpen}
        onClose={() => setAiStudioOpen(false)}
        userId={activeUserId}
        initialMode="course_blueprint"
        courses={courses}
      />
    </div>
  );
}
