'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookMarked,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Eye,
  EyeOff,
  FileQuestion,
  HelpCircle,
  Highlighter,
  Layers,
  Lightbulb,
  ListTree,
  Loader2,
  Maximize2,
  Plus,
  Save,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { FocusModeBackButton } from '@/components/FocusModeBackButton';
import { createLessonEditorExtensions } from '@/components/courses/blocks/course-extensions';
import { EditorToolbar } from '@/components/editor/EditorToolbar';
import {
  MobileSelectionDock,
  type SelectionSnapshot,
} from '@/components/editor/MobileSelectionDock';
import { AddNoteSheet } from '@/components/editor/SelectionActionSheets';
import {
  HighlightsSummaryContent,
  NotesDrawerContent,
  TocListContent,
} from '@/components/editor/StudyDrawers';
import { AiTopicStudioModal } from '@/components/topics/AiTopicStudioModal';
import { useAudioPlayer } from '@/context/AudioPlayerContext';
import { isStudyTopicArchived } from '@/lib/archive';
import { extractPlainTextFromLessonDoc } from '@/lib/courses/extract-formulas';
import {
  createStudySectionLocalFirst,
  hydrateStudyTopicsWorkspaceIntoDexie,
  patchStudySectionLocalFirst,
  patchStudyTopicLocalFirst,
  softDeleteStudySectionLocalFirst,
  useLiveSingleStudyTopicBundle,
} from '@/lib/offline/topics-repository';
import {
  extractHighlightsSummary,
  extractTocHeadings,
  resolveInitialTipTapDoc,
  type TipTapNode,
} from '@/lib/tiptap-utils';
import {
  STUDY_SECTION_STATUS_META,
  STUDY_SECTION_STATUS_ORDER,
} from '@/lib/topics/topic-constants';
import type { TopicAiMode } from '@/lib/topics/topic-prompts';
import type {
  ReportNoteItem,
  StudySectionItem,
  StudySectionStatus,
  StudyTopicItem,
} from '@/types';

