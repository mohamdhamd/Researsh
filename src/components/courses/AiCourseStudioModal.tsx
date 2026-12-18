'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Copy,
  ExternalLink,
  FileJson,
  Film,
  HelpCircle,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Settings2,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { KatexDisplay } from '@/components/courses/KatexDisplay';
import {
  CHATBOT_PROVIDERS,
  type ChatbotProviderId,
  loadChatbotPreferences,
  resolveChatbotTarget,
  saveChatbotPreferences,
} from '@/lib/ai-prompt-template';
import { checkJournalBalance } from '@/lib/courses/course-constants';
import {
  appendLessonImportToExisting,
  convertLessonImportToPayload,
} from '@/lib/courses/course-converter';
import {
  type CourseAiImportMode,
  diagnoseAndParseCourseJson,
} from '@/lib/courses/course-json-doctor';
import {
  compileCourseMasterPrompt,
  COURSE_AI_MODE_META,
  COURSE_DETAIL_LEVELS,
  type CourseDetailLevelKey,
  type CoursePromptExtras,
  DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE,
  loadSavedCoursePrompt,
  resetSavedCoursePrompt,
  saveCoursePrompt,
} from '@/lib/courses/course-prompts';
import {
  readTextFileSafely,
  TEXT_FILE_INPUT_ACCEPT,
} from '@/lib/files/read-text-file';
import {
  createCourseLocalFirst,
  createCourseUnitLocalFirst,
  createLessonLocalFirst,
  patchLessonLocalFirst,
} from '@/lib/offline/courses-repository';
import { resolveInitialTipTapDoc } from '@/lib/tiptap-utils';
import type {
  CourseItem,
  CourseUnitItem,
  LessonItem,
} from '@/types';

export interface AiCourseStudioModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  initialMode: CourseAiImportMode;
  courses: CourseItem[];
  units?: CourseUnitItem[];
  existingLessonsCountByUnit?: Record<string, number>;
  defaultCourse?: CourseItem | null;
  defaultUnitClientId?: string;
  targetLesson?: LessonItem | null;
  onSaved?: () => void;
}

