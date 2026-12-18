'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileDown,
  FileQuestion,
  FileText,
  Film,
  Highlighter,
  Layers,
  Link2,
  ListTree,
  Loader2,
  Maximize2,
  Plus,
  Save,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { FocusModeBackButton } from '@/components/FocusModeBackButton';
import {
  type CourseBlockKind,
  createLessonEditorExtensions,
} from '@/components/courses/blocks/course-extensions';
import { AiCourseStudioModal } from '@/components/courses/AiCourseStudioModal';
import { LessonQuizSection } from '@/components/courses/LessonQuizSection';
import { PrintableLessonPortal } from '@/components/courses/PrintableLessonPortal';
import { TeachingPrepCard } from '@/components/courses/TeachingPrepCard';
import { YoutubePresenterOverlay } from '@/components/courses/YoutubePresenterOverlay';
import { EditorToolbar } from '@/components/editor/EditorToolbar';
import {
  MobileSelectionDock,
  type SelectionSnapshot,
} from '@/components/editor/MobileSelectionDock';
import {
  AddNoteSheet,
  AttachReferenceSheet,
} from '@/components/editor/SelectionActionSheets';
import {
  HighlightsSummaryContent,
  NotesDrawerContent,
  ReferencesDrawerContent,
  TocListContent,
} from '@/components/editor/StudyDrawers';
import { useAudioPlayer } from '@/context/AudioPlayerContext';
import { isCourseArchived, MASTERED_LESSON_STATUSES } from '@/lib/archive';
import {
  LESSON_STATUS_META,
  LESSON_STATUS_ORDER,
} from '@/lib/courses/course-constants';
import {
  extractFormulasFromTipTapDoc,
  extractPlainTextFromLessonDoc,
} from '@/lib/courses/extract-formulas';
import {
  hydrateCoursesWorkspaceIntoDexie,
  patchCourseLocalFirst,
  patchLessonLocalFirst,
  useLiveSingleCourseBundle,
} from '@/lib/offline/courses-repository';
import { useLiveUserReports } from '@/lib/offline/repository';
import { REPORT_STATUS_META } from '@/lib/report-constants';
import {
  extractHighlightsSummary,
  extractTocHeadings,
  resolveInitialTipTapDoc,
  type TipTapNode,
} from '@/lib/tiptap-utils';
import type {
  CourseItem,
  CourseUnitItem,
  LessonItem,
  LessonStudyStatus,
  ReferenceType,
  ReportItem,
  ReportNoteItem,
  ReportReferenceItem,
} from '@/types';

type StudyToolTab = 'toc' | 'highlights' | 'notes' | 'references';