export function TopicWorkspaceClient({
  userId,
  topicId,
  initialTopic,
  initialSections,
  dbError,
}: {
  userId: string;
  topicId: string;
  initialTopic: StudyTopicItem | null;
  initialSections: StudySectionItem[];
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

  const resolvedTopicId = useMemo(() => {
    if (topicId !== 'offline') return topicId;
    const segs = (pathname ?? '').split('/').filter(Boolean);
    return segs[1] || topicId;
  }, [topicId, pathname]);

  useEffect(() => {
    if (activeUserId && initialTopic) {
      void hydrateStudyTopicsWorkspaceIntoDexie(
        activeUserId,
        [initialTopic],
        initialSections
      );
    }
  }, [activeUserId, initialTopic, initialSections]);

  const { topic: liveTopic, sections } = useLiveSingleStudyTopicBundle(
    activeUserId,
    resolvedTopicId,
    { topic: initialTopic, sections: initialSections }
  );

  const effectiveTopic = liveTopic !== undefined ? liveTopic : initialTopic;

  // Active sub-topic tracking (defaults to first studying or first incomplete or first section)
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');

  const activeSection = useMemo(() => {
    if (sections.length === 0) return null;
    if (selectedSectionId) {
      const found = sections.find((s) => s.clientId === selectedSectionId);
      if (found) return found;
    }
    const studying = sections.find((s) => s.status === 'studying');
    if (studying) return studying;
    const unfinished = sections.find((s) => s.status !== 'understood');
    return unfinished ?? sections[0];
  }, [sections, selectedSectionId]);

  const activeIndex = useMemo(
    () =>
      activeSection
        ? sections.findIndex((s) => s.clientId === activeSection.clientId)
        : -1,
    [sections, activeSection]
  );

  const prevSection = activeIndex > 0 ? sections[activeIndex - 1] : null;
  const nextSection =
    activeIndex >= 0 && activeIndex < sections.length - 1
      ? sections[activeIndex + 1]
      : null;

  const progress = useMemo(() => {
    const total = sections.length;
    const done = sections.filter((s) => s.status === 'understood').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, pct };
  }, [sections]);

  // Editor & Study UI state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editTldr, setEditTldr] = useState('');
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revealedCheckIds, setRevealedCheckIds] = useState<Set<string>>(
    () => new Set()
  );

  // Drawers & Modals
  const [mobilePartsOpen, setMobilePartsOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<'toc' | 'highlights' | 'notes'>(
    'toc'
  );
  const [selectionSnap, setSelectionSnap] = useState<SelectionSnapshot | null>(
    null
  );
  const [addNoteSnap, setAddNoteSnap] = useState<SelectionSnapshot | null>(null);
  const [sheetSaving, setSheetSaving] = useState(false);

  // AI Studio Modal (add_section | deep_dive_section)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<TopicAiMode>('add_section');
  const [aiTab, setAiTab] = useState<'prompt' | 'paste'>('prompt');

  // Manual New Sub-Topic Modal
  const [newSecOpen, setNewSecOpen] = useState(false);
  const [newSecTitle, setNewSecTitle] = useState('');
  const [newSecTldr, setNewSecTldr] = useState('');
  const [creatingSec, setCreatingSec] = useState(false);

  // Delete Sub-Topic Confirm
  const [deleteSecTarget, setDeleteSecTarget] =
    useState<StudySectionItem | null>(null);
  const [deletingSec, setDeletingSec] = useState(false);

  const editorContainerRef = useRef<HTMLDivElement>(null);

  const extensions = useMemo(() => createLessonEditorExtensions(), []);
  const activeDoc = useMemo(
    () =>
      resolveInitialTipTapDoc(
        activeSection?.contentJson ?? null,
        activeSection?.plainText ?? ''
      ),
    [activeSection?.clientId, activeSection?.contentJson, activeSection?.plainText]
  );
  const [docSnapshot, setDocSnapshot] = useState<TipTapNode>(activeDoc);

  const modalBlocking = Boolean(
    mobilePartsOpen ||
      toolsOpen ||
      addNoteSnap ||
      aiOpen ||
      newSecOpen ||
      deleteSecTarget
  );

  const isEditingRef = useRef(isEditing);
  useEffect(() => {
    isEditingRef.current = isEditing;
  }, [isEditing]);

  const modalBlockingRef = useRef(modalBlocking);
  useEffect(() => {
    modalBlockingRef.current = modalBlocking;
  }, [modalBlocking]);

  const editor = useEditor({
    extensions,
    content: activeDoc,
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'research-prose min-h-[240px]',
      },
    },
    onUpdate: ({ editor: activeEd }) => {
      setDocSnapshot(activeEd.getJSON() as TipTapNode);
      if (isEditingRef.current) setHasUnsaved(true);
    },
    onSelectionUpdate: ({ editor: activeEd }) => {
      if (!isEditingRef.current || modalBlockingRef.current) return;
      const { from, to, empty } = activeEd.state.selection;
      if (empty || to <= from) {
        setSelectionSnap(null);
        return;
      }
      const txt = activeEd.state.doc.textBetween(from, to, ' ').trim();
      setSelectionSnap(txt ? { text: txt, from, to } : null);
    },
  });

  // Sync editor content whenever active sub-topic switches or updates externally
  useEffect(() => {
    if (!activeSection) return;
    if (!isEditing && !hasUnsaved) {
      setEditTitle(activeSection.title);
      setEditTldr(activeSection.tldr);
      setDocSnapshot(activeDoc);
      if (editor) {
        editor.commands.setContent(activeDoc);
      }
    }
  }, [activeSection, activeDoc, isEditing, hasUnsaved, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(isEditing);
    if (!isEditing) setSelectionSnap(null);
  }, [editor, isEditing]);

  // Read-Mode Selection Listener -> MobileSelectionDock
  useEffect(() => {
    if (!editor) return;
    const onSelectionChange = () => {
      if (isEditingRef.current || modalBlockingRef.current) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        setSelectionSnap(null);
        return;
      }
      const container = editorContainerRef.current;
      if (!container) return;
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return;

      const txt = sel.toString().trim();
      if (!txt) {
        setSelectionSnap(null);
        return;
      }
      try {
        const s = editor.view.posAtDOM(range.startContainer, range.startOffset);
        const e = editor.view.posAtDOM(range.endContainer, range.endOffset);
        const max = editor.state.doc.content.size;
        const from = Math.max(0, Math.min(max, Math.min(s, e)));
        const to = Math.max(0, Math.min(max, Math.max(s, e)));
        if (to > from) setSelectionSnap({ text: txt, from, to });
      } catch {
        setSelectionSnap({ text: txt, from: 0, to: 0 });
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () =>
      document.removeEventListener('selectionchange', onSelectionChange);
  }, [editor]);

  useEffect(() => {
    const visible = Boolean(selectionSnap) && !modalBlocking;
    audioPlayer.setSelectionDockVisible(visible);
    return () => audioPlayer.setSelectionDockVisible(false);
  }, [audioPlayer, modalBlocking, selectionSnap]);

  const persistSection = useCallback(
    async (
      sectionClientId: string,
      patch: Parameters<typeof patchStudySectionLocalFirst>[0]['patch'],
      toastMsg?: string
    ) => {
      if (!activeUserId) return false;
      const updated = await patchStudySectionLocalFirst({
        userId: activeUserId,
        clientId: sectionClientId,
        patch,
      });
      if (!updated) {
        showToast('تعذر حفظ التعديلات.', 'error');
        return false;
      }
      if (toastMsg) showToast(toastMsg, 'success');
      return true;
    },
    [activeUserId, showToast]
  );

  function switchSection(sectionClientId: string) {
    setIsEditing(false);
    setHasUnsaved(false);
    setSelectedSectionId(sectionClientId);
    setRevealedCheckIds(new Set());
    setMobilePartsOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function handleSaveEdits(finish = false) {
    if (!editor || !activeSection || saving) return;
    if (editTitle.trim().length < 2) {
      showToast('عنوان الجزء لا يقل عن حرفين.', 'error');
      return;
    }
    const contentJson = editor.getJSON() as TipTapNode;
    const plainText = extractPlainTextFromLessonDoc(contentJson);
    setDocSnapshot(contentJson);
    setSaving(true);
    const ok = await persistSection(
      activeSection.clientId,
      {
        title: editTitle.trim(),
        tldr: editTldr.trim(),
        contentJson,
        plainText,
      },
      finish ? 'تم الحفظ ✓' : 'تم الحفظ السريع ✓'
    );
    setSaving(false);
    if (ok) {
      setHasUnsaved(false);
      if (finish) setIsEditing(false);
    }
  }

  const topicArchived = effectiveTopic
    ? isStudyTopicArchived(effectiveTopic, {
        total: progress.total,
        understood: progress.done,
      })
    : false;

  async function syncTopicArchiveAfterSectionUpdate(
    updatedSectionId: string,
    nextStatus: StudySectionStatus
  ): Promise<'archived' | 'restored' | null> {
    if (!activeUserId || !effectiveTopic || sections.length === 0) return null;
    const allUnderstood = sections.every((s) =>
      s.clientId === updatedSectionId
        ? nextStatus === 'understood'
        : s.status === 'understood'
    );
    if (allUnderstood && !topicArchived) {
      await patchStudyTopicLocalFirst({
        userId: activeUserId,
        clientId: effectiveTopic.clientId,
        patch: { isArchived: true },
      });
      return 'archived';
    }
    if (!allUnderstood && nextStatus !== 'understood' && topicArchived) {
      await patchStudyTopicLocalFirst({
        userId: activeUserId,
        clientId: effectiveTopic.clientId,
        patch: { isArchived: false },
      });
      return 'restored';
    }
    return null;
  }

  async function handleToggleArchiveTopic() {
    if (!activeUserId || !effectiveTopic) return;
    const nextArchived = !topicArchived;
    const updated = await patchStudyTopicLocalFirst({
      userId: activeUserId,
      clientId: effectiveTopic.clientId,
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

  async function handleStatusChange(nextStatus: StudySectionStatus) {
    if (!activeSection) return;
    const ok = await persistSection(activeSection.clientId, {
      status: nextStatus,
    });
    if (!ok) return;
    const archiveChange = await syncTopicArchiveAfterSectionUpdate(
      activeSection.clientId,
      nextStatus
    );
    if (archiveChange === 'archived') {
      showToast('🎉 خلّصت كل أجزاء الموضوع! تم نقله إلى الأرشيف ✓', 'success');
    } else if (archiveChange === 'restored') {
      showToast('تم إرجاع الموضوع لقائمة المذاكرة النشطة ✓', 'success');
    } else {
      showToast(
        `تم التحديث إلى: ${STUDY_SECTION_STATUS_META[nextStatus].label}`,
        'success'
      );
    }
  }

  async function handleCompleteAndNext() {
    if (!activeSection) return;
    const ok = await persistSection(activeSection.clientId, {
      status: 'understood',
    });
    if (!ok) return;
    const archiveChange = await syncTopicArchiveAfterSectionUpdate(
      activeSection.clientId,
      'understood'
    );
    if (nextSection) {
      showToast(
        archiveChange === 'archived'
          ? '🎉 خلّصت كل أجزاء الموضوع وتم نقله للأرشيف ✓'
          : 'عاش! تم إنهاء الجزء والانتقال للتالي ✓',
        'success'
      );
      switchSection(nextSection.clientId);
    } else {
      showToast(
        archiveChange === 'archived'
          ? '🎉 ممتاز! أتممت كل أجزاء الموضوع وتم نقله للأرشيف ✓'
          : 'ممتاز! أتممت كل أجزاء هذا الموضوع ✓',
        'success'
      );
    }
  }

  async function handleQuickHighlight(
    snap: SelectionSnapshot,
    color: string | null
  ) {
    if (!editor || !activeSection || snap.to <= snap.from) return;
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
      await persistSection(
        activeSection.clientId,
        { contentJson: nextJson, plainText: nextPlain },
        color ? 'تم تمييز النص وحفظه ✓' : 'تمت إزالة التمييز ✓'
      );
    } else {
      setHasUnsaved(true);
    }
  }

  async function handleSaveQuoteNote(payload: {
    quote: string;
    noteText: string;
    color: string;
  }) {
    if (!activeSection) return;
    setSheetSaving(true);
    const now = new Date().toISOString();
    const note: ReportNoteItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `tnote-${Date.now()}`,
      quote: payload.quote,
      noteText: payload.noteText,
      color: payload.color,
      createdAt: now,
      updatedAt: now,
    };
    const ok = await persistSection(
      activeSection.clientId,
      { notes: [note, ...(activeSection.notes ?? [])] },
      'تمت إضافة الملاحظة ✓'
    );
    setSheetSaving(false);
    if (ok) {
      setAddNoteSnap(null);
      setSelectionSnap(null);
      window.getSelection()?.removeAllRanges();
    }
  }

  async function handleMoveSection(idx: number, dir: -1 | 1) {
    if (!activeUserId) return;
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    await Promise.all([
      patchStudySectionLocalFirst({
        userId: activeUserId,
        clientId: sections[idx].clientId,
        patch: { orderIndex: target },
      }),
      patchStudySectionLocalFirst({
        userId: activeUserId,
        clientId: sections[target].clientId,
        patch: { orderIndex: idx },
      }),
    ]);
  }

  async function handleCreateManualSection(e: React.FormEvent) {
    e.preventDefault();
    if (!activeUserId || !effectiveTopic || creatingSec) return;
    const clean = newSecTitle.trim();
    if (clean.length < 2) return;
    setCreatingSec(true);
    try {
      const created = await createStudySectionLocalFirst({
        userId: activeUserId,
        topicClientId: effectiveTopic.clientId,
        title: clean,
        tldr: newSecTldr.trim(),
        orderIndex: sections.length,
        status: 'studying',
      });
      if (topicArchived) {
        await patchStudyTopicLocalFirst({
          userId: activeUserId,
          clientId: effectiveTopic.clientId,
          patch: { isArchived: false },
        });
      }
      setNewSecOpen(false);
      setNewSecTitle('');
      setNewSecTldr('');
      switchSection(created.clientId);
      setIsEditing(true);
      showToast('تمت إضافة الجزء الفرعي ✓', 'success');
    } finally {
      setCreatingSec(false);
    }
  }

  async function handleConfirmDeleteSection() {
    if (!activeUserId || !deleteSecTarget || deletingSec) return;
    setDeletingSec(true);
    try {
      await softDeleteStudySectionLocalFirst({
        userId: activeUserId,
        clientId: deleteSecTarget.clientId,
      });
      if (selectedSectionId === deleteSecTarget.clientId) {
        setSelectedSectionId('');
      }
      setDeleteSecTarget(null);
      showToast('تم حذف الجزء الفرعي.', 'info');
    } finally {
      setDeletingSec(false);
    }
  }

  const tocHeadings = useMemo(() => extractTocHeadings(docSnapshot), [docSnapshot]);
  const highlightsList = useMemo(
    () => extractHighlightsSummary(docSnapshot),
    [docSnapshot]
  );

  if (liveTopic === undefined && !initialTopic) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
        <div className="h-72 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C]" />
      </div>
    );
  }

  if (!effectiveTopic) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold">موضوع المذاكرة غير متاح حاليًا</h1>
        <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
          {dbError && isOnline
            ? dbError
            : 'ربما تم حذف الموضوع أو لم تتم مزامنته بعد على هذا الجهاز.'}
        </p>
        <Link
          href="/topics"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة لمواضيع المذاكرة</span>
        </Link>
      </div>
    );
  }

  const renderPartsList = () => (
    <div className="space-y-1.5">
      {sections.map((sec, idx) => {
        const isCurrent = sec.clientId === activeSection?.clientId;
        const meta =
          STUDY_SECTION_STATUS_META[sec.status] ??
          STUDY_SECTION_STATUS_META.not_started;

        return (
          <div
            key={sec.clientId}
            className={`group flex items-center gap-1 rounded-xl border p-1.5 transition-colors ${
              isCurrent
                ? 'border-[#0F766E] bg-[#0F766E]/10 dark:border-[#14B8A6] dark:bg-[#14B8A6]/15'
                : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#12151C] dark:hover:bg-[#1A1E28]'
            }`}
          >
            <button
              type="button"
              onClick={() => switchSection(sec.clientId)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2 text-start"
            >
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                  sec.status === 'understood'
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                    ? 'bg-[#0F766E] text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'bg-[#F3F4F6] text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                }`}
              >
                {sec.status === 'understood' ? '✓' : idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  dir="auto"
                  className={`truncate text-xs font-bold ${
                    isCurrent
                      ? 'text-[#0F766E] dark:text-[#14B8A6]'
                      : 'text-[#111827] dark:text-[#F3F4F6]'
                  }`}
                >
                  {sec.title}
                </div>
                <span
                  className={`mt-0.5 inline-block rounded-full border px-1.5 py-0.2 text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  {meta.shortLabel}
                </span>
              </div>
            </button>

            <div className="flex shrink-0 items-center">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => void handleMoveSection(idx, -1)}
                aria-label="لأعلى"
                className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-black/5 disabled:opacity-25"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === sections.length - 1}
                onClick={() => void handleMoveSection(idx, 1)}
                aria-label="لأسفل"
                className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-black/5 disabled:opacity-25"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteSecTarget(sec)}
                aria-label="حذف الجزء"
                className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      className={
        focusMode
          ? 'mx-auto max-w-3xl pt-12 space-y-5 pb-16'
          : 'space-y-5 pb-20'
      }
    >
      {focusMode && (
        <FocusModeBackButton
          onExit={() => setFocusMode(false)}
          label="رجوع من وضع القراءة والتركيز"
        />
      )}

      {/* Top Topic Header */}
      {!focusMode && (
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: effectiveTopic.accentColor || '#0F766E' }}
        />

        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link
              href="/topics"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <ArrowRight className="h-4 w-4 ltr:rotate-180" />
              <span>مواضيع المذاكرة</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAiMode('add_section');
                  setAiTab('paste');
                  setAiOpen(true);
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <ClipboardPaste className="h-4 w-4" />
                <span>+ جزء باللصق من Gemini</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleArchiveTopic()}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                  topicArchived
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                }`}
              >
                {topicArchived ? (
                  <>
                    <ArchiveRestore className="h-4 w-4 shrink-0" />
                    <span>إرجاع للمذاكرة</span>
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4 shrink-0" />
                    <span>أرشفة الموضوع</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setNewSecOpen(true)}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
              >
                <Plus className="h-4 w-4" />
                <span>جزء يدوي</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                <BookMarked className="h-3.5 w-3.5" />
                {effectiveTopic.category}
              </span>
              <span className="text-xs font-bold text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                {progress.done} / {progress.total} فُهمت ({progress.pct}%)
              </span>
              {topicArchived && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/30 bg-[#0F766E]/10 px-2.5 py-0.5 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                  <Archive className="h-3 w-3" />
                  <span>في الأرشيف</span>
                </span>
              )}
            </div>
            <h1 dir="auto" className="text-lg font-bold sm:text-xl">
              {effectiveTopic.title}
            </h1>
            {effectiveTopic.description && (
              <p
                dir="auto"
                className="mt-1 text-xs leading-relaxed text-[#6B7280] dark:text-[#9CA3AF]"
              >
                {effectiveTopic.description}
              </p>
            )}
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6] dark:bg-[#1A1E28]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progress.pct}%`,
                backgroundColor: effectiveTopic.accentColor || '#0F766E',
              }}
            />
          </div>
        </div>
      </div>
      )}

      {/* Empty Topic (No Sub-Topics yet) */}
      {sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <Layers className="mx-auto mb-3 h-9 w-9 text-[#0F766E]/60 dark:text-[#14B8A6]/60" />
          <h2 className="text-base font-bold">لا توجد أجزاء فرعية بعد</h2>
          <p className="mt-1 text-xs text-[#6B7280] dark:text-[#9CA3AF]">
            الصق رد Gemini الآن ليتحول فورًا إلى أجزاء فرعية مرتبة، أو أضف أول جزء يدويًا.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAiMode('add_section');
                setAiTab('paste');
                setAiOpen(true);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              <Sparkles className="h-4 w-4" />
              <span>إضافة أجزاء من Gemini</span>
            </button>
            <button
              type="button"
              onClick={() => setNewSecOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-4 text-sm font-bold dark:border-[#262B38]"
            >
              <Plus className="h-4 w-4" />
              <span>إضافة يدوية</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          className={
            focusMode
              ? 'space-y-4'
              : 'grid grid-cols-1 gap-5 lg:grid-cols-[290px_minmax(0,1fr)]'
          }
        >
          {/* Desktop Sub-Topics Sidebar */}
          {!focusMode && (
          <aside className="hidden lg:block lg:sticky lg:top-20 lg:self-start">
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]">
              <div className="mb-3 flex items-center justify-between px-1">
                <h2 className="flex items-center gap-1.5 text-sm font-bold">
                  <Layers className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>الأجزاء الفرعية ({sections.length})</span>
                </h2>
              </div>
              <div className="max-h-[65dvh] overflow-y-auto pe-1">
                {renderPartsList()}
              </div>
            </div>
          </aside>
          )}

          {/* Main Focused Sub-Topic Study Column */}
          {activeSection && (
            <div className="min-w-0 space-y-4">
              {/* Mobile Quick Sub-Topic Switcher Strip */}
              {!focusMode && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 lg:hidden dark:border-[#262B38] dark:bg-[#12151C]">
                <span className="text-xs font-bold text-[#0F766E] tabular-nums dark:text-[#14B8A6]">
                  الجزء {activeIndex + 1} من {sections.length}
                </span>
                <button
                  type="button"
                  onClick={() => setMobilePartsOpen(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
                >
                  <Layers className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                  <span>قائمة الأجزاء</span>
                </button>
              </div>
              )}

              {/* Focused Clean Title Only when in Focus Mode */}
              {focusMode && (
                <header className="space-y-3 px-1">
                  <h1
                    dir="auto"
                    className="text-2xl sm:text-3xl font-extrabold leading-snug text-[#111827] dark:text-[#F3F4F6]"
                  >
                    {activeSection.title}
                  </h1>
                  {activeSection.tldr && (
                    <p
                      dir="auto"
                      className="rounded-xl border border-[#0F766E]/20 bg-[#0F766E]/5 px-4 py-3 text-sm leading-relaxed text-[#0F766E] dark:border-[#14B8A6]/25 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
                    >
                      {activeSection.tldr}
                    </p>
                  )}
                </header>
              )}

              {/* Active Sub-Topic Header & Controls */}
              {!focusMode && (
              <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => {
                        setEditTitle(e.target.value);
                        setHasUnsaved(true);
                      }}
                      className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base font-bold outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
                    />
                    <textarea
                      rows={2}
                      value={editTldr}
                      onChange={(e) => {
                        setEditTldr(e.target.value);
                        setHasUnsaved(true);
                      }}
                      placeholder="الزتونة (ملخص سريع في سطرين)..."
                      className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
                    />
                  </div>
                ) : (
                  <div>
                    <h2
                      dir="auto"
                      className="text-lg font-extrabold leading-snug text-[#111827] sm:text-xl dark:text-[#F3F4F6]"
                    >
                      {activeSection.title}
                    </h2>
                    {activeSection.tldr && (
                      <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#0F766E]/25 bg-[#0F766E]/5 px-3.5 py-2.5 text-xs leading-relaxed text-[#0F766E] sm:text-sm dark:border-[#14B8A6]/30 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                        <p dir="auto">
                          <strong className="font-bold">الزتونة: </strong>
                          {activeSection.tldr}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* 3-State Understanding Status Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {STUDY_SECTION_STATUS_ORDER.map((st) => {
                    const meta = STUDY_SECTION_STATUS_META[st];
                    const active = activeSection.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleStatusChange(st)}
                        className={`inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-bold transition-all ${
                          active
                            ? `${meta.badgeClass} ring-2 ring-[#0F766E]/30 dark:ring-[#14B8A6]/30`
                            : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                {/* Action Bar */}
                <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveEdits(true)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                      >
                        {saving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4" />
                        )}
                        <span>حفظ وإنهاء</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSaveEdits(false)}
                        className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#0F766E]/40 px-3 text-xs font-bold text-[#0F766E] dark:border-[#14B8A6]/40 dark:text-[#14B8A6]"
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
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/10 px-3.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
                      >
                        <Maximize2 className="h-4 w-4 shrink-0" />
                        <span>وضع التركيز</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
                      >
                        <Edit3 className="h-4 w-4" />
                        <span>تعديل</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAiMode('deep_dive_section');
                      setAiTab('prompt');
                      setAiOpen(true);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/40 bg-[#0F766E]/5 px-3.5 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/10 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/10 dark:text-[#14B8A6]"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>تعمّق مع Gemini</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const text =
                        extractPlainTextFromLessonDoc(docSnapshot) ||
                        activeSection.plainText ||
                        activeSection.title;
                      void audioPlayer.playSelection(
                        `${activeSection.title}.\n${text}`,
                        activeSection.title
                      );
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
                  >
                    <Volume2 className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>استماع</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setToolsTab('notes');
                      setToolsOpen(true);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
                  >
                    <StickyNote className="h-4 w-4" />
                    <span>
                      ملاحظات ({activeSection.notes?.length ?? 0})
                    </span>
                  </button>
                </div>
              </div>
              )}

              {isEditing && !focusMode && (
                <div className="sticky top-2 z-30">
                  <EditorToolbar editor={editor} />
                </div>
              )}

              {/* TipTap Prose Canvas */}
              <div
                ref={editorContainerRef}
                className={`rounded-2xl border bg-white shadow-xs dark:bg-[#12151C] ${
                  focusMode
                    ? 'border-[#E5E7EB]/80 px-5 py-6 sm:px-10 sm:py-9 dark:border-[#262B38]/80'
                    : isEditing
                    ? 'border-[#0F766E]/50 p-4 ring-2 ring-[#0F766E]/10 sm:p-6 dark:border-[#14B8A6]/50'
                    : 'border-[#E5E7EB] p-4 sm:p-7 dark:border-[#262B38]'
                }`}
              >
                {editor ? (
                  <EditorContent editor={editor} />
                ) : (
                  <div className="h-40 animate-pulse rounded-xl bg-[#F3F4F6] dark:bg-[#1A1E28]" />
                )}
              </div>

              {/* Key Takeaways Card */}
              {!focusMode && (activeSection.keyTakeaways?.length ?? 0) > 0 && (
                <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
                  <h3 className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-amber-900 dark:text-amber-200">
                    <Lightbulb className="h-4 w-4" />
                    <span>أهم الخلاصات العملية</span>
                  </h3>
                  <ul className="list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-[#111827] dark:text-[#F3F4F6]">
                    {activeSection.keyTakeaways.map((point, idx) => (
                      <li key={idx} dir="auto">
                        {point}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Quick Check Flip Q&A */}
              {!focusMode && (activeSection.quickCheck?.length ?? 0) > 0 && (
                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-[#111827] dark:text-[#F3F4F6]">
                    <HelpCircle className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    <span>تأكد من فهمك ({activeSection.quickCheck.length})</span>
                  </h3>
                  <div className="space-y-2.5">
                    {activeSection.quickCheck.map((qc) => {
                      const openAns = revealedCheckIds.has(qc.id);
                      return (
                        <button
                          key={qc.id}
                          type="button"
                          onClick={() =>
                            setRevealedCheckIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(qc.id)) next.delete(qc.id);
                              else next.add(qc.id);
                              return next;
                            })
                          }
                          className="w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-start transition-colors hover:border-[#0F766E]/40 dark:border-[#262B38] dark:bg-[#1A1E28]"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p
                              dir="auto"
                              className="text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
                            >
                              {qc.question}
                            </p>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#0F766E] dark:text-[#14B8A6]">
                              {openAns ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </span>
                          </div>
                          {openAns ? (
                            <p
                              dir="auto"
                              className="mt-2.5 border-t border-[#E5E7EB] pt-2.5 text-sm leading-relaxed text-emerald-900 dark:border-[#262B38] dark:text-emerald-200"
                            >
                              {qc.answer}
                            </p>
                          ) : (
                            <p className="mt-1.5 text-[11px] text-[#6B7280] dark:text-[#9CA3AF]">
                              اضغط لإظهار الإجابة
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Bottom Sequential Navigation Bar */}
              <nav
                aria-label="التنقل بين الأجزاء الفرعية"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]"
              >
                {prevSection ? (
                  <button
                    type="button"
                    onClick={() => switchSection(prevSection.clientId)}
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-bold dark:border-[#262B38] dark:bg-[#1A1E28]"
                  >
                    <ArrowRight className="h-4 w-4 ltr:rotate-180" />
                    <span className="max-w-[110px] truncate sm:max-w-[180px]">
                      {prevSection.title}
                    </span>
                  </button>
                ) : (
                  <div />
                )}

                <button
                  type="button"
                  onClick={() => void handleCompleteAndNext()}
                  className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#0D9488] sm:text-sm dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {nextSection ? 'فهمته — الجزء التالي' : 'إتمام الموضوع ✓'}
                  </span>
                  {nextSection && <ArrowLeft className="h-4 w-4 ltr:rotate-180" />}
                </button>
              </nav>
            </div>
          )}
        </div>
      )}

      {/* Selection Dock */}
      {!modalBlocking && activeSection && (
        <MobileSelectionDock
          selection={selectionSnap}
          isEditing={isEditing}
          editor={editor}
          onDismiss={() => {
            window.getSelection()?.removeAllRanges();
            setSelectionSnap(null);
          }}
          onCopyForAI={async (snap) => {
            const p = `سياق من موضوع مذاكرة: ${effectiveTopic.title} (${activeSection.title})\nالنص المحدد:\n"${snap.text}"\n\nاشرحلي النقطة دي بأمثلة عملية:`;
            try {
              await navigator.clipboard.writeText(p);
              showToast('تم النسخ جاهز لـ Gemini ✓', 'success');
            } catch {
              showToast('تعذر النسخ.', 'error');
            }
          }}
          onCopyPlain={async (snap) => {
            try {
              await navigator.clipboard.writeText(snap.text);
              showToast('تم النسخ ✓', 'success');
            } catch {
              showToast('تعذر النسخ.', 'error');
            }
          }}
          onAddNote={(snap) => setAddNoteSnap(snap)}
          onAttachRef={() => {
            showToast('أضف الملاحظة أو الرابط داخل أدوات الجزء.', 'info');
          }}
          onQuickHighlight={handleQuickHighlight}
          onListenSelection={(snap) =>
            void audioPlayer.playSelection(snap.text, activeSection.title)
          }
        />
      )}

      {/* Mobile Parts Drawer */}
      <BottomSheet
        open={mobilePartsOpen}
        onClose={() => setMobilePartsOpen(false)}
        title={`الأجزاء الفرعية (${sections.length})`}
      >
        {renderPartsList()}
      </BottomSheet>

      {/* Study Tools Drawer (Notes, Highlights, TOC) */}
      <BottomSheet
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title="أدوات المذاكرة للجزء الحالي"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                {
                  key: 'notes',
                  label: `الملاحظات (${activeSection?.notes?.length ?? 0})`,
                  icon: <StickyNote className="h-4 w-4" />,
                },
                {
                  key: 'highlights',
                  label: `التمييزات (${highlightsList.length})`,
                  icon: <Highlighter className="h-4 w-4" />,
                },
                {
                  key: 'toc',
                  label: 'العناوين',
                  icon: <ListTree className="h-4 w-4" />,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setToolsTab(t.key)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                  toolsTab === t.key
                    ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {toolsTab === 'notes' && activeSection && (
            <NotesDrawerContent
              notes={activeSection.notes ?? []}
              onSaveList={async (nextNotes, msg) => {
                await persistSection(
                  activeSection.clientId,
                  { notes: nextNotes },
                  msg
                );
              }}
            />
          )}
          {toolsTab === 'highlights' && (
            <HighlightsSummaryContent highlights={highlightsList} />
          )}
          {toolsTab === 'toc' && (
            <TocListContent
              headings={tocHeadings}
              onJump={(idx) => {
                const el = editorContainerRef.current
                  ?.querySelector('.ProseMirror')
                  ?.querySelectorAll('h1, h2, h3')?.[idx] as
                  | HTMLElement
                  | undefined;
                if (el) {
                  setToolsOpen(false);
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
            />
          )}
        </div>
      </BottomSheet>

      {/* Manual Add Sub-Topic Modal */}
      <BottomSheet
        open={newSecOpen}
        onClose={() => setNewSecOpen(false)}
        title="إضافة جزء فرعي يدوي"
      >
        <form onSubmit={handleCreateManualSection} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-sec-title" className="block text-sm font-semibold">
              عنوان الجزء الفرعي *
            </label>
            <input
              id="new-sec-title"
              type="text"
              required
              value={newSecTitle}
              onChange={(e) => setNewSecTitle(e.target.value)}
              placeholder="مثال: 2. أمثلة عملية على الاستخدام"
              className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="new-sec-tldr" className="block text-sm font-semibold">
              الزتونة (اختياري)
            </label>
            <textarea
              id="new-sec-tldr"
              rows={2}
              value={newSecTldr}
              onChange={(e) => setNewSecTldr(e.target.value)}
              className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base outline-none focus:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#1A1E28]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewSecOpen(false)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={creatingSec}
              className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
            >
              {creatingSec ? 'جارٍ الإضافة...' : 'إضافة وفتح'}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Delete Sub-Topic Confirm */}
      <BottomSheet
        open={Boolean(deleteSecTarget)}
        onClose={() => setDeleteSecTarget(null)}
        title="حذف الجزء الفرعي"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#374151] dark:text-[#D1D5DB]">
            هل تريد حذف الجزء الفرعي{' '}
            <strong>«{deleteSecTarget?.title}»</strong>؟
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteSecTarget(null)}
              className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-semibold dark:border-[#262B38]"
            >
              تراجع
            </button>
            <button
              type="button"
              disabled={deletingSec}
              onClick={() => void handleConfirmDeleteSection()}
              className="min-h-11 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white disabled:opacity-60"
            >
              {deletingSec ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Add Note Sheet */}
      <AddNoteSheet
        open={Boolean(addNoteSnap)}
        quote={addNoteSnap?.text ?? ''}
        saving={sheetSaving}
        onClose={() => setAddNoteSnap(null)}
        onSave={handleSaveQuoteNote}
      />

      {/* AI Topic Studio Modal */}
      <AiTopicStudioModal
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        userId={activeUserId}
        mode={aiMode}
        initialTab={aiTab}
        targetTopic={effectiveTopic}
        targetSection={activeSection}
        existingSectionCount={sections.length}
        onSaved={(createdId) => {
          if (aiMode === 'add_section' && topicArchived && activeUserId && effectiveTopic) {
            void patchStudyTopicLocalFirst({
              userId: activeUserId,
              clientId: effectiveTopic.clientId,
              patch: { isArchived: false },
            });
          }
          if (createdId) switchSection(createdId);
        }}
      />
    </div>
  );
}
