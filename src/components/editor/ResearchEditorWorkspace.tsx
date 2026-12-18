'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EditorContent, useEditor } from '@tiptap/react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Edit3,
  FileDown,
  FileUp,
  Headphones,
  Highlighter,
  ListTree,
  Loader2,
  Maximize2,
  Paperclip,
  Pause,
  Play,
  Save,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import { FocusModeBackButton } from '@/components/FocusModeBackButton';
import { AiReportStudioModal } from '@/components/ai/AiReportStudioModal';
import { AiSummaryModal } from '@/components/ai/AiSummaryModal';
import { AddAttachmentSheet } from '@/components/attachments/AddAttachmentSheet';
import { AttachmentsDrawerContent } from '@/components/attachments/AttachmentsDrawerContent';
import { ParagraphAudioRail } from '@/components/audio/ParagraphAudioRail';
import { EditorToolbar } from '@/components/editor/EditorToolbar';
import {
  MobileSelectionDock,
  type SelectionSnapshot,
} from '@/components/editor/MobileSelectionDock';
import {
  AddNoteSheet,
  AttachReferenceSheet,
  ReferencePreviewSheet,
} from '@/components/editor/SelectionActionSheets';
import {
  HighlightsSummaryContent,
  NotesDrawerContent,
  ReferencesDrawerContent,
  TocListContent,
} from '@/components/editor/StudyDrawers';
import { createResearchEditorExtensions } from '@/components/editor/extensions';
import {
  ExportStudioModal,
  type ExportStudioMode,
} from '@/components/export/ExportStudioModal';
import { ExportHubModal } from '@/components/export/ExportHubModal';
import { ImportFileModal } from '@/components/files/ImportFileModal';
import { ActiveRecallSection } from '@/components/report/ActiveRecallSection';
import { PersonalDecisionCard } from '@/components/report/PersonalDecisionCard';
import { RelatedReportsCard } from '@/components/report/RelatedReportsCard';
import { ReportSummaryCard } from '@/components/report/ReportSummaryCard';
import { ImageLightboxModal } from '@/components/viewers/ImageLightboxModal';
import { PdfViewerModal } from '@/components/viewers/PdfViewerModal';
import { VideoViewerModal } from '@/components/viewers/VideoViewerModal';
import {
  getSavedAudioResumeIndex,
  useAudioPlayer,
} from '@/context/AudioPlayerContext';
import { useLiveReportAudioMap } from '@/lib/audio/audio-vault';
import { extractSpeakableBlocks } from '@/lib/audio/speech-extractor';
import {
  extractSelectionExportDoc,
  getSectionIdsForTocHeading,
  splitReportIntoSections,
} from '@/lib/export/section-splitter';
import {
  type ConvertedReportPayload,
  extractPlainTextFromTipTapDoc,
} from '@/lib/import-to-tiptap';
import { useLiveReportMediaMap } from '@/lib/offline/media-vault';
import {
  linkReportsBidirectionalLocalFirst,
  patchReportLocalFirst,
  softDeleteReportLocalFirst,
  unlinkReportsBidirectionalLocalFirst,
  useLiveUserReports,
} from '@/lib/offline/repository';
import { isReportArchived } from '@/lib/archive';
import { formatArabicDate, REPORT_STATUS_META } from '@/lib/report-constants';
import {
  extractHighlightsSummary,
  extractTocHeadings,
  resolveInitialTipTapDoc,
  type TipTapNode,
} from '@/lib/tiptap-utils';
import type {
  FolderItem,
  RecallCardItem,
  ReferenceType,
  ReportAttachmentItem,
  ReportItem,
  ReportNoteItem,
  ReportReferenceItem,
  ReportStatus,
  StructuredSummary,
} from '@/types';

interface ResearchEditorWorkspaceProps {
  initialReport: ReportItem;
  folders: FolderItem[];
}