export function LessonWorkspaceClient({
  userId,
  courseId,
  lessonId,
  initialCourse,
  initialUnits,
  initialLessons,
  initialLesson,
  initialReports,
  dbError,
}: {
  userId: string;
  courseId: string;
  lessonId: string;
  initialCourse: CourseItem | null;
  initialUnits: CourseUnitItem[];
  initialLessons: LessonItem[];
  initialLesson: LessonItem | null;
  initialReports: ReportItem[];
  dbError: string | null;
}) {
  const pathname = usePathname();
  const { user, isOnline, showToast, focusMode, setFocusMode } = useAppContext();
  const audioPlayer = useAudioPlayer();
  const activeUserId = user?.id || userId;

  useEffect(() => {
    return () => {
      setFocusMode(false);
    };
  }, [setFocusMode]);

  // Resolve real IDs dynamically when opened from /courses/offline/lessons/offline App Shell
  const { resolvedCourseId, resolvedLessonId } = useMemo(() => {
    const segments = (pathname ?? '').split('/').filter(Boolean);
    return {
      resolvedCourseId:
        courseId === 'offline' && segments[1] ? segments[1] : courseId,
      resolvedLessonId:
        lessonId === 'offline' && segments[3] ? segments[3] : lessonId,
    };
  }, [courseId, lessonId, pathname]);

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
  const { reports: allUserReports } = useLiveUserReports(
    activeUserId,
    initialReports
  );

  const effectiveCourse =
    liveCourse !== undefined ? liveCourse : initialCourse;

  const effectiveLesson = useMemo(() => {
    const fromBundle = lessons.find(
      (l) => l.clientId === resolvedLessonId || l._id === resolvedLessonId
    );
    if (fromBundle) return fromBundle;
    if (
      initialLesson &&
      (initialLesson.clientId === resolvedLessonId ||
        initialLesson._id === resolvedLessonId)
    ) {
      return initialLesson;
    }
    return null;
  }, [lessons, resolvedLessonId, initialLesson]);

  // Flatten ordered units -> ordered lessons for Previous / Next navigation
  const orderedSyllabus = useMemo(() => {
    const unitOrder = new Map<string, number>();
    units.forEach((u, idx) => unitOrder.set(u.clientId, u.orderIndex ?? idx));
    const list = [...lessons].sort((a, b) => {
      const ua = unitOrder.get(a.unitClientId) ?? 9999;
      const ub = unitOrder.get(b.unitClientId) ?? 9999;
      if (ua !== ub) return ua - ub;
      return a.orderIndex - b.orderIndex || a.createdAt.localeCompare(b.createdAt);
    });
    const currentIndex = list.findIndex(
      (l) => l.clientId === effectiveLesson?.clientId
    );
    return {
      list,
      currentIndex,
      prevLesson: currentIndex > 0 ? list[currentIndex - 1] : null,
      nextLesson:
        currentIndex >= 0 && currentIndex < list.length - 1
          ? list[currentIndex + 1]
          : null,
    };
  }, [units, lessons, effectiveLesson?.clientId]);

  const currentUnit = useMemo(() => {
    if (!effectiveLesson) return null;
    return units.find((u) => u.clientId === effectiveLesson.unitClientId) ?? null;
  }, [units, effectiveLesson]);

  // Local editor UI state
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(effectiveLesson?.title ?? '');
  const [summary, setSummary] = useState(effectiveLesson?.summary ?? '');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [printing, setPrinting] = useState(false);

  // Selection & Drawers state
  const [selectionSnap, setSelectionSnap] = useState<SelectionSnapshot | null>(
    null
  );
  const [addNoteSheetSnap, setAddNoteSheetSnap] =
    useState<SelectionSnapshot | null>(null);
  const [attachRefSheetSnap, setAttachRefSheetSnap] =
    useState<SelectionSnapshot | null>(null);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [toolsDrawerOpen, setToolsDrawerOpen] = useState(false);
  const [activeToolTab, setActiveToolTab] = useState<StudyToolTab>('toc');
  const [syllabusDrawerOpen, setSyllabusDrawerOpen] = useState(false);

  // Link Research Reports Modal & Part 2 Modals
  const [linkReportOpen, setLinkReportOpen] = useState(false);
  const [reportSearch, setReportSearch] = useState('');
  const [aiLessonOpen, setAiLessonOpen] = useState(false);
  const [presenterOpen, setPresenterOpen] = useState(false);

  const editorContainerRef = useRef<HTMLDivElement>(null);

  const extensions = useMemo(
    () => createLessonEditorExtensions(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveLesson?.clientId]
  );

  const initialDoc = useMemo(
    () =>
      resolveInitialTipTapDoc(
        effectiveLesson?.contentJson ?? null,
        effectiveLesson?.plainText ?? ''
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectiveLesson?.clientId]
  );

  const [docSnapshot, setDocSnapshot] = useState<TipTapNode>(initialDoc);

  const modalBlockingSelection = Boolean(
    addNoteSheetSnap ||
      attachRefSheetSnap ||
      toolsDrawerOpen ||
      syllabusDrawerOpen ||
      linkReportOpen ||
      aiLessonOpen ||
      presenterOpen
  );

  const isEditingRef = useRef(isEditing);
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  const modalBlockingRef = useRef(modalBlockingSelection);
  useEffect(() => {
    modalBlockingRef.current = modalBlockingSelection;
  }, [modalBlockingSelection]);

  const editor = useEditor({
    extensions,
    content: initialDoc,
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'research-prose min-h-[300px]',
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      setDocSnapshot(activeEditor.getJSON() as TipTapNode);
      if (isEditingRef.current) {
        setHasUnsavedChanges(true);
      }
    },
    onSelectionUpdate: ({ editor: activeEditor }) => {
      if (!isEditingRef.current || modalBlockingRef.current) return;
      const { from, to, empty } = activeEditor.state.selection;
      if (empty || to <= from) {
        setSelectionSnap(null);
        return;
      }
      const text = activeEditor.state.doc.textBetween(from, to, ' ').trim();
      if (!text) {
        setSelectionSnap(null);
        return;
      }
      setSelectionSnap({ text, from, to });
    },
  });

  // Check ?edit=1 once on mount without requiring Suspense boundary
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('edit') === '1') {
      setIsEditing(true);
    }
  }, [resolvedLessonId]);

  // Keep form & doc synced with remote/Dexie updates when not mid-edit
  useEffect(() => {
    if (!effectiveLesson) return;
    if (!isEditing && !hasUnsavedChanges) {
      setTitle(effectiveLesson.title);
      setSummary(effectiveLesson.summary);
      const nextDoc = resolveInitialTipTapDoc(
        effectiveLesson.contentJson,
        effectiveLesson.plainText
      );
      setDocSnapshot(nextDoc);
      if (editor) {
        editor.commands.setContent(nextDoc);
      }
    }
  }, [effectiveLesson, isEditing, hasUnsavedChanges, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(isEditing);
    if (!isEditing) {
      setSelectionSnap(null);
    }
  }, [editor, isEditing]);

  // Native Read-Mode selection listener -> MobileSelectionDock
  useEffect(() => {
    if (!editor) return;

    const handleSelectionChange = () => {
      if (isEditingRef.current || modalBlockingRef.current) return;

      const domSelection = window.getSelection();
      if (
        !domSelection ||
        domSelection.rangeCount === 0 ||
        domSelection.isCollapsed
      ) {
        setSelectionSnap(null);
        return;
      }

      const container = editorContainerRef.current;
      if (!container) return;

      const range = domSelection.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) {
        return;
      }

      const selectedText = domSelection.toString().trim();
      if (!selectedText) {
        setSelectionSnap(null);
        return;
      }

      try {
        const rawStart = editor.view.posAtDOM(
          range.startContainer,
          range.startOffset
        );
        const rawEnd = editor.view.posAtDOM(
          range.endContainer,
          range.endOffset
        );
        const docMax = editor.state.doc.content.size;
        const from = Math.max(0, Math.min(docMax, Math.min(rawStart, rawEnd)));
        const to = Math.max(0, Math.min(docMax, Math.max(rawStart, rawEnd)));
        if (to > from) {
          setSelectionSnap({ text: selectedText, from, to });
        }
      } catch {
        setSelectionSnap({ text: selectedText, from: 0, to: 0 });
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [editor]);

  // Coordinate SelectionDock visibility with global AudioMiniPlayer
  useEffect(() => {
    const visible = Boolean(selectionSnap) && !modalBlockingSelection;
    audioPlayer.setSelectionDockVisible(visible);
    return () => {
      audioPlayer.setSelectionDockVisible(false);
    };
  }, [audioPlayer, modalBlockingSelection, selectionSnap]);

  // Scroll reading progress indicator
  useEffect(() => {
    const updateProgress = () => {
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 20) {
        setScrollProgress(0);
        return;
      }
      const pct = Math.min(
        100,
        Math.max(0, Math.round((window.scrollY / scrollable) * 100))
      );
      setScrollProgress(pct);
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, []);

  const persistLessonPatch = useCallback(
    async (
      patch: Parameters<typeof patchLessonLocalFirst>[0]['patch'],
      toastMsg?: string
    ): Promise<boolean> => {
      if (!activeUserId || !effectiveLesson) return false;
      try {
        const updated = await patchLessonLocalFirst({
          userId: activeUserId,
          clientId: effectiveLesson.clientId,
          patch,
        });
        if (!updated) {
          showToast('تعذر العثور على الدرس للحفظ.', 'error');
          return false;
        }
        if (toastMsg) {
          showToast(toastMsg, 'success');
        }
        return true;
      } catch {
        showToast('حدث خطأ أثناء حفظ تعديلات الدرس.', 'error');
        return false;
      }
    },
    [activeUserId, effectiveLesson, showToast]
  );

  async function handleSaveLesson(finishEditing = false) {
    if (!editor || !effectiveLesson || saving) return;
    if (title.trim().length < 2) {
      showToast('عنوان الدرس يجب أن لا يقل عن حرفين.', 'error');
      return;
    }

    const contentJson = editor.getJSON() as TipTapNode;
    const plainText = extractPlainTextFromLessonDoc(contentJson);
    const extractedFormulas = extractFormulasFromTipTapDoc(contentJson);
    setDocSnapshot(contentJson);

    setSaving(true);
    const ok = await persistLessonPatch(
      {
        title: title.trim(),
        summary: summary.trim(),
        contentJson,
        plainText,
        extractedFormulas,
      },
      finishEditing
        ? 'تم حفظ الدرس واستخراج المعادلات ✓'
        : 'تم حفظ التعديلات ✓'
    );
    setSaving(false);

    if (ok) {
      setHasUnsavedChanges(false);
      if (finishEditing) {
        setIsEditing(false);
      }
    }
  }

  function handleInsertCourseBlock(kind: CourseBlockKind) {
    if (!editor) return;
    if (!isEditing) {
      setIsEditing(true);
    }
    editor.chain().focus().insertContent({ type: kind }).run();
    setHasUnsavedChanges(true);
  }

  async function handleQuickStatusChange(nextStatus: LessonStudyStatus) {
    if (!effectiveLesson) return;
    const label = LESSON_STATUS_META[nextStatus]?.label ?? nextStatus;
    const ok = await persistLessonPatch({ studyStatus: nextStatus });
    if (!ok) return;

    if (activeUserId && effectiveCourse && lessons.length > 0) {
      const prevMastered = lessons.filter((l) =>
        MASTERED_LESSON_STATUSES.has(l.studyStatus)
      ).length;
      const wasArchived = isCourseArchived(effectiveCourse, {
        lessonCount: lessons.length,
        masteredCount: prevMastered,
      });
      const allMasteredNow = lessons.every((l) => {
        const status =
          l.clientId === effectiveLesson.clientId ? nextStatus : l.studyStatus;
        return MASTERED_LESSON_STATUSES.has(status);
      });

      if (allMasteredNow && !wasArchived) {
        await patchCourseLocalFirst({
          userId: activeUserId,
          clientId: effectiveCourse.clientId,
          patch: { isArchived: true },
        });
        showToast(
          '🎉 خلّصت كل دروس الكورس! تم نقل الكورس إلى الأرشيف ✓',
          'success'
        );
        return;
      }

      if (
        !allMasteredNow &&
        !MASTERED_LESSON_STATUSES.has(nextStatus) &&
        wasArchived
      ) {
        await patchCourseLocalFirst({
          userId: activeUserId,
          clientId: effectiveCourse.clientId,
          patch: { isArchived: false },
        });
        showToast(
          `تم تحديث الدرس إلى "${label}" وإرجاع الكورس لقائمة المذاكرة ✓`,
          'success'
        );
        return;
      }
    }

    showToast(`تم تحديث حالة الدرس إلى: ${label}`, 'success');
  }

  async function handleQuickHighlight(
    snap: SelectionSnapshot,
    color: string | null
  ) {
    if (!editor || !effectiveLesson) return;
    if (snap.to <= snap.from) {
      showToast('حدّد نصًا داخل متن الدرس للتمييز.', 'info');
      return;
    }

    const wasEditable = editor.isEditable;
    if (!wasEditable) editor.setEditable(true);

    const chain = editor
      .chain()
      .setTextSelection({ from: snap.from, to: snap.to });
    if (color) chain.setHighlight({ color }).run();
    else chain.unsetHighlight().run();

    const nextJson = editor.getJSON() as TipTapNode;
    const nextPlain = extractPlainTextFromLessonDoc(nextJson);
    setDocSnapshot(nextJson);

    if (!wasEditable) {
      editor.setEditable(false);
      window.getSelection()?.removeAllRanges();
      setSelectionSnap(null);
      await persistLessonPatch(
        { contentJson: nextJson, plainText: nextPlain },
        color ? 'تم تمييز النص وحفظه ✓' : 'تمت إزالة التمييز ✓'
      );
    } else {
      setHasUnsavedChanges(true);
      showToast(color ? 'تم تمييز النص.' : 'تمت إزالة التمييز.', 'success');
    }
  }

  async function handleCopyPlain(snap: SelectionSnapshot) {
    try {
      await navigator.clipboard.writeText(snap.text);
      showToast('تم نسخ النص المحدد.', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي للحافظة.', 'error');
    }
  }

  async function handleCopyForAI(snap: SelectionSnapshot) {
    const prompt = `سياق من درس: ${effectiveLesson?.title ?? ''}\nالنص المحدد:\n"${snap.text}"\n\nاشرحلي الجزء ده بأمثلة عملية:`;
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('تم النسخ جاهز للـ AI ✓', 'success');
    } catch {
      showToast('تعذر النسخ للحافظة.', 'error');
    }
  }

  async function handleSaveQuoteNote(payload: {
    quote: string;
    noteText: string;
    color: string;
  }) {
    if (!effectiveLesson) return;
    setSheetSaving(true);
    const now = new Date().toISOString();
    const newNote: ReportNoteItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `lnote-${Date.now()}`,
      quote: payload.quote,
      noteText: payload.noteText,
      color: payload.color,
      createdAt: now,
      updatedAt: now,
    };

    const ok = await persistLessonPatch(
      { notes: [newNote, ...(effectiveLesson.notes ?? [])] },
      'تمت إضافة الملاحظة ✓'
    );
    setSheetSaving(false);
    if (ok) {
      setAddNoteSheetSnap(null);
      setSelectionSnap(null);
      window.getSelection()?.removeAllRanges();
    }
  }

  async function applyReferenceAndPersist(
    snap: SelectionSnapshot,
    ref: ReportReferenceItem,
    nextRefs: ReportReferenceItem[]
  ) {
    if (!editor || !effectiveLesson) return;
    const wasEditable = editor.isEditable;
    if (!wasEditable) editor.setEditable(true);

    const href = ref.url || `#ref-${ref.id}`;
    if (snap.to > snap.from) {
      editor
        .chain()
        .setTextSelection({ from: snap.from, to: snap.to })
        .setLink({ href })
        .run();
    }

    const nextJson = editor.getJSON() as TipTapNode;
    const nextPlain = extractPlainTextFromLessonDoc(nextJson);
    setDocSnapshot(nextJson);

    if (!wasEditable) editor.setEditable(false);

    const ok = await persistLessonPatch(
      {
        references: nextRefs,
        contentJson: nextJson,
        plainText: nextPlain,
      },
      'تم ربط المصدر بالدرس ✓'
    );
    if (ok) {
      setAttachRefSheetSnap(null);
      setSelectionSnap(null);
      window.getSelection()?.removeAllRanges();
    }
  }

  async function handleSelectExistingRef(ref: ReportReferenceItem) {
    if (!attachRefSheetSnap || !effectiveLesson) return;
    setSheetSaving(true);
    await applyReferenceAndPersist(
      attachRefSheetSnap,
      ref,
      effectiveLesson.references ?? []
    );
    setSheetSaving(false);
  }

  async function handleCreateAndAttachRef(payload: {
    title: string;
    url: string;
    type: ReferenceType;
    summary: string;
  }) {
    if (!attachRefSheetSnap || !effectiveLesson) return;
    setSheetSaving(true);
    const newRef: ReportReferenceItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `lref-${Date.now()}`,
      title: payload.title,
      url: payload.url,
      type: payload.type,
      summary: payload.summary,
      createdAt: new Date().toISOString(),
    };
    await applyReferenceAndPersist(attachRefSheetSnap, newRef, [
      ...(effectiveLesson.references ?? []),
      newRef,
    ]);
    setSheetSaving(false);
  }

  function handleJumpToHeading(headingIndex: number) {
    const container = editorContainerRef.current;
    const prose = container?.querySelector('.ProseMirror');
    const headings = prose?.querySelectorAll('h1, h2, h3');
    const target = headings?.[headingIndex] as HTMLElement | undefined;
    if (target) {
      setToolsDrawerOpen(false);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleExportLessonPdf() {
    if (!effectiveLesson || !effectiveCourse) return;
    setPrinting(true);
    const cleanup = () => setPrinting(false);
    window.addEventListener('afterprint', cleanup, { once: true });
    const timer = window.setTimeout(cleanup, 60000);
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r))
      );
      window.print();
    } catch {
      window.clearTimeout(timer);
      setPrinting(false);
    }
  }

  function handleListenLesson() {
    if (!effectiveLesson) return;
    const speechBody =
      extractPlainTextFromLessonDoc(docSnapshot) ||
      effectiveLesson.plainText ||
      effectiveLesson.title;
    void audioPlayer.playSelection(
      `${effectiveLesson.title}.\n${speechBody}`,
      effectiveLesson.title
    );
  }

  const tocHeadings = useMemo(() => extractTocHeadings(docSnapshot), [docSnapshot]);
  const highlightsList = useMemo(
    () => extractHighlightsSummary(docSnapshot),
    [docSnapshot]
  );

  const linkedReportsList = useMemo(() => {
    const ids = new Set(effectiveLesson?.linkedReportClientIds ?? []);
    return allUserReports.filter((r) => ids.has(r.clientId));
  }, [allUserReports, effectiveLesson?.linkedReportClientIds]);

  const availableReportsToLink = useMemo(() => {
    const ids = new Set(effectiveLesson?.linkedReportClientIds ?? []);
    const q = reportSearch.trim().toLowerCase();
    return allUserReports.filter((r) => {
      if (ids.has(r.clientId)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q)
      );
    });
  }, [allUserReports, effectiveLesson?.linkedReportClientIds, reportSearch]);

  if ((liveCourse === undefined || !effectiveCourse) && !initialLesson) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
        <div className="h-80 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
      </div>
    );
  }

  if (!effectiveCourse || !effectiveLesson) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-[#111827] dark:text-[#F3F4F6]">
          الدرس غير متاح حاليًا
        </h1>
        <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          {dbError && isOnline
            ? dbError
            : 'ربما تم حذف الدرس أو لم تتم مزامنته على هذا الجهاز بعد.'}
        </p>
        <Link
          href={resolvedCourseId ? `/courses/${resolvedCourseId}` : '/courses'}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة للكورس</span>
        </Link>
      </div>
    );
  }

  return (
    <div
      className={
        focusMode
          ? 'mx-auto max-w-3xl pt-12 space-y-5 pb-16'
          : 'space-y-5 pb-20'
      }
    >
      {/* Top Scroll Progress Line */}
      <div className="fixed inset-x-0 top-0 z-40 h-1 bg-transparent">
        <div
          className="h-full bg-[#0F766E] transition-all duration-150 dark:bg-[#14B8A6]"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* Minimal Floating Back Button in Focus Reading Mode */}
      {focusMode && (
        <FocusModeBackButton
          onExit={() => setFocusMode(false)}
          label="رجوع من وضع القراءة والتركيز"
        />
      )}

      {/* Focused Clean Title Only when in Focus Mode */}
      {focusMode && (
        <header className="px-1">
          <h1
            dir="auto"
            className="text-2xl sm:text-3xl font-extrabold leading-snug text-[#111827] dark:text-[#F3F4F6]"
          >
            {effectiveLesson.title}
          </h1>
          {effectiveLesson.summary && (
            <p
              dir="auto"
              className="mt-2 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]"
            >
              {effectiveLesson.summary}
            </p>
          )}
        </header>
      )}

      {/* Lesson Header Card */}
      {!focusMode && (
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: effectiveCourse.accentColor || '#0F766E' }}
        />

        <div className="space-y-4 p-4 sm:p-5">
          {/* Breadcrumbs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              <Link
                href={`/courses/${effectiveCourse.clientId}`}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-[#374151] hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
              >
                <ArrowRight className="h-4 w-4 ltr:rotate-180" />
                <span>{effectiveCourse.title}</span>
              </Link>
              {currentUnit && (
                <>
                  <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                  <span className="rounded-lg bg-[#0F766E]/10 px-2.5 py-1 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                    {currentUnit.title}
                  </span>
                </>
              )}
            </div>

            {hasUnsavedChanges && (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                تعديلات غير محفوظة
              </span>
            )}
          </div>

          {/* Title & Summary */}
          {isEditing ? (
            <div className="space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                placeholder="عنوان الدرس..."
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base font-bold text-[#111827] outline-none focus:border-[#0F766E] sm:text-xl dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                placeholder="ملخص مختصر للدرس..."
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
              />
            </div>
          ) : (
            <div>
              <h1
                dir="auto"
                className="text-xl font-bold leading-snug text-[#111827] sm:text-2xl dark:text-[#F3F4F6]"
              >
                {effectiveLesson.title}
              </h1>
              {effectiveLesson.summary && (
                <p
                  dir="auto"
                  className="mt-1.5 text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]"
                >
                  {effectiveLesson.summary}
                </p>
              )}
            </div>
          )}

          {/* 5-State Study & Filming Status Selector */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
              حالة الدرس:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {LESSON_STATUS_ORDER.map((st) => {
                const meta = LESSON_STATUS_META[st];
                const active = effectiveLesson.studyStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleQuickStatusChange(st)}
                    className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold transition-all ${
                      active
                        ? `${meta.badgeClass} ring-2 ring-[#0F766E]/30 dark:ring-[#14B8A6]/30`
                        : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
            {isEditing ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveLesson(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>حفظ وإنهاء التعديل</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveLesson(false)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
                >
                  <Save className="h-4 w-4" />
                  <span>حفظ سريع</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setFocusMode(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/10 px-3.5 text-sm font-bold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
                >
                  <Maximize2 className="h-4 w-4 shrink-0" />
                  <span>وضع التركيز</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <Edit3 className="h-4 w-4" />
                  <span>تعديل الدرس</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setAiLessonOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>تعبئة / إضافة بالـ AI</span>
            </button>

            <button
              type="button"
              onClick={() => setPresenterOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-purple-300 bg-purple-50 px-3.5 text-xs font-bold text-purple-900 hover:bg-purple-100 dark:border-purple-800/60 dark:bg-purple-950/40 dark:text-purple-200"
            >
              <Film className="h-4 w-4 shrink-0" />
              <span>وضع الشرح والتصوير</span>
            </button>

            <button
              type="button"
              onClick={handleListenLesson}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <Volume2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>استماع</span>
            </button>

            <button
              type="button"
              onClick={handleExportLessonPdf}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <FileDown className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>تصدير PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveToolTab('toc');
                setToolsDrawerOpen(true);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <ListTree className="h-4 w-4" />
              <span>أدوات الدراسة</span>
            </button>

            <button
              type="button"
              onClick={() => setSyllabusDrawerOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <Layers className="h-4 w-4" />
              <span>فهرس الكورس</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Edit Mode Toolbar (with 4 Custom Accounting Blocks) */}
      {isEditing && !focusMode && (
        <div className="sticky top-2 z-30">
          <EditorToolbar
            editor={editor}
            onInsertCourseBlock={handleInsertCourseBlock}
          />
        </div>
      )}

      {/* TipTap Lesson Content */}
      <div
        ref={editorContainerRef}
        className={`rounded-2xl border bg-white shadow-xs transition-colors dark:bg-[#12151C] ${
          focusMode
            ? 'border-[#E5E7EB]/80 px-5 py-6 sm:px-10 sm:py-9 dark:border-[#262B38]/80'
            : isEditing
            ? 'border-[#0F766E]/50 p-4 ring-2 ring-[#0F766E]/10 sm:p-7 dark:border-[#14B8A6]/50 dark:ring-[#14B8A6]/10'
            : 'border-[#E5E7EB] p-4 sm:p-8 dark:border-[#262B38]'
        }`}
      >
        {!editor ? (
          <div className="animate-pulse space-y-3">
            <div className="h-6 w-2/3 rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
            <div className="h-4 w-full rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
            <div className="h-4 w-5/6 rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
          </div>
        ) : (
          <EditorContent editor={editor} />
        )}
      </div>

      {/* Mobile Selection Dock */}
      {!modalBlockingSelection && (
        <MobileSelectionDock
          selection={selectionSnap}
          isEditing={isEditing}
          editor={editor}
          onDismiss={() => {
            window.getSelection()?.removeAllRanges();
            setSelectionSnap(null);
          }}
          onCopyForAI={handleCopyForAI}
          onCopyPlain={handleCopyPlain}
          onAddNote={(snap) => setAddNoteSheetSnap(snap)}
          onAttachRef={(snap) => setAttachRefSheetSnap(snap)}
          onQuickHighlight={handleQuickHighlight}
          onListenSelection={(snap) =>
            void audioPlayer.playSelection(snap.text, effectiveLesson.title)
          }
        />
      )}

      {/* YouTube / Teaching Prep Cues */}
      {!focusMode && (
      <>
      <TeachingPrepCard
        prep={effectiveLesson.teachingPrep ?? {}}
        youtubeTarget={effectiveCourse.youtubeTarget}
        onSavePrep={async (nextPrep, msg) => {
          await persistLessonPatch({ teachingPrep: nextPrep }, msg);
        }}
      />

      {/* Interactive Lesson Quiz */}
      <LessonQuizSection
        quiz={effectiveLesson.quiz ?? []}
        onSaveQuiz={async (nextQuiz, msg) => {
          await persistLessonPatch({ quiz: nextQuiz }, msg || undefined);
        }}
      />

      {/* Linked Research Reports */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-[#0F766E] dark:text-[#14B8A6]" />
            <div>
              <h2 className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
                التقارير البحثية المرتبطة ({linkedReportsList.length})
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                اربط أي تقرير بحثي من مكتبتك كمرجع عملي لهذا الدرس.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setReportSearch('');
              setLinkReportOpen(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
          >
            <Plus className="h-4 w-4" />
            <span>ربط بتقرير بحثي</span>
          </button>
        </div>

        {linkedReportsList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] p-4 text-center text-xs text-[#6B7280] dark:border-[#2E3545] dark:text-[#9CA3AF]">
            لا توجد تقارير مرتبطة بهذا الدرس بعد.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {linkedReportsList.map((rep) => {
              const stMeta = REPORT_STATUS_META[rep.status];
              return (
                <div
                  key={rep.clientId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/reports/${rep.clientId}`}
                      dir="auto"
                      className="flex items-center gap-1.5 text-sm font-bold text-[#111827] hover:text-[#0F766E] dark:text-[#F3F4F6] dark:hover:text-[#14B8A6]"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span className="truncate">{rep.title}</span>
                    </Link>
                    {stMeta && (
                      <span className="mt-1 inline-block text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                        {stMeta.label}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (
                        effectiveLesson.linkedReportClientIds ?? []
                      ).filter((id) => id !== rep.clientId);
                      void persistLessonPatch(
                        { linkedReportClientIds: next },
                        'تم فك ربط التقرير.'
                      );
                    }}
                    aria-label="فك ربط التقرير"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </>
      )}

      {/* Sequential Footer: Previous | Course Syllabus | Next */}
      <nav
        aria-label="التنقل بين دروس الكورس"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs sm:p-4 dark:border-[#262B38] dark:bg-[#12151C]"
      >
        {orderedSyllabus.prevLesson ? (
          <Link
            href={`/courses/${effectiveCourse.clientId}/lessons/${orderedSyllabus.prevLesson.clientId}`}
            className="inline-flex min-h-12 flex-1 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-start text-xs font-bold text-[#111827] hover:border-[#0F766E]/40 sm:text-sm dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <ArrowRight className="h-4 w-4 shrink-0 ltr:rotate-180" />
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#6B7280] dark:text-[#9CA3AF]">
                الدرس السابق
              </div>
              <div dir="auto" className="truncate">
                {orderedSyllabus.prevLesson.title}
              </div>
            </div>
          </Link>
        ) : (
          <div className="flex-1" />
        )}

        {!focusMode && (
          <button
            type="button"
            onClick={() => setSyllabusDrawerOpen(true)}
            className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-4 text-xs font-bold text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
          >
            <BookOpen className="h-4 w-4" />
            <span>فهرس الكورس</span>
          </button>
        )}

        {orderedSyllabus.nextLesson ? (
          <Link
            href={`/courses/${effectiveCourse.clientId}/lessons/${orderedSyllabus.nextLesson.clientId}`}
            className="inline-flex min-h-12 flex-1 items-center justify-end gap-2 rounded-xl bg-[#0F766E] px-3.5 py-2 text-end text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] sm:text-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-medium opacity-85">
                الدرس التالي
              </div>
              <div dir="auto" className="truncate">
                {orderedSyllabus.nextLesson.title}
              </div>
            </div>
            <ArrowLeft className="h-4 w-4 shrink-0 ltr:rotate-180" />
          </Link>
        ) : (
          <Link
            href={`/courses/${effectiveCourse.clientId}`}
            className="inline-flex min-h-12 flex-1 items-center justify-end gap-2 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/10 px-3.5 py-2 text-xs font-bold text-[#0F766E] sm:text-sm dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
          >
            <span>إنهاء والعودة للكورس ✓</span>
          </Link>
        )}
      </nav>

      {/* Study Tools Drawer (Auto-TOC, Highlights, Notes, References) */}
      <BottomSheet
        open={toolsDrawerOpen}
        onClose={() => setToolsDrawerOpen(false)}
        title="أدوات مذاكرة الدرس"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'toc', label: 'الفهرس', icon: <ListTree className="h-4 w-4" /> },
                {
                  key: 'highlights',
                  label: `التمييزات (${highlightsList.length})`,
                  icon: <Highlighter className="h-4 w-4" />,
                },
                {
                  key: 'notes',
                  label: `الملاحظات (${effectiveLesson.notes?.length ?? 0})`,
                  icon: <StickyNote className="h-4 w-4" />,
                },
                {
                  key: 'references',
                  label: `المصادر (${effectiveLesson.references?.length ?? 0})`,
                  icon: <Bookmark className="h-4 w-4" />,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveToolTab(t.key)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  activeToolTab === t.key
                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {activeToolTab === 'toc' && (
            <TocListContent headings={tocHeadings} onJump={handleJumpToHeading} />
          )}
          {activeToolTab === 'highlights' && (
            <HighlightsSummaryContent highlights={highlightsList} />
          )}
          {activeToolTab === 'notes' && (
            <NotesDrawerContent
              notes={effectiveLesson.notes ?? []}
              onSaveList={async (nextNotes, msg) => {
                await persistLessonPatch({ notes: nextNotes }, msg);
              }}
            />
          )}
          {activeToolTab === 'references' && (
            <ReferencesDrawerContent
              references={effectiveLesson.references ?? []}
              onSaveList={async (nextRefs, msg) => {
                await persistLessonPatch({ references: nextRefs }, msg);
              }}
            />
          )}
        </div>
      </BottomSheet>

      {/* Course Syllabus Drawer */}
      <BottomSheet
        open={syllabusDrawerOpen}
        onClose={() => setSyllabusDrawerOpen(false)}
        title={`فهرس: ${effectiveCourse.title}`}
      >
        <div className="space-y-4">
          {units.map((u, uIdx) => {
            const unitLessons = orderedSyllabus.list.filter(
              (l) => l.unitClientId === u.clientId
            );
            return (
              <div key={u.clientId} className="space-y-1.5">
                <p className="text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                  الوحدة {uIdx + 1}: {u.title}
                </p>
                <div className="space-y-1">
                  {unitLessons.map((l) => {
                    const current = l.clientId === effectiveLesson.clientId;
                    const st =
                      LESSON_STATUS_META[l.studyStatus] ??
                      LESSON_STATUS_META.not_started;
                    return (
                      <Link
                        key={l.clientId}
                        href={`/courses/${effectiveCourse.clientId}/lessons/${l.clientId}`}
                        onClick={() => setSyllabusDrawerOpen(false)}
                        className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          current
                            ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                            : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#111827] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]'
                        }`}
                      >
                        <span dir="auto" className="truncate">
                          {l.title}
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${st.badgeClass}`}
                        >
                          {st.shortLabel}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </BottomSheet>

      {/* Link Research Report Picker */}
      <BottomSheet
        open={linkReportOpen}
        onClose={() => setLinkReportOpen(false)}
        title="ربط بتقرير بحثي من مكتبتك"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
            <input
              type="search"
              value={reportSearch}
              onChange={(e) => setReportSearch(e.target.value)}
              placeholder="ابحث باسم التقرير..."
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] pe-4 ps-10 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            />
          </div>

          {availableReportsToLink.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#6B7280] dark:text-[#9CA3AF]">
              لا توجد تقارير أخرى متاحة للربط.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {availableReportsToLink.map((rep) => (
                <button
                  key={rep.clientId}
                  type="button"
                  onClick={async () => {
                    const next = Array.from(
                      new Set([
                        ...(effectiveLesson.linkedReportClientIds ?? []),
                        rep.clientId,
                      ])
                    );
                    const ok = await persistLessonPatch(
                      { linkedReportClientIds: next },
                      'تم ربط التقرير بالدرس ✓'
                    );
                    if (ok) setLinkReportOpen(false);
                  }}
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2 text-start text-sm font-semibold text-[#111827] hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                >
                  <span dir="auto" className="truncate">
                    {rep.title}
                  </span>
                  <Plus className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                </button>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Selection Action Sheets */}
      <AddNoteSheet
        open={Boolean(addNoteSheetSnap)}
        quote={addNoteSheetSnap?.text ?? ''}
        saving={sheetSaving}
        onClose={() => setAddNoteSheetSnap(null)}
        onSave={handleSaveQuoteNote}
      />

      <AttachReferenceSheet
        open={Boolean(attachRefSheetSnap)}
        selectedText={attachRefSheetSnap?.text ?? ''}
        references={effectiveLesson.references ?? []}
        saving={sheetSaving}
        onClose={() => setAttachRefSheetSnap(null)}
        onSelectExisting={handleSelectExistingRef}
        onCreateAndAttach={handleCreateAndAttachRef}
      />

      {/* A4 Vector Print Portal */}
      <PrintableLessonPortal
        active={printing}
        course={effectiveCourse}
        unit={currentUnit}
        lesson={effectiveLesson}
        doc={docSnapshot}
      />

      {/* AI Lesson Studio Modal (Replace or Append) */}
      <AiCourseStudioModal
        open={aiLessonOpen}
        onClose={() => setAiLessonOpen(false)}
        userId={activeUserId}
        initialMode="single_lesson"
        courses={[effectiveCourse]}
        units={units}
        defaultCourse={effectiveCourse}
        defaultUnitClientId={effectiveLesson.unitClientId}
        targetLesson={effectiveLesson}
        onSaved={() => {
          setIsEditing(false);
          setHasUnsavedChanges(false);
        }}
      />

      {/* YouTube Distraction-Free Presenter Mode */}
      <YoutubePresenterOverlay
        open={presenterOpen}
        onClose={() => setPresenterOpen(false)}
        course={effectiveCourse}
        unit={currentUnit}
        lesson={effectiveLesson}
        doc={docSnapshot}
        onMarkStatus={handleQuickStatusChange}
      />
    </div>
  );
}