export function AiCourseStudioModal({
  open,
  onClose,
  userId,
  initialMode,
  courses,
  units = [],
  existingLessonsCountByUnit = {},
  defaultCourse = null,
  defaultUnitClientId = '',
  targetLesson = null,
  onSaved,
}: AiCourseStudioModalProps) {
  const router = useRouter();
  const { showToast } = useAppContext();

  const scriptFileRef = useRef<HTMLInputElement>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'prompt' | 'import'>('prompt');
  const [mode, setMode] = useState<CourseAiImportMode>(initialMode);

  // Prompt settings
  const [rawText, setRawText] = useState('');
  const [detailLevel, setDetailLevel] =
    useState<CourseDetailLevelKey>('youtube_deep');
  const [extras, setExtras] = useState<CoursePromptExtras>({
    includeQuiz: true,
    includeTeachingPrep: true,
    includePracticalExamples: true,
  });

  // Editable prompt template
  const [promptEditorOpen, setPromptEditorOpen] = useState(false);
  const [promptTemplate, setPromptTemplate] = useState(
    DEFAULT_COURSE_MASTER_PROMPT_TEMPLATE
  );
  const [isCustomPrompt, setIsCustomPrompt] = useState(false);

  // Chatbot preference
  const [chatbotId, setChatbotId] = useState<ChatbotProviderId>('gemini');
  const [customChatbotUrl, setCustomChatbotUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // JSON import & placement state
  const [rawJsonText, setRawJsonText] = useState('');
  const [targetCourseId, setTargetCourseId] = useState(
    defaultCourse?.clientId ?? ''
  );
  const [targetUnitId, setTargetUnitId] = useState(defaultUnitClientId);
  const [lessonApplyMode, setLessonApplyMode] = useState<'replace' | 'append'>(
    'replace'
  );
  const [saving, setSaving] = useState(false);

  // Hydrate modal defaults when opened
  useEffect(() => {
    if (!open) return;
    setStep('prompt');
    setMode(initialMode);
    setTargetCourseId(defaultCourse?.clientId || courses[0]?.clientId || '');
    setTargetUnitId(defaultUnitClientId || units[0]?.clientId || '');
    setLessonApplyMode(targetLesson ? 'replace' : 'replace');

    const chatPrefs = loadChatbotPreferences();
    setChatbotId(chatPrefs.providerId);
    setCustomChatbotUrl(chatPrefs.customUrl);

    const saved = loadSavedCoursePrompt(initialMode);
    setPromptTemplate(saved.template);
    setIsCustomPrompt(saved.isCustom);
    setPromptEditorOpen(false);
  }, [
    open,
    initialMode,
    defaultCourse?.clientId,
    defaultUnitClientId,
    courses,
    units,
    targetLesson,
  ]);

  // Reload saved template when user switches mode pill manually
  useEffect(() => {
    if (!open) return;
    const saved = loadSavedCoursePrompt(mode);
    setPromptTemplate(saved.template);
    setIsCustomPrompt(saved.isCustom);
  }, [mode, open]);

  // Prevent background scrolling while open
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const activeTargetCourse = useMemo(() => {
    if (defaultCourse) return defaultCourse;
    return courses.find((c) => c.clientId === targetCourseId) ?? null;
  }, [defaultCourse, courses, targetCourseId]);

  const activeTargetUnit = useMemo(() => {
    return units.find((u) => u.clientId === targetUnitId) ?? null;
  }, [units, targetUnitId]);

  const compiledPrompt = useMemo(
    () =>
      compileCourseMasterPrompt({
        template: promptTemplate,
        mode,
        courseTitle:
          mode === 'course_blueprint'
            ? 'كورس جديد'
            : activeTargetCourse?.title,
        unitTitle:
          targetLesson?.title
            ? `${activeTargetUnit?.title ?? ''} — ${targetLesson.title}`
            : activeTargetUnit?.title,
        detailLevel,
        extras,
        rawText,
      }),
    [
      promptTemplate,
      mode,
      activeTargetCourse?.title,
      activeTargetUnit?.title,
      targetLesson?.title,
      detailLevel,
      extras,
      rawText,
    ]
  );

  const doctor = useMemo(
    () => diagnoseAndParseCourseJson(rawJsonText, mode),
    [rawJsonText, mode]
  );

  // Aggregate summary stats for valid preview
  const previewStats = useMemo(() => {
    const p = doctor.parsed;
    if (!p) return null;

    let unitCount = 1;
    let lessonCount = 0;
    let formulaCount = 0;
    let journalCount = 0;
    let exampleCount = 0;
    let quizCount = 0;

    const countLesson = (
      blocks: Array<{ type: string }>,
      quiz: Array<unknown>
    ) => {
      lessonCount += 1;
      quizCount += quiz.length;
      for (const b of blocks) {
        if (b.type === 'formula') formulaCount += 1;
        else if (b.type === 'journalEntry') journalCount += 1;
        else if (b.type === 'workedExample') exampleCount += 1;
      }
    };

    if (p.mode === 'single_lesson') {
      countLesson(p.data.blocks, p.data.quiz);
    } else {
      unitCount = p.data.units.length;
      for (const u of p.data.units) {
        for (const l of u.lessons) {
          countLesson(l.blocks ?? [], l.quiz ?? []);
        }
      }
    }

    return {
      unitCount,
      lessonCount,
      formulaCount,
      journalCount,
      exampleCount,
      quizCount,
    };
  }, [doctor.parsed]);

  if (!open) return null;

  const chatbotTarget = resolveChatbotTarget(chatbotId, customChatbotUrl);

  function markCopied(key: string) {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  }

  async function copyAndOptionallyLaunch(
    text: string,
    key: string,
    launchChatbot: boolean
  ) {
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
      if (launchChatbot) {
        if (!chatbotTarget.url) {
          showToast(
            'أدخل رابط الشات بوت المخصص أولاً ثم أعد المحاولة.',
            'error'
          );
          return;
        }
        showToast(
          `تم النسخ! الصق في ${chatbotTarget.name} ثم ارجع بالـ JSON ✓`,
          'success'
        );
        window.open(chatbotTarget.url, '_blank', 'noopener,noreferrer');
      } else {
        showToast('تم النسخ إلى الحافظة بنجاح ✓', 'success');
      }
    } catch {
      showToast('تعذر النسخ التلقائي — حدد النص وانسخه يدويًا.', 'error');
    }
  }

  async function handleUploadScriptFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await readTextFileSafely(file);
      setRawText(res.text);
      showToast(
        `تم قراءة الملف (${res.wordCount.toLocaleString('en-US')} كلمة) ✓`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر قراءة الملف.',
        'error'
      );
    }
  }

  async function handleUploadJsonFile(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await readTextFileSafely(file);
      setRawJsonText(res.text);
      showToast(`تم تحميل محتوى ${res.fileName} للفحص ✓`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر قراءة الملف.',
        'error'
      );
    }
  }

  function handleApplyQuickFix() {
    if (!doctor.fixedJson) return;
    setRawJsonText(doctor.fixedJson);
    showToast('تم إصلاح التنسيق وعلامات LaTeX تلقائيًا ✓', 'success');
  }

  async function handleImportSave() {
    if (!userId || !doctor.parsed || saving) return;

    setSaving(true);
    try {
      const parsed = doctor.parsed;

      // Mode 1: Full Course Blueprint
      if (parsed.mode === 'course_blueprint') {
        const bp = parsed.data;
        const createdCourse = await createCourseLocalFirst({
          userId,
          title: bp.title,
          description: bp.description,
          category: bp.category,
          level: bp.level,
          tags: bp.tags,
          youtubeTarget: bp.youtubeTarget,
        });

        let uOrder = 0;
        for (const u of bp.units) {
          const createdUnit = await createCourseUnitLocalFirst({
            userId,
            courseClientId: createdCourse.clientId,
            title: u.unitTitle,
            description: u.unitDescription,
            orderIndex: uOrder,
          });
          uOrder += 1;

          let lOrder = 0;
          for (const l of u.lessons) {
            const payload = convertLessonImportToPayload(l);
            await createLessonLocalFirst({
              userId,
              courseClientId: createdCourse.clientId,
              unitClientId: createdUnit.clientId,
              title: payload.title,
              summary: payload.summary,
              orderIndex: lOrder,
              studyStatus: payload.studyStatus,
              contentJson: payload.contentJson,
              plainText: payload.plainText,
              quiz: payload.quiz,
              teachingPrep: payload.teachingPrep,
              references: payload.references,
              notes: payload.notes,
            });
            lOrder += 1;
          }
        }

        showToast(
          `تم إنشاء كورس «${createdCourse.title}» بكامل وحداته ودروسه ✓`,
          'success'
        );
        onSaved?.();
        onClose();
        router.push(`/courses/${createdCourse.clientId}`);
        return;
      }

      // Mode 2: Unit(s) + All Its Lessons inside target Course
      if (parsed.mode === 'unit_with_lessons') {
        const chosenCourseId = defaultCourse?.clientId || targetCourseId;
        if (!chosenCourseId) {
          showToast('اختر الكورس المستهدف أولاً.', 'error');
          setSaving(false);
          return;
        }

        let baseUnitOrder = defaultCourse ? units.length : 0;
        let totalLessonsAdded = 0;

        for (const u of parsed.data.units) {
          const createdUnit = await createCourseUnitLocalFirst({
            userId,
            courseClientId: chosenCourseId,
            title: u.unitTitle,
            description: u.unitDescription,
            orderIndex: baseUnitOrder,
          });
          baseUnitOrder += 1;

          let lOrder = 0;
          for (const l of u.lessons) {
            const payload = convertLessonImportToPayload(l);
            await createLessonLocalFirst({
              userId,
              courseClientId: chosenCourseId,
              unitClientId: createdUnit.clientId,
              title: payload.title,
              summary: payload.summary,
              orderIndex: lOrder,
              studyStatus: payload.studyStatus,
              contentJson: payload.contentJson,
              plainText: payload.plainText,
              quiz: payload.quiz,
              teachingPrep: payload.teachingPrep,
              references: payload.references,
              notes: payload.notes,
            });
            lOrder += 1;
            totalLessonsAdded += 1;
          }
        }

        showToast(
          `تمت إضافة ${parsed.data.units.length} وحدة و${totalLessonsAdded} درسًا بنجاح ✓`,
          'success'
        );
        onSaved?.();
        onClose();
        if (!defaultCourse) {
          router.push(`/courses/${chosenCourseId}`);
        }
        return;
      }

      // Mode 3: Single Lesson (update existing targetLesson OR create in target unit)
      const single = parsed.data;
      if (targetLesson) {
        if (lessonApplyMode === 'append') {
          const existingDoc = resolveInitialTipTapDoc(
            targetLesson.contentJson,
            targetLesson.plainText
          );
          const merged = appendLessonImportToExisting(
            existingDoc,
            targetLesson.references ?? [],
            targetLesson.notes ?? [],
            targetLesson.quiz ?? [],
            targetLesson.teachingPrep ?? {},
            single
          );
          await patchLessonLocalFirst({
            userId,
            clientId: targetLesson.clientId,
            patch: {
              contentJson: merged.contentJson,
              plainText: merged.plainText,
              extractedFormulas: merged.extractedFormulas,
              quiz: merged.quiz,
              teachingPrep: merged.teachingPrep,
              references: merged.references,
              notes: merged.notes,
            },
          });
          showToast('تم إلحاق المحتوى والمعادلات بالدرس ✓', 'success');
        } else {
          const converted = convertLessonImportToPayload(
            single,
            targetLesson.references ?? []
          );
          await patchLessonLocalFirst({
            userId,
            clientId: targetLesson.clientId,
            patch: {
              title: converted.title,
              summary: converted.summary,
              contentJson: converted.contentJson,
              plainText: converted.plainText,
              extractedFormulas: converted.extractedFormulas,
              quiz: converted.quiz,
              teachingPrep: converted.teachingPrep,
              references: converted.references,
              notes: converted.notes,
            },
          });
          showToast('تم تحديث محتوى الدرس بالكامل ✓', 'success');
        }

        onSaved?.();
        onClose();
        return;
      }

      const chosenCourseId = defaultCourse?.clientId || targetCourseId;
      let chosenUnitId = targetUnitId || units[0]?.clientId || '';
      if (!chosenCourseId) {
        showToast('اختر الكورس المستهدف أولاً.', 'error');
        setSaving(false);
        return;
      }

      if (!chosenUnitId) {
        const autoUnit = await createCourseUnitLocalFirst({
          userId,
          courseClientId: chosenCourseId,
          title: 'الوحدة الأولى',
          orderIndex: units.length,
        });
        chosenUnitId = autoUnit.clientId;
      }

      const converted = convertLessonImportToPayload(single);
      const nextOrder = existingLessonsCountByUnit[chosenUnitId] ?? 0;
      const createdLesson = await createLessonLocalFirst({
        userId,
        courseClientId: chosenCourseId,
        unitClientId: chosenUnitId,
        title: converted.title,
        summary: converted.summary,
        orderIndex: nextOrder,
        studyStatus: converted.studyStatus,
        contentJson: converted.contentJson,
        plainText: converted.plainText,
        quiz: converted.quiz,
        teachingPrep: converted.teachingPrep,
        references: converted.references,
        notes: converted.notes,
      });

      showToast(`تم إنشاء درس «${createdLesson.title}» وفتحه ✓`, 'success');
      onSaved?.();
      onClose();
      router.push(
        `/courses/${chosenCourseId}/lessons/${createdLesson.clientId}`
      );
    } catch {
      showToast('حدث خطأ أثناء حفظ بيانات الكورس/الدرس.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="استوديو الكورسات والدروس بالـ AI"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[#E5E7EB] bg-white text-[#111827] shadow-2xl sm:max-w-3xl sm:rounded-2xl dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {/* Top Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5 dark:border-[#262B38]">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                <Sparkles className="h-3.5 w-3.5" />
                استوديو الكورسات بالـ AI
              </span>
              {activeTargetCourse && mode !== 'course_blueprint' && (
                <span className="truncate rounded-full border border-[#E5E7EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563] dark:border-[#262B38] dark:text-[#9CA3AF]">
                  {activeTargetCourse.title}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-[#111827] sm:text-lg dark:text-[#F3F4F6]">
              {COURSE_AI_MODE_META[mode].label}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher + 2-Step Tabs */}
        <div className="space-y-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 sm:px-5 dark:border-[#262B38] dark:bg-[#1A1E28]/60">
          {!targetLesson && (
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  'unit_with_lessons',
                  'single_lesson',
                  'course_blueprint',
                ] as CourseAiImportMode[]
              ).map((mKey) => {
                const active = mode === mKey;
                return (
                  <button
                    key={mKey}
                    type="button"
                    onClick={() => setMode(mKey)}
                    className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                        : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                    }`}
                  >
                    {COURSE_AI_MODE_META[mKey].shortLabel}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStep('prompt')}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold sm:text-sm ${
                step === 'prompt'
                  ? 'border-[#0F766E] bg-white text-[#0F766E] shadow-xs dark:border-[#14B8A6] dark:bg-[#12151C] dark:text-[#14B8A6]'
                  : 'border-transparent text-[#6B7280] dark:text-[#9CA3AF]'
              }`}
            >
              <span>1. تجهيز ونسخ البرومبت</span>
            </button>
            <button
              type="button"
              onClick={() => setStep('import')}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold sm:text-sm ${
                step === 'import'
                  ? 'border-[#0F766E] bg-white text-[#0F766E] shadow-xs dark:border-[#14B8A6] dark:bg-[#12151C] dark:text-[#14B8A6]'
                  : 'border-transparent text-[#6B7280] dark:text-[#9CA3AF]'
              }`}
            >
              <span>2. لصق الـ JSON والاستيراد</span>
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {step === 'prompt' ? (
            <>
              <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]">
                {COURSE_AI_MODE_META[mode].description}
              </p>

              {/* Target Context Picker inside Step 1 when multiple courses/units exist */}
              {!targetLesson && mode !== 'course_blueprint' && courses.length > 0 && !defaultCourse && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="ai-course-select-step1"
                    className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
                  >
                    الكورس المستهدف
                  </label>
                  <select
                    id="ai-course-select-step1"
                    value={targetCourseId}
                    onChange={(e) => setTargetCourseId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                  >
                    {courses.map((c) => (
                      <option key={c.clientId} value={c.clientId}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Raw Notes / Script Input + File Picker */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="course-ai-raw-input"
                    className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
                  >
                    السكريبت أو المحاضرة أو موضوع الوحدة/الدرس
                  </label>

                  <input
                    ref={scriptFileRef}
                    type="file"
                    accept={TEXT_FILE_INPUT_ACCEPT}
                    onChange={handleUploadScriptFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => scriptFileRef.current?.click()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
                  >
                    <Upload className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>رفع ملف نصي (.txt / .md)</span>
                  </button>
                </div>

                <textarea
                  id="course-ai-raw-input"
                  rows={5}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="الصق سكريبت حلقة، ملخص محاضرة محاسبة، أو قائمة بعناوين الوحدة والأمثلة الرقمية المطلوب تحويلها..."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base leading-relaxed outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                />
              </div>

              {/* Depth + Extra Toggles */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  عمق الشرح المطلوب:
                </span>
                <div className="flex flex-wrap gap-2">
                  {COURSE_DETAIL_LEVELS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setDetailLevel(opt.key)}
                      className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold ${
                        detailLevel === opt.key
                          ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                          : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <span>أسئلة فهم (Quiz)</span>
                  <input
                    type="checkbox"
                    checked={extras.includeQuiz}
                    onChange={(e) =>
                      setExtras((prev) => ({
                        ...prev,
                        includeQuiz: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <span>تجهيز اليوتيوب (Prep)</span>
                  <input
                    type="checkbox"
                    checked={extras.includeTeachingPrep}
                    onChange={(e) =>
                      setExtras((prev) => ({
                        ...prev,
                        includeTeachingPrep: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>
                <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold dark:border-[#262B38] dark:bg-[#1A1E28]">
                  <span>أمثلة وقيود يومية</span>
                  <input
                    type="checkbox"
                    checked={extras.includePracticalExamples}
                    onChange={(e) =>
                      setExtras((prev) => ({
                        ...prev,
                        includePracticalExamples: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                </label>
              </div>

              {/* Editable Master Prompt Section */}
              <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]">
                <button
                  type="button"
                  onClick={() => setPromptEditorOpen((v) => !v)}
                  className="flex min-h-11 w-full items-center justify-between px-3.5 text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
                >
                  <span className="flex items-center gap-1.5">
                    <Settings2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>تعديل البرومبت الأساسي للوضع الحالي</span>
                    {isCustomPrompt && (
                      <span className="rounded-full bg-[#0F766E]/10 px-2 py-0.5 text-[10px] text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                        معدل
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      promptEditorOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {promptEditorOpen && (
                  <div className="space-y-2 border-t border-[#E5E7EB] p-3.5 dark:border-[#262B38]">
                    <p className="text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                      المتغيرات المدعومة: <code>{'{{COURSE_TITLE}}'}</code>،{' '}
                      <code>{'{{UNIT_TITLE}}'}</code>،{' '}
                      <code>{'{{DETAIL_LEVEL}}'}</code>،{' '}
                      <code>{'{{MODE_JSON_SCHEMA_EXAMPLE}}'}</code>،{' '}
                      <code>{'{{RAW_TEXT}}'}</code>
                    </p>
                    <textarea
                      rows={7}
                      value={promptTemplate}
                      onChange={(e) => {
                        setPromptTemplate(e.target.value);
                        setIsCustomPrompt(true);
                      }}
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white p-2.5 font-mono text-xs leading-relaxed outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const reset = resetSavedCoursePrompt(mode);
                          setPromptTemplate(reset);
                          setIsCustomPrompt(false);
                          showToast('تمت استعادة البرومبت الافتراضي.', 'info');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>استعادة الافتراضي</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveCoursePrompt(mode, promptTemplate);
                          showToast('تم حفظ نسختك من البرومبت ✓', 'success');
                        }}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>حفظ التعديل</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Chatbot Provider Selector */}
              <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
                <span className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]">
                  فتح الشات بوت المفضل بعد النسخ:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CHATBOT_PROVIDERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setChatbotId(p.id);
                        saveChatbotPreferences(p.id, customChatbotUrl);
                      }}
                      className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold ${
                        chatbotId === p.id
                          ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                          : 'border-[#E5E7EB] bg-white text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                {chatbotId === 'custom' && (
                  <input
                    type="url"
                    dir="ltr"
                    value={customChatbotUrl}
                    onChange={(e) => {
                      setCustomChatbotUrl(e.target.value);
                      saveChatbotPreferences('custom', e.target.value);
                    }}
                    placeholder="https://your-chatbot-url.example"
                    className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                  />
                )}
              </div>
            </>
          ) : (
            /* Step 2: Paste / Upload JSON + Smart Course JSON Doctor + Preview */
            <>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="course-ai-json-input"
                    className="flex items-center gap-1.5 text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
                  >
                    <FileJson className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>كود الـ JSON المستلم من الـ AI</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={jsonFileRef}
                      type="file"
                      accept={TEXT_FILE_INPUT_ACCEPT}
                      onChange={handleUploadJsonFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => jsonFileRef.current?.click()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
                    >
                      <Upload className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span>رفع ملف (.json / .txt)</span>
                    </button>
                    {rawJsonText && (
                      <button
                        type="button"
                        onClick={() => setRawJsonText('')}
                        aria-label="مسح حقل الـ JSON"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 hover:bg-rose-50 dark:border-[#262B38] dark:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="course-ai-json-input"
                  rows={7}
                  dir="ltr"
                  value={rawJsonText}
                  onChange={(e) => setRawJsonText(e.target.value)}
                  placeholder='{"unitTitle": "...", "lessons": [...]}'
                  className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 font-mono text-xs sm:text-sm outline-none focus:border-[#0F766E] focus:bg-white dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                />
              </div>

              {/* Applied Auto-Clean Badges */}
              {doctor.autoFixesApplied.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {doctor.autoFixesApplied.map((msg) => (
                    <span
                      key={msg}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {msg}
                    </span>
                  ))}
                </div>
              )}

              {/* Doctor Status: Fixable (Smart Quotes / Commas / LaTeX Backslashes) */}
              {doctor.status === 'fixable' && (
                <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
                  <div className="flex items-start gap-2">
                    <Wand2 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                        اكتشفنا أخطاء بسيطة قابلة للإصلاح الفوري
                      </h3>
                      <ul className="mt-1 list-disc space-y-0.5 ps-4 text-xs text-amber-900 dark:text-amber-200">
                        {doctor.autoFixesAvailable.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyQuickFix}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white hover:bg-amber-700"
                  >
                    <Wand2 className="h-4 w-4" />
                    <span>إصلاح تلقائي سريع</span>
                  </button>
                </div>
              )}

              {/* Doctor Status: Syntax / Schema Errors + Repair Prompt */}
              {(doctor.status === 'syntax_error' ||
                doctor.status === 'schema_error') && (
                <div className="space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800/60 dark:bg-rose-950/30">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-300" />
                    <div>
                      <h3 className="text-sm font-bold text-rose-950 dark:text-rose-100">
                        طبيب الـ JSON اكتشف مشاكل تحتاج تصليح:
                      </h3>
                      <p className="mt-0.5 text-xs text-rose-800 dark:text-rose-200">
                        انسخ برومبت التصليح بالأسفل وابعته للـ AI ليرجعلك الملف سليم في ثوانٍ.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {doctor.diagnostics.map((diag) => (
                      <div
                        key={diag.id}
                        className="rounded-lg border border-rose-200 bg-white/80 p-2.5 text-xs dark:border-rose-900/50 dark:bg-[#12151C]"
                      >
                        <div className="font-bold text-rose-800 dark:text-rose-200">
                          {diag.arabicTitle}
                        </div>
                        <p className="mt-0.5 text-[#374151] dark:text-[#D1D5DB]">
                          {diag.arabicDetail}
                        </p>
                      </div>
                    ))}
                  </div>

                  {doctor.snippetLines.length > 0 && (
                    <pre
                      dir="ltr"
                      className="overflow-x-auto rounded-lg border border-rose-200 bg-white p-2.5 font-mono text-[11px] dark:border-rose-900/50 dark:bg-[#12151C]"
                    >
                      {doctor.snippetLines.map((ln) => (
                        <div
                          key={ln.lineNumber}
                          className={
                            ln.isError
                              ? 'bg-rose-100 px-1 font-bold text-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'px-1 text-[#6B7280]'
                          }
                        >
                          {ln.lineNumber}: {ln.text}
                        </div>
                      ))}
                    </pre>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void copyAndOptionallyLaunch(
                          doctor.repairPrompt,
                          'repair',
                          false
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-bold text-rose-800 dark:border-rose-800 dark:bg-[#12151C] dark:text-rose-200"
                    >
                      {copiedKey === 'repair' ? (
                        <Check className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                      <span>نسخ برومبت التصليح</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void copyAndOptionallyLaunch(
                          doctor.repairPrompt,
                          'repair-launch',
                          true
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-700 px-4 text-xs font-bold text-white hover:bg-rose-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>نسخ وفتح في {chatbotTarget.name}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Accounting Sanity Check Warning (Unbalanced Journal Entries) */}
              {doctor.accountingWarnings.length > 0 && (
                <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                        فحص اتزان القيود المحاسبية
                      </h3>
                      {doctor.accountingWarnings.map((warn, idx) => (
                        <p
                          key={idx}
                          className="text-xs leading-relaxed text-amber-900 dark:text-amber-200"
                        >
                          {warn}
                        </p>
                      ))}
                    </div>
                  </div>
                  {doctor.balanceRepairPrompt && (
                    <button
                      type="button"
                      onClick={() =>
                        void copyAndOptionallyLaunch(
                          doctor.balanceRepairPrompt,
                          'balance',
                          true
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-3.5 text-xs font-bold text-amber-900 dark:border-amber-700 dark:bg-[#12151C] dark:text-amber-200"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>
                        نسخ برومبت إصلاح اتزان القيود وفتح {chatbotTarget.name}
                      </span>
                    </button>
                  )}
                </div>
              )}

              {/* Valid / Fixable Preview & Target Controls */}
              {doctor.parsed && previewStats && (
                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="h-5 w-5" />
                      جاهز للاستيراد والحفظ أوفلاين!
                    </span>
                  </div>

                  {/* Metrics Pills */}
                  <div className="flex flex-wrap gap-2 text-xs font-bold tabular-nums">
                    {previewStats.unitCount > 0 && mode !== 'single_lesson' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[#111827] shadow-2xs dark:bg-[#12151C] dark:text-[#F3F4F6]">
                        <Layers className="h-3.5 w-3.5 text-[#0F766E]" />
                        {previewStats.unitCount} وحدة
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[#111827] shadow-2xs dark:bg-[#12151C] dark:text-[#F3F4F6]">
                      <BookOpen className="h-3.5 w-3.5 text-[#0F766E]" />
                      {previewStats.lessonCount} درس
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[#111827] shadow-2xs dark:bg-[#12151C] dark:text-[#F3F4F6]">
                      <Sigma className="h-3.5 w-3.5 text-[#0F766E]" />
                      {previewStats.formulaCount} معادلة
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[#111827] shadow-2xs dark:bg-[#12151C] dark:text-[#F3F4F6]">
                      <Calculator className="h-3.5 w-3.5 text-amber-600" />
                      {previewStats.exampleCount} مثال محلول
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[#111827] shadow-2xs dark:bg-[#12151C] dark:text-[#F3F4F6]">
                      <HelpCircle className="h-3.5 w-3.5 text-purple-600" />
                      {previewStats.quizCount} سؤال
                    </span>
                  </div>

                  {/* Preview Sample Units/Lessons & First Formula */}
                  <div className="space-y-2.5">
                    {doctor.parsed.mode === 'single_lesson' ? (
                      <LessonPreviewCard lesson={doctor.parsed.data} />
                    ) : (
                      doctor.parsed.data.units.slice(0, 3).map((u, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-3 dark:border-[#262B38] dark:bg-[#12151C]"
                        >
                          <div className="text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                            الوحدة {idx + 1}: {u.unitTitle} ({u.lessons.length} دروس)
                          </div>
                          <ul className="mt-1.5 space-y-1 ps-4 list-disc text-xs text-[#374151] dark:text-[#D1D5DB]">
                            {u.lessons.slice(0, 4).map((l, lIdx) => (
                              <li key={lIdx}>{l.title}</li>
                            ))}
                            {u.lessons.length > 4 && (
                              <li className="text-[#6B7280]">
                                + {u.lessons.length - 4} دروس أخرى
                              </li>
                            )}
                          </ul>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Placement Pickers */}
                  {targetLesson && doctor.parsed.mode === 'single_lesson' && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setLessonApplyMode('replace')}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                          lessonApplyMode === 'replace'
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C]'
                        }`}
                      >
                        تعبئة / استبدال محتوى الدرس الحالي
                      </button>
                      <button
                        type="button"
                        onClick={() => setLessonApplyMode('append')}
                        className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                          lessonApplyMode === 'append'
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-white text-[#4B5563] dark:border-[#262B38] dark:bg-[#12151C]'
                        }`}
                      >
                        إلحاق البلوكات لنهاية الدرس
                      </button>
                    </div>
                  )}

                  {!targetLesson && mode === 'unit_with_lessons' && !defaultCourse && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="target-course-import"
                        className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
                      >
                        إضافة الوحدة إلى كورس:
                      </label>
                      <select
                        id="target-course-import"
                        value={targetCourseId}
                        onChange={(e) => setTargetCourseId(e.target.value)}
                        className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base outline-none dark:border-[#2E3545] dark:bg-[#12151C]"
                      >
                        {courses.map((c) => (
                          <option key={c.clientId} value={c.clientId}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!targetLesson && mode === 'single_lesson' && units.length > 0 && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="target-unit-import"
                        className="block text-xs font-bold text-[#374151] dark:text-[#D1D5DB]"
                      >
                        إضافة الدرس داخل وحدة:
                      </label>
                      <select
                        id="target-unit-import"
                        value={targetUnitId}
                        onChange={(e) => setTargetUnitId(e.target.value)}
                        className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base outline-none dark:border-[#2E3545] dark:bg-[#12151C]"
                      >
                        {units.map((u) => (
                          <option key={u.clientId} value={u.clientId}>
                            {u.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 sm:px-5 dark:border-[#262B38] dark:bg-[#1A1E28]">
          {step === 'prompt' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copyAndOptionallyLaunch(
                      compiledPrompt,
                      'prompt',
                      false
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-xs font-bold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                >
                  {copiedKey === 'prompt' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>نسخ البرومبت</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void copyAndOptionallyLaunch(
                      compiledPrompt,
                      'prompt-launch',
                      true
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>نسخ وفتح في {chatbotTarget.name}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setStep('import')}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/10 px-4 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
              >
                <span>التالي: لصق الـ JSON</span>
                <ChevronLeft className="h-4 w-4 ltr:rotate-180" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep('prompt')}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-[#374151] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]"
              >
                <span>رجوع للبرومبت</span>
              </button>

              <button
                type="button"
                disabled={!doctor.parsed || saving}
                onClick={handleImportSave}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>
                  {saving
                    ? 'جارٍ الحفظ أوفلاين...'
                    : mode === 'course_blueprint'
                    ? 'حفظ الكورس بالوحدات والدروس'
                    : mode === 'unit_with_lessons'
                    ? 'حفظ الوحدة ودروسها الآن'
                    : targetLesson
                    ? 'حفظ المحتوى في الدرس'
                    : 'حفظ الدرس وفتحه'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LessonPreviewCard({
  lesson,
}: {
  lesson: {
    title: string;
    summary?: string;
    blocks: Array<Record<string, unknown>>;
    teachingPrep?: { hook?: string };
  };
}) {
  const firstFormula = lesson.blocks.find((b) => b.type === 'formula') as
    | { nameAr?: string; latex?: string }
    | undefined;
  const firstJournal = lesson.blocks.find((b) => b.type === 'journalEntry') as
    | { title?: string; lines?: Array<{ account: string; debit: number; credit: number }> }
    | undefined;
  const balance =
    firstJournal?.lines ? checkJournalBalance(firstJournal.lines) : null;

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E5E7EB] bg-white p-3.5 dark:border-[#262B38] dark:bg-[#12151C]">
      <h4 dir="auto" className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
        {lesson.title}
      </h4>
      {lesson.summary && (
        <p dir="auto" className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
          {lesson.summary}
        </p>
      )}
      {lesson.teachingPrep?.hook && (
        <div className="flex items-start gap-1.5 rounded-lg bg-purple-50 px-2.5 py-2 text-xs text-purple-900 dark:bg-purple-950/30 dark:text-purple-200">
          <Film className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span dir="auto">
            <strong>Hook: </strong>
            {lesson.teachingPrep.hook}
          </span>
        </div>
      )}
      {firstFormula?.latex && (
        <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2 dark:border-[#262B38] dark:bg-[#1A1E28]">
          <div className="text-[11px] font-bold text-[#0F766E] dark:text-[#14B8A6]">
            {firstFormula.nameAr}
          </div>
          <KatexDisplay latex={String(firstFormula.latex)} />
        </div>
      )}
      {firstJournal && balance && (
        <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2 text-xs dark:border-[#262B38] dark:bg-[#1A1E28]">
          <span className="font-semibold">{firstJournal.title}</span>
          <span
            className={`font-bold ${
              balance.balanced ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            {balance.balanced ? 'قيد متزن ✓' : `فرق ${balance.diff}`}
          </span>
        </div>
      )}
    </div>
  );
}
