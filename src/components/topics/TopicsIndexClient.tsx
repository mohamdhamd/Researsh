'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  BookMarked,
  BookOpen,
  ClipboardPaste,
  Edit3,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { AiTopicStudioModal } from '@/components/topics/AiTopicStudioModal';
import { isStudyTopicArchived } from '@/lib/archive';
import {
  createStudyTopicLocalFirst,
  hydrateStudyTopicsWorkspaceIntoDexie,
  patchStudyTopicLocalFirst,
  softDeleteStudyTopicLocalFirst,
  useLiveUserStudyTopicsWorkspace,
} from '@/lib/offline/topics-repository';
import {
  STUDY_TOPIC_ACCENT_COLORS,
  STUDY_TOPIC_CATEGORIES,
} from '@/lib/topics/topic-constants';
import type { StudySectionItem, StudyTopicItem } from '@/types';

export interface TopicsIndexClientProps {
  userId: string;
  initialTopics: StudyTopicItem[];
  initialSections: StudySectionItem[];
  dbError: string | null;
}

export function TopicsIndexClient({
  userId,
  initialTopics,
  initialSections,
  dbError,
}: TopicsIndexClientProps) {
  const { user, showToast } = useAppContext();
  const activeUserId = user?.id || userId;

  useEffect(() => {
    if (
      activeUserId &&
      (initialTopics.length > 0 || initialSections.length > 0)
    ) {
      void hydrateStudyTopicsWorkspaceIntoDexie(
        activeUserId,
        initialTopics,
        initialSections
      );
    }
  }, [activeUserId, initialTopics, initialSections]);

  const { topics, sections } = useLiveUserStudyTopicsWorkspace(
    activeUserId,
    initialTopics,
    initialSections
  );

  const [archiveView, setArchiveView] = useState<'active' | 'archive'>('active');
  const [selectedCategory, setSelectedCategory] = useState<string>('الكل');
  const [searchQuery, setSearchQuery] = useState('');

  // AI Studio modal
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialTab, setAiInitialTab] = useState<'prompt' | 'paste'>('prompt');

  // Manual Create / Edit Topic modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<StudyTopicItem | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(STUDY_TOPIC_CATEGORIES[0]);
  const [accentColor, setAccentColor] = useState<string>(
    STUDY_TOPIC_ACCENT_COLORS[0].hex
  );
  const [tagsText, setTagsText] = useState('');
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<StudyTopicItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const allCategories = useMemo(() => {
    const set = new Set<string>(STUDY_TOPIC_CATEGORIES);
    for (const t of topics) {
      if (t.category?.trim()) set.add(t.category.trim());
    }
    return ['الكل', ...Array.from(set)];
  }, [topics]);

  const statsByTopic = useMemo(() => {
    const map = new Map<
      string,
      { total: number; understood: number; studying: number }
    >();
    for (const t of topics) {
      map.set(t.clientId, { total: 0, understood: 0, studying: 0 });
    }
    for (const s of sections) {
      const entry = map.get(s.topicClientId);
      if (!entry) continue;
      entry.total += 1;
      if (s.status === 'understood') entry.understood += 1;
      else if (s.status === 'studying') entry.studying += 1;
    }
    return map;
  }, [topics, sections]);

  const archiveCounts = useMemo(() => {
    let activeCount = 0;
    let archivedCount = 0;
    for (const t of topics) {
      if (isStudyTopicArchived(t, statsByTopic.get(t.clientId))) {
        archivedCount += 1;
      } else {
        activeCount += 1;
      }
    }
    return { activeCount, archivedCount };
  }, [topics, statsByTopic]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      const archived = isStudyTopicArchived(t, statsByTopic.get(t.clientId));
      if (archiveView === 'active' && archived) return false;
      if (archiveView === 'archive' && !archived) return false;
      if (selectedCategory !== 'الكل' && t.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [topics, statsByTopic, archiveView, selectedCategory, searchQuery]);

  async function handleToggleArchiveTopic(topic: StudyTopicItem) {
    if (!activeUserId) return;
    const currentlyArchived = isStudyTopicArchived(
      topic,
      statsByTopic.get(topic.clientId)
    );
    const nextArchived = !currentlyArchived;
    const updated = await patchStudyTopicLocalFirst({
      userId: activeUserId,
      clientId: topic.clientId,
      patch: { isArchived: nextArchived },
    });
    if (updated) {
      showToast(
        nextArchived
          ? 'تم نقل الموضوع إلى الأرشيف ✓'
          : 'تم إرجاع الموضوع لقائمة المذاكرة النشطة ✓',
        'success'
      );
    }
  }

  function openCreateManual() {
    setEditingTopic(null);
    setTitle('');
    setDescription('');
    setCategory(
      selectedCategory !== 'الكل' ? selectedCategory : STUDY_TOPIC_CATEGORIES[0]
    );
    setAccentColor(STUDY_TOPIC_ACCENT_COLORS[0].hex);
    setTagsText('');
    setFormOpen(true);
  }

  function openEditModal(topic: StudyTopicItem) {
    setEditingTopic(topic);
    setTitle(topic.title);
    setDescription(topic.description);
    setCategory(topic.category || STUDY_TOPIC_CATEGORIES[0]);
    setAccentColor(topic.accentColor || STUDY_TOPIC_ACCENT_COLORS[0].hex);
    setTagsText(topic.tags.join('، '));
    setFormOpen(true);
  }

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || saving) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      showToast('اكتب عنوانًا واضحًا للموضوع.', 'error');
      return;
    }
    const tags = tagsText
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editingTopic) {
        await patchStudyTopicLocalFirst({
          userId: activeUserId,
          clientId: editingTopic.clientId,
          patch: {
            title: cleanTitle,
            description: description.trim(),
            category,
            accentColor,
            tags,
          },
        });
        showToast('تم تحديث بيانات الموضوع ✓', 'success');
      } else {
        await createStudyTopicLocalFirst({
          userId: activeUserId,
          title: cleanTitle,
          description: description.trim(),
          category,
          accentColor,
          tags,
        });
        showToast('تم إنشاء موضوع المذاكرة ✓', 'success');
      }
      setFormOpen(false);
    } catch {
      showToast('تعذر حفظ الموضوع حاليًا.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!activeUserId || !deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await softDeleteStudyTopicLocalFirst({
        userId: activeUserId,
        clientId: deleteTarget.clientId,
      });
      showToast('تم حذف الموضوع.', 'info');
      setDeleteTarget(null);
    } catch {
      showToast('تعذر حذف الموضوع.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <BookMarked className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-[#111827] sm:text-xl dark:text-[#F3F4F6]">
              مواضيع المذاكرة السريعة
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280] sm:text-sm dark:text-[#9CA3AF]">
              مساحة منظمة لمذاكرة المواضيع الجانبية من Gemini: موضوع رئيسي وتحته أجزاء فرعية مركّزة تعمل 100% أوفلاين.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAiInitialTab('prompt');
              setAiOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>موضوع جديد من Gemini</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAiInitialTab('paste');
              setAiOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
          >
            <ClipboardPaste className="h-4 w-4 shrink-0" />
            <span>لصق رد Gemini مباشرة</span>
          </button>

          <button
            type="button"
            onClick={openCreateManual}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>يدوي</span>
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
        aria-label="المواضيع النشطة والأرشيف"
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
          <BookOpen className="h-4 w-4 shrink-0" />
          <span>بتذاكرها دلوقتي</span>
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

      {/* Search & Category Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#9CA3AF]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن موضوع مذاكرة أو وسم..."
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
                    : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Topic Cards Grid */}
      {filteredTopics.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <BookMarked className="mx-auto mb-3 h-10 w-10 text-[#0F766E]/70 dark:text-[#14B8A6]/70" />
          <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
            {topics.length === 0
              ? 'لا توجد مواضيع مذاكرة بعد'
              : searchQuery.trim() || selectedCategory !== 'الكل'
              ? 'لا توجد نتائج مطابقة للبحث'
              : archiveView === 'archive'
              ? 'أرشيف المواضيع فارغ حاليًا'
              : 'ممتاز! خلّصت كل مواضيعك النشطة'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6B7280] sm:text-sm dark:text-[#9CA3AF]">
            {topics.length === 0
              ? 'اكتب أي موضوع جانبي بتذاكره وخذ البرومبت لـ Gemini، أو انسخ أي رد من Gemini والصقه هنا مباشرة ليتقسّم تلقائيًا لأجزاء فرعية مرتبة.'
              : searchQuery.trim() || selectedCategory !== 'الكل'
              ? 'جرّب تغيير التصنيف أو مسح كلمات البحث.'
              : archiveView === 'archive'
              ? 'أي موضوع تخلّص كل أجزائه أو تضغط على زر الأرشفة هيتنقل هنا تلقائيًا للرجوع له وقت ما تحتاج.'
              : 'المواضيع اللي خلّصتها محفوظة في الأرشيف. ابدأ موضوع جديد مع Gemini أو راجع من الأرشيف.'}
          </p>
          {topics.length > 0 &&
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
          {topics.length === 0 && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiInitialTab('prompt');
                  setAiOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Sparkles className="h-4 w-4" />
                <span>ابدأ أول موضوع مع Gemini</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiInitialTab('paste');
                  setAiOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 px-4 text-sm font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:text-[#14B8A6]"
              >
                <ClipboardPaste className="h-4 w-4" />
                <span>الصق رد جاهز الآن</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredTopics.map((topic) => {
            const st = statsByTopic.get(topic.clientId) ?? {
              total: 0,
              understood: 0,
              studying: 0,
            };
            const pct =
              st.total > 0 ? Math.round((st.understood / st.total) * 100) : 0;

            return (
              <article
                key={topic.clientId}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs transition-shadow hover:shadow-md dark:border-[#262B38] dark:bg-[#12151C]"
              >
                <div
                  className="h-1.5 w-full"
                  style={{ backgroundColor: topic.accentColor || '#0F766E' }}
                />

                <div className="flex flex-1 flex-col p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-0.5 text-xs font-semibold text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                      {topic.category || 'عام'}
                    </span>
                    {topic.sourceAi && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                        <Sparkles className="h-3 w-3" />
                        {topic.sourceAi}
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/topics/${topic.clientId}`}
                    className="group block focus:outline-none"
                  >
                    <h2
                      dir="auto"
                      className="text-base font-bold leading-snug text-[#111827] transition-colors group-hover:text-[#0F766E] dark:text-[#F3F4F6] dark:group-hover:text-[#14B8A6]"
                    >
                      {topic.title}
                    </h2>
                  </Link>

                  {topic.description && (
                    <p
                      dir="auto"
                      className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]"
                    >
                      {topic.description}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#6B7280] tabular-nums dark:text-[#9CA3AF]">
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5" />
                      {st.total} أجزاء فرعية
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#374151] dark:text-[#D1D5DB]">
                        نسبة الإنجاز
                      </span>
                      <span className="font-bold text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                        {st.understood} / {st.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-[#1A1E28]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: topic.accentColor || '#0F766E',
                        }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[#E5E7EB] pt-3.5 dark:border-[#262B38]">
                    <Link
                      href={`/topics/${topic.clientId}`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-sm font-bold text-white transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <BookOpen className="h-4 w-4 shrink-0" />
                      <span>فتح للمذاكرة</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => void handleToggleArchiveTopic(topic)}
                      aria-label={
                        archiveView === 'archive'
                          ? `إرجاع موضوع ${topic.title} للمذاكرة`
                          : `أرشفة موضوع ${topic.title}`
                      }
                      title={
                        archiveView === 'archive'
                          ? 'إرجاع لقائمة المذاكرة'
                          : 'نقل للأرشيف'
                      }
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#0F766E] dark:border-[#262B38] dark:text-[#9CA3AF] dark:hover:text-[#14B8A6]"
                    >
                      {archiveView === 'archive' ? (
                        <ArchiveRestore className="h-4 w-4" />
                      ) : (
                        <Archive className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(topic)}
                      aria-label={`تعديل موضوع ${topic.title}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#4B5563] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF]"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(topic)}
                      aria-label={`حذف موضوع ${topic.title}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 hover:bg-rose-50 dark:border-[#262B38] dark:text-rose-400"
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

      {/* Manual Topic Modal */}
      <BottomSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingTopic ? 'تعديل موضوع المذاكرة' : 'إنشاء موضوع مذاكرة يدوي'}
      >
        <form onSubmit={handleSaveManual} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="st-title" className="block text-sm font-semibold">
              عنوان الموضوع *
            </label>
            <input
              id="st-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: أساسيات Git والعمل الجماعي"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="st-cat" className="block text-sm font-semibold">
              التصنيف
            </label>
            <select
              id="st-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            >
              {STUDY_TOPIC_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="st-desc" className="block text-sm font-semibold">
              وصف مختصر
            </label>
            <textarea
              id="st-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ماذا تريد أن تفهم وتتقن في هذا الموضوع؟"
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="st-tags" className="block text-sm font-semibold">
              وسوم (مفصولة بفاصلة)
            </label>
            <input
              id="st-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="برمجة، إكسيل، سريع"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-semibold">لون البطاقة</span>
            <div className="flex flex-wrap gap-2">
              {STUDY_TOPIC_ACCENT_COLORS.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => setAccentColor(sw.hex)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                    accentColor === sw.hex
                      ? 'border-[#111827] bg-[#F3F4F6] dark:border-white dark:bg-[#1A1E28]'
                      : 'border-[#E5E7EB] dark:border-[#262B38]'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {saving ? 'جارٍ الحفظ...' : editingTopic ? 'حفظ' : 'إنشاء'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Confirmation */}
      <BottomSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="تأكيد حذف موضوع المذاكرة"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#374151] dark:text-[#D1D5DB]">
            هل أنت متأكد من حذف{' '}
            <strong className="text-[#111827] dark:text-[#F3F4F6]">
              «{deleteTarget?.title}»
            </strong>
            ؟
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold dark:border-[#262B38]"
            >
              تراجع
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="min-h-11 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white disabled:opacity-60"
            >
              {deleting ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* AI Studio Modal */}
      <AiTopicStudioModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        userId={activeUserId}
        mode="generate_topic"
        initialTab={aiInitialTab}
      />
    </div>
  );
}