export function ResearchEditorWorkspace({
  initialReport,
  folders,
}: ResearchEditorWorkspaceProps) {
  const router = useRouter();
  const { user, setSidebarFolders, showToast, focusMode, setFocusMode } =
    useAppContext();
  const audioPlayer = useAudioPlayer();

  useEffect(() => {
    return () => {
      setFocusMode(false);
    };
  }, [setFocusMode]);
  const lastProgrammaticScrollAtRef = useRef(0);
  const [savedResumeIdx, setSavedResumeIdx] = useState<number | null>(null);

  const [report, setReport] = useState<ReportItem>(initialReport);
  const [isEditing, setIsEditing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  // Editable Metadata
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [title, setTitle] = useState(initialReport.title);
  const [folderId, setFolderId] = useState(initialReport.folderId ?? '');
  const [status, setStatus] = useState<ReportStatus>(initialReport.status);
  const [summary, setSummary] = useState(initialReport.summary);
  const [tagsRaw, setTagsRaw] = useState(initialReport.tags.join('، '));

  // Reading Progress & Live Document Derived Structures
  const [scrollProgress, setScrollProgress] = useState(0);
  const [docSnapshot, setDocSnapshot] = useState<unknown>(() =>
    resolveInitialTipTapDoc(initialReport.contentJson, initialReport.plainText)
  );

  // Selection Dock & Modal Drawers
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectionSnap, setSelectionSnap] = useState<SelectionSnapshot | null>(
    null
  );
  const [addNoteSheetSnap, setAddNoteSheetSnap] =
    useState<SelectionSnapshot | null>(null);
  const [attachRefSheetSnap, setAttachRefSheetSnap] =
    useState<SelectionSnapshot | null>(null);
  const [previewRefState, setPreviewRefState] = useState<{
    reference: ReportReferenceItem | null;
    href?: string;
  } | null>(null);

  const [tocOpen, setTocOpen] = useState(false);
  const [highlightsOpen, setHighlightsOpen] = useState(false);
  const [referencesOpen, setReferencesOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [addAttachmentOpen, setAddAttachmentOpen] = useState(false);
  const [addAttachmentFromToolbar, setAddAttachmentFromToolbar] =
    useState(false);
  const [activePdfAttachment, setActivePdfAttachment] =
    useState<ReportAttachmentItem | null>(null);
  const [activeLightboxId, setActiveLightboxId] = useState<string | null>(null);
  const [activeVideoAttachment, setActiveVideoAttachment] =
    useState<ReportAttachmentItem | null>(null);
  const [appendImportOpen, setAppendImportOpen] = useState(false);
  const [appendAiPrefillText, setAppendAiPrefillText] = useState<string | undefined>(
    undefined
  );
  const [fileAppendOpen, setFileAppendOpen] = useState(false);
  const [aiSummaryOpen, setAiSummaryOpen] = useState(false);
  const [exportHubOpen, setExportHubOpen] = useState(false);
  const [exportStudioState, setExportStudioState] = useState<{
    open: boolean;
    mode: ExportStudioMode;
    sectionIds?: string[];
    selectionDoc?: TipTapNode | null;
    selectionPreviewText?: string;
  }>({
    open: false,
    mode: 'full',
  });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sheetSaving, setSheetSaving] = useState(false);

  const reportAttachments = useMemo(
    () => report.attachments ?? [],
    [report.attachments]
  );
  const mediaMap = useLiveReportMediaMap(user?.id, report.clientId);
  const { reports: allUserReports } = useLiveUserReports(user?.id, [report]);
  const imageAttachments = useMemo(
    () =>
      reportAttachments.filter(
        (a) => a.kind === 'image' || a.kind === 'image_link'
      ),
    [reportAttachments]
  );

  // Support deep linking straight to edit mode (?edit=1) or Active Recall (#active-recall)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('edit') === '1') {
      setIsEditing(true);
    }
    if (window.location.hash === '#active-recall') {
      window.setTimeout(() => {
        document
          .getElementById('active-recall')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }
  }, []);

  // Listen to inline TipTap image clicks to open Lightbox seamlessly
  useEffect(() => {
    const onOpenLightbox = (event: Event) => {
      const detail = (event as CustomEvent<{ attachmentId?: string }>).detail;
      if (detail?.attachmentId) {
        setActiveLightboxId(detail.attachmentId);
      }
    };
    window.addEventListener('research-open-image-lightbox', onOpenLightbox);
    return () => {
      window.removeEventListener('research-open-image-lightbox', onOpenLightbox);
    };
  }, []);

  const modalBlockingSelection =
    Boolean(addNoteSheetSnap) || Boolean(attachRefSheetSnap);

  const extensions = useMemo(() => createResearchEditorExtensions(), []);
  const initialDoc = useMemo(
    () =>
      resolveInitialTipTapDoc(
        initialReport.contentJson,
        initialReport.plainText
      ),
    // Initialize content cleanly per loaded report ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialReport.clientId]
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
      setDocSnapshot(activeEditor.getJSON());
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

  useEffect(() => {
    setSidebarFolders(folders);
  }, [folders, setSidebarFolders]);

  // Keep workspace synchronized with background server pulls while idle
  const syncedVersionKeyRef = useRef(
    `${initialReport.clientId}:${initialReport.version}:${initialReport.updatedAt}`
  );
  useEffect(() => {
    const incomingKey = `${initialReport.clientId}:${initialReport.version}:${initialReport.updatedAt}`;
    if (incomingKey === syncedVersionKeyRef.current) return;
    syncedVersionKeyRef.current = incomingKey;

    setReport(initialReport);
    if (!isEditing && !hasUnsavedChanges) {
      setTitle(initialReport.title);
      setFolderId(initialReport.folderId ?? '');
      setStatus(initialReport.status);
      setSummary(initialReport.summary);
      setTagsRaw(initialReport.tags.join('، '));
      const nextDoc = resolveInitialTipTapDoc(
        initialReport.contentJson,
        initialReport.plainText
      );
      setDocSnapshot(nextDoc);
      if (editor) {
        editor.commands.setContent(nextDoc);
      }
    }
  }, [initialReport, isEditing, hasUnsavedChanges, editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(isEditing);
    if (!isEditing) {
      setSelectionSnap(null);
    }
  }, [editor, isEditing]);

  // Native Read-Mode selection listener mapping DOM ranges safely back to ProseMirror offsets
  useEffect(() => {
    if (!editor) return;

    const handleSelectionChange = () => {
      if (isEditingRef.current || modalBlockingRef.current) return;

      const domSelection = window.getSelection();
      if (!domSelection || domSelection.rangeCount === 0 || domSelection.isCollapsed) {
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
        const rawEnd = editor.view.posAtDOM(range.endContainer, range.endOffset);
        const docMax = editor.state.doc.content.size;
        const from = Math.max(0, Math.min(docMax, Math.min(rawStart, rawEnd)));
        const to = Math.max(0, Math.min(docMax, Math.max(rawStart, rawEnd)));

        if (to > from) {
          setSelectionSnap({ text: selectedText, from, to });
        }
      } catch {
        // Fallback when selection spans custom non-editable chrome nodes cleanly
        setSelectionSnap({ text: selectedText, from: 0, to: 0 });
      }
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [editor]);

  // Subtle top reading progress bar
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

  const tocHeadings = useMemo(
    () => extractTocHeadings(docSnapshot),
    [docSnapshot]
  );

  const highlightSnippets = useMemo(
    () => extractHighlightsSummary(docSnapshot),
    [docSnapshot]
  );

  const patchReport = useCallback(
    async (
      payload: Partial<{
        folderId: string | null;
        title: string;
        summary: string;
        structuredSummary: StructuredSummary | null;
        tags: string[];
        status: ReportStatus;
        contentJson: unknown;
        plainText: string;
        references: ReportReferenceItem[];
        notes: ReportNoteItem[];
        attachments: ReportAttachmentItem[];
        recallCards: RecallCardItem[];
        lastReviewedAt: string | null;
        personalDecision: string;
        relatedReportIds: string[];
        isArchived: boolean;
      }>,
      successMsg?: string
    ): Promise<ReportItem | null> => {
      if (!user?.id) {
        showToast('يرجى تسجيل الدخول أولًا.', 'error');
        return null;
      }

      try {
        const updated = await patchReportLocalFirst({
          userId: user.id,
          clientId: report.clientId,
          patch: payload,
        });

        if (!updated) {
          showToast('تعذر حفظ التغييرات محليًا.', 'error');
          return null;
        }

        syncedVersionKeyRef.current = `${updated.clientId}:${updated.version}:${updated.updatedAt}`;
        setReport(updated);
        audioPlayer.refreshActiveReportContent(updated);
        if (successMsg) {
          showToast(successMsg, 'success');
        }
        return updated;
      } catch {
        showToast('حدث خطأ أثناء الحفظ المحلي.', 'error');
        return null;
      }
    },
    [audioPlayer, report.clientId, showToast, user?.id]
  );

  async function handleSaveReport(finishEditing = false) {
    if (!editor || saving) return;
    if (title.trim().length < 2) {
      showToast('عنوان التقرير يجب أن لا يقل عن حرفين.', 'error');
      return;
    }

    const tags = Array.from(
      new Set(
        tagsRaw
          .split(/[,،]/)
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );

    const contentJson = editor.getJSON();
    const plainText = editor.getText();
    setDocSnapshot(contentJson);

    setSaving(true);
    const statusBecameCompleted =
      status === 'completed' && report.status !== 'completed';
    const updated = await patchReport(
      {
        title: title.trim(),
        folderId: folderId || null,
        status,
        summary: summary.trim(),
        tags,
        contentJson,
        plainText,
      },
      statusBecameCompleted
        ? 'تم إكمال التقرير ونقله إلى الأرشيف ✓'
        : finishEditing
        ? 'تم الحفظ والعودة لوضع القراءة.'
        : 'تم حفظ التقرير.'
    );
    setSaving(false);

    if (updated) {
      setHasUnsavedChanges(false);
      if (finishEditing) {
        setIsEditing(false);
        setMetadataOpen(false);
      }
    }
  }

  async function handleSaveMetadataQuick(e: React.FormEvent) {
    e.preventDefault();
    await handleSaveReport(false);
    setMetadataOpen(false);
  }

  async function handleCopyForAI(snap: SelectionSnapshot) {
    const prompt = `سياق من تقرير: ${report.title}\nالنص المحدد:\n"${snap.text}"\n\nاشرحلي الجزء ده بالتفصيل:`;
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('تم النسخ جاهز للـ AI', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي للحافظة.', 'error');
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

  async function handleQuickHighlight(
    snap: SelectionSnapshot,
    color: string | null
  ) {
    if (!editor) return;
    if (snap.to <= snap.from) {
      showToast('حدّد نصًا داخل متن التقرير للتمييز.', 'info');
      return;
    }

    const wasEditable = editor.isEditable;
    if (!wasEditable) {
      editor.setEditable(true);
    }

    const chain = editor
      .chain()
      .setTextSelection({ from: snap.from, to: snap.to });
    if (color) {
      chain.setHighlight({ color }).run();
    } else {
      chain.unsetHighlight().run();
    }

    const nextJson = editor.getJSON();
    const nextPlain = editor.getText();
    setDocSnapshot(nextJson);

    if (!wasEditable) {
      editor.setEditable(false);
      window.getSelection()?.removeAllRanges();
      setSelectionSnap(null);
      await patchReport(
        { contentJson: nextJson, plainText: nextPlain },
        color ? 'تم تمييز النص وحفظه.' : 'تمت إزالة التمييز وحفظ التغيير.'
      );
    } else {
      setHasUnsavedChanges(true);
      showToast(color ? 'تم تمييز النص.' : 'تمت إزالة التمييز.', 'success');
    }
  }

  async function handleSaveQuoteNote(payload: {
    quote: string;
    noteText: string;
    color: string;
  }) {
    setSheetSaving(true);
    const now = new Date().toISOString();
    const newNote: ReportNoteItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}`,
      quote: payload.quote,
      noteText: payload.noteText,
      color: payload.color,
      createdAt: now,
      updatedAt: now,
    };

    const updated = await patchReport(
      { notes: [newNote, ...report.notes] },
      'تمت إضافة الملاحظة وحفظها في التقرير.'
    );
    setSheetSaving(false);
    if (updated) {
      setAddNoteSheetSnap(null);
      setSelectionSnap(null);
      window.getSelection()?.removeAllRanges();
    }
  }

  async function applyReferenceMarkAndPersist(
    snap: SelectionSnapshot,
    ref: ReportReferenceItem,
    nextReferences: ReportReferenceItem[]
  ) {
    if (!editor) return;
    const wasEditable = editor.isEditable;
    if (!wasEditable) {
      editor.setEditable(true);
    }

    const linkHref = ref.url || `#ref-${ref.id}`;
    if (snap.to > snap.from) {
      editor
        .chain()
        .setTextSelection({ from: snap.from, to: snap.to })
        .setMark('link', { href: linkHref, refId: ref.id })
        .run();
    }

    const nextJson = editor.getJSON();
    const nextPlain = editor.getText();
    setDocSnapshot(nextJson);

    if (!wasEditable) {
      editor.setEditable(false);
    }

    setSheetSaving(true);
    const updated = await patchReport(
      {
        references: nextReferences,
        contentJson: nextJson,
        plainText: nextPlain,
      },
      'تم ربط النص بالمصدر وحفظ التقرير.'
    );
    setSheetSaving(false);

    if (updated) {
      setHasUnsavedChanges(false);
      setAttachRefSheetSnap(null);
      setSelectionSnap(null);
      window.getSelection()?.removeAllRanges();
    }
  }

  async function handleSelectExistingReference(ref: ReportReferenceItem) {
    if (!attachRefSheetSnap) return;
    await applyReferenceMarkAndPersist(
      attachRefSheetSnap,
      ref,
      report.references
    );
  }

  async function handleCreateAndAttachReference(payload: {
    title: string;
    url: string;
    type: ReferenceType;
    summary: string;
  }) {
    if (!attachRefSheetSnap) return;
    const createdRef: ReportReferenceItem = {
      id:
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}`,
      title: payload.title,
      url: payload.url,
      type: payload.type,
      summary: payload.summary,
      createdAt: new Date().toISOString(),
    };
    await applyReferenceMarkAndPersist(attachRefSheetSnap, createdRef, [
      createdRef,
      ...report.references,
    ]);
  }

  function handleProseClick(e: React.MouseEvent<HTMLDivElement>) {
    const anchor = (e.target as HTMLElement).closest('a');
    if (!anchor) return;

    e.preventDefault();
    if (isEditing) return;

    const refId = anchor.getAttribute('data-ref-id');
    const href = anchor.getAttribute('href') ?? '';
    const matched =
      report.references.find((r) => r.id === refId) ??
      (href && !href.startsWith('#')
        ? report.references.find((r) => r.url === href)
        : undefined) ??
      null;

    setPreviewRefState({ reference: matched, href });
  }

  function jumpToHeading(headingIndex: number) {
    setTocOpen(false);
    const container = editorContainerRef.current;
    if (!container) return;
    const headings = container.querySelectorAll('h1, h2, h3');
    const target = headings[headingIndex];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleAppendImport(
    payload: ConvertedReportPayload
  ): Promise<boolean> {
    const currentDoc: TipTapNode = editor
      ? (editor.getJSON() as TipTapNode)
      : resolveInitialTipTapDoc(report.contentJson, report.plainText);

    const existingBlocks = Array.isArray(currentDoc.content)
      ? currentDoc.content
      : [];
    const mergedDoc: TipTapNode = {
      type: 'doc',
      content: [...existingBlocks, ...payload.appendedBlocks],
    };

    const mergedNotes = [...report.notes, ...payload.notes];
    const mergedTags = Array.from(new Set([...report.tags, ...payload.tags]));
    const mergedAttachments = [
      ...reportAttachments,
      ...(payload.attachments ?? []),
    ];
    const mergedRecallCards = [
      ...(report.recallCards ?? []),
      ...(payload.recallCards ?? []),
    ];
    const nextPlainText = extractPlainTextFromTipTapDoc(mergedDoc);

    const updated = await patchReport(
      {
        contentJson: mergedDoc,
        plainText: nextPlainText,
        references: payload.mergedReferences,
        notes: mergedNotes,
        tags: mergedTags,
        attachments: mergedAttachments,
        recallCards: mergedRecallCards,
      },
      'تم إلحاق الفقرات والمصادر للتقرير بنجاح.'
    );

    if (updated) {
      if (editor) {
        editor.commands.setContent(mergedDoc);
      }
      setDocSnapshot(mergedDoc);
      setTagsRaw(mergedTags.join('، '));
      setHasUnsavedChanges(false);
      setAppendImportOpen(false);
      return true;
    }

    return false;
  }

  function insertImageNodeInEditor(att: ReportAttachmentItem): {
    contentJson?: unknown;
    plainText?: string;
  } {
    if (!editor) return {};
    const wasEditable = editor.isEditable;
    if (!wasEditable) editor.setEditable(true);

    const srcFallback = att.fileId
      ? `/api/media/${encodeURIComponent(att.fileId)}`
      : att.externalUrl || `/offline-media/${encodeURIComponent(att.id)}`;

    editor
      .chain()
      .focus()
      .insertContent({
        type: 'image',
        attrs: {
          src: srcFallback,
          alt: att.title,
          title: att.caption || att.title,
          attachmentId: att.id,
        },
      })
      .run();

    const nextJson = editor.getJSON();
    const nextPlain = editor.getText();
    setDocSnapshot(nextJson);
    if (!wasEditable) editor.setEditable(false);

    return { contentJson: nextJson, plainText: nextPlain };
  }

  async function handleAttachmentAdded(
    att: ReportAttachmentItem,
    insertInline: boolean
  ) {
    const nextAttachments = [att, ...reportAttachments];
    const editorPatch = insertInline ? insertImageNodeInEditor(att) : {};
    await patchReport(
      {
        attachments: nextAttachments,
        ...editorPatch,
      },
      insertInline
        ? 'تم حفظ المرفق وإدراج الصورة داخل التقرير.'
        : 'تمت إضافة المرفق بنجاح.'
    );
  }

  async function handleDeleteAttachment(att: ReportAttachmentItem) {
    const nextAttachments = reportAttachments.filter((a) => a.id !== att.id);
    await patchReport({ attachments: nextAttachments }, 'تم حذف المرفق.');
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      if (att.r2Key) {
        void fetch('/api/media/object', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ r2Key: att.r2Key }),
        }).catch(() => {});
      }
      if (att.fileId) {
        void fetch(`/api/media/${encodeURIComponent(att.fileId)}`, {
          method: 'DELETE',
        }).catch(() => {});
      }
    }
  }

  function openAttachmentViewer(att: ReportAttachmentItem) {
    setAttachmentsOpen(false);
    if (att.kind === 'pdf' || att.kind === 'pdf_link') {
      setActivePdfAttachment(att);
      return;
    }
    if (att.kind === 'image' || att.kind === 'image_link') {
      setActiveLightboxId(att.id);
      return;
    }
    if (att.kind === 'video_link') {
      setActiveVideoAttachment(att);
      return;
    }
    if (att.kind === 'audio') {
      void audioPlayer.playAudioAttachment(att, report.title);
    }
  }

  const fullExportDoc = useMemo(
    () => resolveInitialTipTapDoc(docSnapshot, report.plainText),
    [docSnapshot, report.plainText]
  );

  const exportReportSnapshot = useMemo<ReportItem>(
    () => ({
      ...report,
      title,
      folderId: folderId || null,
      status,
      summary,
    }),
    [report, title, folderId, status, summary]
  );

  const reportAudioMap = useLiveReportAudioMap(user?.id, report.clientId);
  const speakableBlocks = useMemo(
    () =>
      extractSpeakableBlocks(
        {
          title,
          summary,
          contentJson: fullExportDoc,
          plainText: report.plainText,
        },
        {
          includeCodeCue: audioPlayer.prefs.includeCodeCue,
          includeSummary: true,
        }
      ),
    [
      title,
      summary,
      fullExportDoc,
      report.plainText,
      audioPlayer.prefs.includeCodeCue,
    ]
  );
  const cachedAudioCount = useMemo(
    () =>
      speakableBlocks.filter((b) => {
        const seg = reportAudioMap.get(b.nodeId);
        return seg && seg.contentHash === b.contentHash;
      }).length,
    [reportAudioMap, speakableBlocks]
  );

  useEffect(() => {
    setSavedResumeIdx(getSavedAudioResumeIndex(report.clientId));
  }, [report.clientId]);

  // Zero-Collision guard: inform global AudioMiniPlayer whenever MobileSelectionDock is visible
  useEffect(() => {
    const visible = Boolean(!modalBlockingSelection && selectionSnap);
    audioPlayer.setSelectionDockVisible(visible);
    return () => {
      audioPlayer.setSelectionDockVisible(false);
    };
  }, [audioPlayer, modalBlockingSelection, selectionSnap]);

  // Highlight currently spoken paragraph cleanly in DOM & auto-follow without fighting user scroll
  const isPlayingThisReport =
    audioPlayer.activeSessionKind === 'report' &&
    audioPlayer.activeReportId === report.clientId &&
    audioPlayer.status !== 'idle';

  const scrollToActiveSpeakingBlock = useCallback(() => {
    const container = editorContainerRef.current;
    const docIdx = audioPlayer.currentBlock?.docChildIndex;
    if (!container || docIdx === null || docIdx === undefined) return;
    const prose = container.querySelector('.ProseMirror');
    const target = prose?.children[docIdx] as HTMLElement | undefined;
    if (!target) return;

    lastProgrammaticScrollAtRef.current = Date.now();
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [audioPlayer.currentBlock?.docChildIndex]);

  useEffect(() => {
    const container = editorContainerRef.current;
    const prose = container?.querySelector('.ProseMirror');
    if (!prose) return;

    const children = Array.from(prose.children) as HTMLElement[];
    for (const child of children) {
      child.removeAttribute('data-speaking');
    }

    if (
      !isPlayingThisReport ||
      audioPlayer.currentBlock?.docChildIndex === null ||
      audioPlayer.currentBlock?.docChildIndex === undefined
    ) {
      return;
    }

    const activeEl = children[audioPlayer.currentBlock.docChildIndex];
    if (activeEl) {
      activeEl.setAttribute('data-speaking', 'true');
      if (
        audioPlayer.prefs.autoFollowScroll &&
        !audioPlayer.autoFollowPausedByUser
      ) {
        scrollToActiveSpeakingBlock();
      }
    }
  }, [
    isPlayingThisReport,
    audioPlayer.currentBlock?.docChildIndex,
    audioPlayer.prefs.autoFollowScroll,
    audioPlayer.autoFollowPausedByUser,
    scrollToActiveSpeakingBlock,
  ]);

  // Smart Yield Rule: manual wheel or touch scroll pauses auto-follow immediately
  useEffect(() => {
    if (!isPlayingThisReport || !audioPlayer.prefs.autoFollowScroll) return;

    const onUserScroll = () => {
      if (Date.now() - lastProgrammaticScrollAtRef.current < 850) return;
      if (!audioPlayer.autoFollowPausedByUser) {
        audioPlayer.setAutoFollowPausedByUser(true);
      }
    };

    window.addEventListener('wheel', onUserScroll, { passive: true });
    window.addEventListener('touchmove', onUserScroll, { passive: true });
    return () => {
      window.removeEventListener('wheel', onUserScroll);
      window.removeEventListener('touchmove', onUserScroll);
    };
  }, [
    isPlayingThisReport,
    audioPlayer,
    audioPlayer.prefs.autoFollowScroll,
    audioPlayer.autoFollowPausedByUser,
  ]);

  function handleHeaderListenToggle() {
    if (isPlayingThisReport) {
      if (
        audioPlayer.status === 'playing' ||
        audioPlayer.status === 'loading'
      ) {
        audioPlayer.pause();
      } else {
        void audioPlayer.resume();
      }
      return;
    }
    const startAt =
      savedResumeIdx !== null && savedResumeIdx < speakableBlocks.length
        ? savedResumeIdx
        : 0;
    void audioPlayer.playReport(exportReportSnapshot, startAt);
  }

  function handleOpenFullExport() {
    setExportStudioState({
      open: true,
      mode: 'full',
      sectionIds: undefined,
      selectionDoc: null,
      selectionPreviewText: '',
    });
  }

  function handleExportTocSection(headingIndex: number) {
    const sections = splitReportIntoSections(fullExportDoc);
    const sectionIds = getSectionIdsForTocHeading(
      fullExportDoc,
      sections,
      headingIndex
    );
    setTocOpen(false);
    setExportStudioState({
      open: true,
      mode: 'sections',
      sectionIds,
      selectionDoc: null,
      selectionPreviewText: '',
    });
  }

  function handleExportSelectionPdf(snap: SelectionSnapshot) {
    const selectionDoc = extractSelectionExportDoc(
      editor,
      snap.from,
      snap.to,
      snap.text
    );
    setSelectionSnap(null);
    setExportStudioState({
      open: true,
      mode: 'selection',
      sectionIds: undefined,
      selectionDoc,
      selectionPreviewText: snap.text,
    });
  }

  async function handleSoftDelete() {
    if (!user?.id || deleting) return;
    setDeleting(true);
    try {
      await softDeleteReportLocalFirst({
        userId: user.id,
        clientId: report.clientId,
      });
      showToast('تم نقل التقرير إلى سجل المحذوفات محليًا.', 'success');
      router.push('/');
    } catch {
      showToast('تعذر حذف التقرير محليًا.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const activeFolder = folders.find(
    (f) => f.clientId === report.folderId || f._id === report.folderId
  );
  const statusMeta = REPORT_STATUS_META[status] ?? REPORT_STATUS_META.new;
  const archived = isReportArchived(report);

  async function handleToggleArchive() {
    if (archived) {
      const nextStatus: ReportStatus = status === 'completed' ? 'studying' : status;
      setStatus(nextStatus);
      await patchReport(
        { isArchived: false, status: nextStatus },
        'تم إرجاع التقرير إلى قائمة المذاكرة النشطة ✓'
      );
    } else {
      setStatus('completed');
      await patchReport(
        { status: 'completed', isArchived: true },
        '🎉 تم إكمال التقرير ونقله إلى الأرشيف ✓'
      );
    }
  }

  return (
    <div
      className={
        focusMode
          ? 'mx-auto max-w-3xl pt-12 space-y-5'
          : 'mx-auto max-w-6xl space-y-5'
      }
    >
      {/* Reading Progress Hairline Bar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 z-20 h-0.5 bg-transparent ${
          focusMode ? 'top-0' : 'top-16'
        }`}
      >
        <div
          className="h-full bg-[#0F766E] transition-[width] duration-150 dark:bg-[#14B8A6]"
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

      {/* Top Breadcrumb + Mode Toggle Bar */}
      {!focusMode && (
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[#4B5563] hover:text-[#111827] dark:text-[#9CA3AF] dark:hover:text-[#F3F4F6]"
        >
          <ArrowRight className="h-4 w-4 ltr:rotate-180" />
          <span>العودة للتقارير</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
              تغييرات غير محفوظة
            </span>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleHeaderListenToggle}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                isPlayingThisReport
                  ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                  : 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]'
              }`}
            >
              {isPlayingThisReport && audioPlayer.status === 'playing' ? (
                <Pause className="h-4 w-4 shrink-0" />
              ) : (
                <Headphones
                  className={`h-4 w-4 shrink-0 ${
                    isPlayingThisReport
                      ? ''
                      : 'text-[#0F766E] dark:text-[#14B8A6]'
                  }`}
                />
              )}
              <span>
                {isPlayingThisReport && audioPlayer.status === 'playing'
                  ? 'إيقاف مؤقت'
                  : 'استماع'}
              </span>
              {cachedAudioCount > 0 && (
                <span
                  className={`hidden sm:inline rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    isPlayingThisReport
                      ? 'bg-white/20 text-white dark:bg-black/20 dark:text-[#0B0D11]'
                      : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                  }`}
                >
                  أوفلاين ✓
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => audioPlayer.openAudioStudio(exportReportSnapshot)}
              aria-label="استوديو الصوت الأوفلاين والإعدادات"
              title="استوديو الصوت الأوفلاين"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]"
            >
              <Sliders className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExportHubOpen(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <FileDown className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>تصدير</span>
          </button>

          {!isEditing ? (
            <>
              <button
                type="button"
                onClick={() => setFocusMode(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#0F766E]/10 px-3.5 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
              >
                <Maximize2 className="h-4 w-4 shrink-0" />
                <span>وضع التركيز</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                <Edit3 className="h-4 w-4" />
                <span>وضع التعديل</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveReport(false)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#0F766E]/35 bg-[#0F766E]/10 px-3.5 text-sm font-semibold text-[#0F766E] dark:border-[#14B8A6]/40 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
                >
                  <Save className="h-4 w-4" />
                  <span className="hidden sm:inline">حفظ</span>
                </button>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveReport(true)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>حفظ وإنهاء التعديل</span>
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Focused Clean Title Only when in Focus Mode */}
      {focusMode && (
        <header className="px-1">
          <h1
            dir="auto"
            className="text-2xl sm:text-3xl font-extrabold leading-snug text-[#111827] dark:text-[#F3F4F6]"
          >
            {title}
          </h1>
        </header>
      )}

      {/* Report Header Card */}
      {!focusMode && (
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-6 dark:border-[#262B38] dark:bg-[#12151C] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 text-xs font-medium text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activeFolder?.color ?? '#9CA3AF' }}
              />
              <span>{activeFolder?.name ?? 'غير مصنف'}</span>
            </span>

            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${statusMeta.badgeClass}`}
            >
              {statusMeta.label}
            </span>

            {archived && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#0F766E]/30 bg-[#0F766E]/10 px-2.5 py-1 text-xs font-semibold text-[#0F766E] dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
                <Archive className="h-3 w-3" />
                <span>في الأرشيف</span>
              </span>
            )}

            <span className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
              إصدار {report.version} • {formatArabicDate(report.updatedAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleToggleArchive()}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs sm:text-sm font-semibold transition-colors ${
                archived
                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
              }`}
            >
              {archived ? (
                <>
                  <ArchiveRestore className="h-4 w-4 shrink-0" />
                  <span>إرجاع للمذاكرة</span>
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4 shrink-0" />
                  <span>خلّصته (أرشفة)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMetadataOpen((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>البيانات</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="حذف التقرير"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        <h1
          dir="auto"
          className="text-xl sm:text-2xl font-bold leading-snug text-[#111827] dark:text-[#F3F4F6]"
        >
          {title}
        </h1>

        {summary && !metadataOpen && !report.structuredSummary && (
          <p
            dir="auto"
            className="text-sm leading-relaxed text-[#4B5563] dark:text-[#9CA3AF]"
          >
            {summary}
          </p>
        )}

        {report.tags.length > 0 && !metadataOpen && (
          <div className="flex flex-wrap gap-1.5">
            {report.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-lg bg-[#F3F4F6] px-2.5 py-0.5 text-xs text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Collapsible Metadata Editor */}
        {metadataOpen && (
          <form
            onSubmit={handleSaveMetadataQuick}
            className="mt-3 space-y-3 border-t border-[#E5E7EB] pt-4 dark:border-[#262B38]"
          >
            <div className="space-y-1">
              <label htmlFor="meta-title" className="block text-sm font-medium">
                عنوان التقرير
              </label>
              <input
                id="meta-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3.5 text-base font-semibold dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="meta-folder" className="block text-sm font-medium">
                  المجلد
                </label>
                <select
                  id="meta-folder"
                  value={folderId}
                  onChange={(e) => {
                    setFolderId(e.target.value);
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                >
                  <option value="">غير مصنف</option>
                  {folders.map((folder) => (
                    <option key={folder.clientId} value={folder.clientId}>
                      {folder.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="meta-status" className="block text-sm font-medium">
                  حالة القراءة
                </label>
                <select
                  id="meta-status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as ReportStatus);
                    setHasUnsavedChanges(true);
                  }}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
                >
                  <option value="new">جديد</option>
                  <option value="studying">قيد الدراسة</option>
                  <option value="completed">مكتمل</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="meta-summary" className="block text-sm font-medium">
                الملخص
              </label>
              <textarea
                id="meta-summary"
                rows={2}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                className="w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="meta-tags" className="block text-sm font-medium">
                الوسوم (مفصولة بفاصلة)
              </label>
              <input
                id="meta-tags"
                type="text"
                value={tagsRaw}
                onChange={(e) => {
                  setTagsRaw(e.target.value);
                  setHasUnsavedChanges(true);
                }}
                className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-base dark:border-[#2E3545] dark:bg-[#1A1E28]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMetadataOpen(false)}
                className="min-h-11 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
              >
                إغلاق
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-xl bg-[#0F766E] px-5 text-sm font-semibold text-white dark:bg-[#14B8A6] dark:text-[#0B0D11]"
              >
                حفظ البيانات
              </button>
            </div>
          </form>
        )}

        {/* Study Toolbar Pills: Auto-TOC (mobile), Highlights Summary, References, Notes */}
        <div className="flex items-center gap-2 overflow-x-auto border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] xl:hidden dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <ListTree className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>الفهرس ({tocHeadings.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setHighlightsOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <Highlighter className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>ملخص الهايلايتس ({highlightSnippets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setReferencesOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <Bookmark className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>المصادر ({report.references.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <StickyNote className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>الملاحظات ({report.notes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setAttachmentsOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <Paperclip className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>المرفقات والوسائط ({reportAttachments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAppendAiPrefillText(undefined);
              setAppendImportOpen(true);
            }}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#0F766E]/10 px-3.5 text-xs sm:text-sm font-semibold text-[#0F766E] hover:bg-[#0F766E]/15 dark:border-[#14B8A6]/35 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>إضافة أجزاء بالـ AI</span>
          </button>

          <button
            type="button"
            onClick={() => setFileAppendOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs sm:text-sm font-medium text-[#111827] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
          >
            <FileUp className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>إضافة من ملف (.txt / .json)</span>
          </button>

          {savedResumeIdx !== null &&
            savedResumeIdx > 0 &&
            savedResumeIdx < speakableBlocks.length &&
            !isPlayingThisReport && (
              <button
                type="button"
                onClick={() =>
                  void audioPlayer.playReport(
                    exportReportSnapshot,
                    savedResumeIdx
                  )
                }
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <Play className="h-3.5 w-3.5 shrink-0" />
                <span className="tabular-nums">
                  استكمال الاستماع (فقرة {savedResumeIdx + 1})
                </span>
              </button>
            )}
        </div>
      </section>
      )}

      {/* Collapsible Structured AI/Manual Summary Card */}
      {!focusMode && (
      <ReportSummaryCard
        report={exportReportSnapshot}
        onOpenAiSummary={() => setAiSummaryOpen(true)}
        onSaveSummary={async (nextStructured) => {
          setSummary(nextStructured.tldr);
          await patchReport(
            {
              structuredSummary: nextStructured,
              summary: nextStructured.tldr,
            },
            'تم حفظ ملخص التقرير بنجاح ✓'
          );
        }}
        onListenSummary={(speakText) => {
          void audioPlayer.playSelection(speakText, `ملخص: ${title}`);
        }}
      />
      )}

      {/* Main Content + Desktop Auto-TOC */}
      <div className="flex items-start gap-6 min-w-0">
        <div className="flex-1 min-w-0 space-y-3">
          {isEditing && !focusMode && (
            <EditorToolbar
              editor={editor}
              onInsertImage={() => {
                setAddAttachmentFromToolbar(true);
                setAddAttachmentOpen(true);
              }}
            />
          )}

          <div
            ref={editorContainerRef}
            onClick={handleProseClick}
            className={`relative rounded-2xl border bg-white transition-colors dark:bg-[#12151C] ${
              focusMode
                ? 'px-5 py-6 sm:px-10 sm:py-9 border-[#E5E7EB]/80 shadow-xs dark:border-[#262B38]/80'
                : isEditing
                ? 'p-5 sm:p-8 border-[#0F766E]/50 ring-2 ring-[#0F766E]/10 dark:border-[#14B8A6]/50 dark:ring-[#14B8A6]/10'
                : 'ps-12 pe-4 py-5 sm:ps-14 sm:pe-8 sm:py-8 border-[#E5E7EB] dark:border-[#262B38]'
            }`}
          >
            {editor && !focusMode && (
              <ParagraphAudioRail
                editorContainerRef={editorContainerRef}
                report={exportReportSnapshot}
                blocks={speakableBlocks}
                isEditing={isEditing}
              />
            )}

            {!editor ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-6 w-2/3 rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
                <div className="h-4 w-full rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
                <div className="h-4 w-5/6 rounded-lg bg-[#F3F4F6] dark:bg-[#1A1E28]" />
              </div>
            ) : (
              <EditorContent editor={editor} />
            )}
          </div>

          {isPlayingThisReport && audioPlayer.autoFollowPausedByUser && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  audioPlayer.setAutoFollowPausedByUser(false);
                  scrollToActiveSpeakingBlock();
                }}
                className="fixed top-[calc(4.4rem+env(safe-area-inset-top))] z-30 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#0F766E]/40 bg-white/95 px-4 text-xs font-bold text-[#0F766E] shadow-lg backdrop-blur-md hover:bg-[#F0FDFA] dark:border-[#14B8A6]/40 dark:bg-[#12151C]/95 dark:text-[#14B8A6]"
              >
                <Volume2 className="h-4 w-4" />
                <span>العودة للفقرة المقروءة</span>
              </button>
            </div>
          )}

          {/* Personal Practical Decision / Conclusion Box (Editable Even in Read Mode) */}
          {!focusMode && (
          <>
          <PersonalDecisionCard
            value={report.personalDecision ?? ''}
            onSave={async (nextValue) => {
              await patchReport(
                { personalDecision: nextValue },
                'تم حفظ الخلاصة العملية والقرار ✓'
              );
            }}
          />

          {/* Active Recall Flip Cards & Quick Quiz */}
          <ActiveRecallSection
            cards={report.recallCards ?? []}
            lastReviewedAt={report.lastReviewedAt ?? null}
            onUpdateCards={async (nextCards, nextReviewedAt) => {
              await patchReport(
                {
                  recallCards: nextCards,
                  ...(nextReviewedAt !== undefined
                    ? { lastReviewedAt: nextReviewedAt }
                    : {}),
                },
                nextReviewedAt !== undefined
                  ? 'تم تسجيل مراجعة التقرير اليوم ✓'
                  : undefined
              );
            }}
          />

          {/* Bidirectional Related Reports */}
          <RelatedReportsCard
            currentReport={report}
            allReports={allUserReports}
            onLinkReport={async (targetClientId) => {
              if (!user?.id) return;
              await linkReportsBidirectionalLocalFirst({
                userId: user.id,
                sourceClientId: report.clientId,
                targetClientId,
              });
              showToast('تم ربط التقريرين بشكل متبادل ✓', 'success');
            }}
            onUnlinkReport={async (targetClientId) => {
              if (!user?.id) return;
              await unlinkReportsBidirectionalLocalFirst({
                userId: user.id,
                sourceClientId: report.clientId,
                targetClientId,
              });
              showToast('تم فك الارتباط بين التقريرين.', 'info');
            }}
          />
          </>
          )}
        </div>

        {/* Desktop Sticky Auto-TOC Side Panel */}
        {!focusMode && (
        <aside
          aria-label="فهرس المحتويات"
          className="hidden xl:flex xl:w-72 shrink-0 flex-col gap-4 sticky top-20 rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]"
        >
          <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2.5 dark:border-[#262B38]">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ListTree className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
              <span>فهرس التقرير</span>
            </h2>
            <span className="text-xs tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
              {tocHeadings.length}
            </span>
          </div>

          <div className="max-h-[52dvh] overflow-y-auto">
            <TocListContent
              headings={tocHeadings}
              onJump={jumpToHeading}
              onExportSection={handleExportTocSection}
            />
          </div>
        </aside>
        )}
      </div>

      {/* Anti-Collision Bottom Selection Dock */}
      <MobileSelectionDock
        selection={modalBlockingSelection ? null : selectionSnap}
        isEditing={isEditing}
        editor={editor}
        onDismiss={() => {
          setSelectionSnap(null);
          window.getSelection()?.removeAllRanges();
        }}
        onCopyForAI={handleCopyForAI}
        onCopyPlain={handleCopyPlain}
        onAddNote={(snap) => setAddNoteSheetSnap(snap)}
        onAttachRef={(snap) => setAttachRefSheetSnap(snap)}
        onQuickHighlight={handleQuickHighlight}
        onExportSelectionPdf={handleExportSelectionPdf}
        onListenSelection={(snap) =>
          void audioPlayer.playSelection(snap.text, title)
        }
      />

      {/* Selection Sheet 1: Add Quote Note */}
      <AddNoteSheet
        open={Boolean(addNoteSheetSnap)}
        quote={addNoteSheetSnap?.text ?? ''}
        saving={sheetSaving}
        onClose={() => setAddNoteSheetSnap(null)}
        onSave={handleSaveQuoteNote}
      />

      {/* Selection Sheet 2: Two-Tab Attach/Create Reference */}
      <AttachReferenceSheet
        open={Boolean(attachRefSheetSnap)}
        selectedText={attachRefSheetSnap?.text ?? ''}
        references={report.references}
        saving={sheetSaving}
        onClose={() => setAttachRefSheetSnap(null)}
        onSelectExisting={handleSelectExistingReference}
        onCreateAndAttach={handleCreateAndAttachReference}
      />

      {/* Inline Reference Link Offline Preview */}
      <ReferencePreviewSheet
        reference={previewRefState?.reference ?? null}
        fallbackHref={previewRefState?.href}
        onClose={() => setPreviewRefState(null)}
        onOpenReferencesDrawer={() => setReferencesOpen(true)}
      />

      {/* Mobile Auto-TOC Drawer */}
      <BottomSheet
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        title="فهرس التقرير التلقائي"
      >
        <TocListContent
          headings={tocHeadings}
          onJump={jumpToHeading}
          onExportSection={handleExportTocSection}
        />
      </BottomSheet>

      {/* Highlights Summary Drawer */}
      <BottomSheet
        open={highlightsOpen}
        onClose={() => setHighlightsOpen(false)}
        title="ملخص الهايلايتس"
        badge={`${highlightSnippets.length} فقرة مميزة`}
      >
        <HighlightsSummaryContent highlights={highlightSnippets} />
      </BottomSheet>

      {/* Dedicated References Drawer */}
      <BottomSheet
        open={referencesOpen}
        onClose={() => setReferencesOpen(false)}
        title={`المصادر والمراجع (${report.references.length})`}
        maxWidthClass="sm:max-w-xl"
      >
        <ReferencesDrawerContent
          references={report.references}
          onSaveList={async (nextRefs, msg) => {
            await patchReport({ references: nextRefs }, msg);
          }}
        />
      </BottomSheet>

      {/* Dedicated Notes Drawer */}
      <BottomSheet
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        title={`الملاحظات والاقتباسات (${report.notes.length})`}
        maxWidthClass="sm:max-w-xl"
      >
        <NotesDrawerContent
          notes={report.notes}
          onSaveList={async (nextNotes, msg) => {
            await patchReport({ notes: nextNotes }, msg);
          }}
        />
      </BottomSheet>

      {/* Attachments & Media Vault Drawer */}
      <BottomSheet
        open={attachmentsOpen}
        onClose={() => setAttachmentsOpen(false)}
        title={`المرفقات والوسائط (${reportAttachments.length})`}
        maxWidthClass="sm:max-w-2xl"
      >
        <AttachmentsDrawerContent
          userId={user?.id ?? ''}
          reportClientId={report.clientId}
          attachments={reportAttachments}
          mediaMap={mediaMap}
          onOpenAddSheet={() => {
            setAddAttachmentFromToolbar(false);
            setAddAttachmentOpen(true);
          }}
          onOpenViewer={openAttachmentViewer}
          onInsertImageIntoEditor={async (att) => {
            const editorPatch = insertImageNodeInEditor(att);
            await patchReport(editorPatch, 'تم إدراج الصورة داخل التقرير.');
            setAttachmentsOpen(false);
          }}
          onDeleteAttachment={handleDeleteAttachment}
        />
      </BottomSheet>

      {/* Add Image / PDF / Media Link Bottom Sheet */}
      <AddAttachmentSheet
        open={addAttachmentOpen}
        userId={user?.id ?? ''}
        reportClientId={report.clientId}
        canInsertInlineImage={addAttachmentFromToolbar || isEditing}
        onClose={() => setAddAttachmentOpen(false)}
        onAdded={handleAttachmentAdded}
      />

      {/* In-App Canvas PDF Reader (pdfjs-dist) */}
      <PdfViewerModal
        open={Boolean(activePdfAttachment)}
        userId={user?.id ?? ''}
        reportClientId={report.clientId}
        attachment={activePdfAttachment}
        cachedBlob={
          activePdfAttachment ? mediaMap.get(activePdfAttachment.id) : undefined
        }
        onClose={() => setActivePdfAttachment(null)}
        onAddPageNote={(pageNum) => {
          const titleLabel = activePdfAttachment?.title ?? 'PDF';
          setActivePdfAttachment(null);
          setAddNoteSheetSnap({
            text: `[PDF: ${titleLabel} — صفحة ${pageNum}]`,
            from: 0,
            to: 0,
          });
        }}
      />

      {/* Zoomable Image Lightbox */}
      <ImageLightboxModal
        open={Boolean(activeLightboxId)}
        userId={user?.id ?? ''}
        reportClientId={report.clientId}
        images={imageAttachments}
        activeId={activeLightboxId}
        mediaMap={mediaMap}
        onSelect={(id) => setActiveLightboxId(id)}
        onClose={() => setActiveLightboxId(null)}
      />

      {/* Smart Video Link Player + Offline Study Card */}
      <VideoViewerModal
        open={Boolean(activeVideoAttachment)}
        attachment={activeVideoAttachment}
        notes={report.notes}
        onClose={() => setActiveVideoAttachment(null)}
        onAddTimestampNote={async ({ quote, noteText }) => {
          const now = new Date().toISOString();
          const newNote: ReportNoteItem = {
            id:
              typeof crypto !== 'undefined' &&
              typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID()
                : `${Date.now()}`,
            quote,
            noteText,
            color: '#CCFBF1',
            createdAt: now,
            updatedAt: now,
          };
          await patchReport(
            { notes: [newNote, ...report.notes] },
            'تمت إضافة ملاحظة التوقيت وحفظها.'
          );
        }}
      />

      {/* Append AI Report Studio Modal */}
      <AiReportStudioModal
        open={appendImportOpen}
        mode="append"
        folders={folders}
        existingReportTitle={title}
        existingReferences={report.references}
        initialRawText={appendAiPrefillText}
        onClose={() => {
          setAppendImportOpen(false);
          setAppendAiPrefillText(undefined);
        }}
        onConfirmAppend={handleAppendImport}
      />

      {/* Append From File (.txt, .json, .md) Modal */}
      <ImportFileModal
        open={fileAppendOpen}
        mode="append"
        folders={folders}
        existingReportTitle={title}
        existingReferences={report.references}
        onClose={() => setFileAppendOpen(false)}
        onConfirmAppend={handleAppendImport}
        onHandoffToAiStudio={(raw) => {
          setAppendAiPrefillText(raw);
          setAppendImportOpen(true);
        }}
      />

      {/* Unified Multi-Format Export Hub (PDF, TXT, JSON, MD) */}
      <ExportHubModal
        open={exportHubOpen}
        onClose={() => setExportHubOpen(false)}
        report={exportReportSnapshot}
        folders={folders}
        fullDoc={fullExportDoc}
        onOpenPdfStudio={(sectionIds) => {
          setExportStudioState({
            open: true,
            mode: sectionIds && sectionIds.length > 0 ? 'sections' : 'full',
            sectionIds,
            selectionDoc: null,
            selectionPreviewText: '',
          });
        }}
      />

      {/* Smart AI Copy-Paste Report Summary Modal */}
      <AiSummaryModal
        open={aiSummaryOpen}
        report={exportReportSnapshot}
        onClose={() => setAiSummaryOpen(false)}
        onSaveStructuredSummary={async (nextStructured) => {
          setSummary(nextStructured.tldr);
          await patchReport({
            structuredSummary: nextStructured,
            summary: nextStructured.tldr,
          });
        }}
      />

      {/* Offline A4 Vector PDF Export Studio */}
      <ExportStudioModal
        open={exportStudioState.open}
        onClose={() =>
          setExportStudioState((prev) => ({ ...prev, open: false }))
        }
        report={exportReportSnapshot}
        folders={folders}
        fullDoc={fullExportDoc}
        initialMode={exportStudioState.mode}
        initialSectionIds={exportStudioState.sectionIds}
        selectionDoc={exportStudioState.selectionDoc}
        selectionPreviewText={exportStudioState.selectionPreviewText}
      />

      {/* Soft Delete Confirmation */}
      <BottomSheet
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="تأكيد حذف التقرير"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[#4B5563] dark:text-[#D1D5DB]">
            هل تريد بالتأكيد حذف التقرير «{report.title}»؟ سيتم نقله للمحذوفات
            بحالة Soft Delete دون فقدان سلامة المزامنة.
          </p>
          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
              className="min-h-11 flex-1 rounded-xl border border-[#E5E7EB] px-4 text-sm font-medium dark:border-[#262B38]"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleSoftDelete}
              className="min-h-11 flex-1 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'جاري الحذف...' : 'حذف التقرير'}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
