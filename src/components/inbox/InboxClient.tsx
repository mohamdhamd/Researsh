'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ExternalLink,
  FilePlus2,
  Image as ImageIcon,
  Inbox as InboxIcon,
  Link2,
  RotateCcw,
  Sparkles,
  StickyNote,
  Trash2,
  Zap,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { AiReportStudioModal } from '@/components/ai/AiReportStudioModal';
import {
  deriveDraftTitleFromInbox,
  formatInboxItemForAiPrompt,
  getInboxKindLabel,
} from '@/lib/inbox/url-extract';
import {
  type ConvertedReportPayload,
  extractPlainTextFromTipTapDoc,
} from '@/lib/import-to-tiptap';
import {
  createReportLocalFirst,
  hydrateWorkspaceIntoDexie,
  patchInboxItemLocalFirst,
  softDeleteInboxItemLocalFirst,
  useLiveUserFolders,
  useLiveUserInboxItems,
} from '@/lib/offline/repository';
import { getOfflineDb } from '@/lib/offline/db';
import type { TipTapNode } from '@/lib/tiptap-utils';
import type {
  FolderItem,
  InboxItem,
  InboxItemStatus,
  ReportAttachmentItem,
  ReportItem,
  ReportReferenceItem,
} from '@/types';

export interface InboxClientProps {
  userId: string;
  initialItems: InboxItem[];
  initialFolders: FolderItem[];
  initialReports: ReportItem[];
}

function makeUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatArabicRelative(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  return date.toLocaleDateString('ar-EG', {
    month: 'short',
    day: 'numeric',
  });
}

export function InboxClient({
  userId,
  initialItems,
  initialFolders,
  initialReports,
}: InboxClientProps) {
  const router = useRouter();
  const { openQuickCapture, showToast } = useAppContext();

  const [filterStatus, setFilterStatus] = useState<InboxItemStatus>('open');
  const [aiTargetItem, setAiTargetItem] = useState<InboxItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void hydrateWorkspaceIntoDexie(
      userId,
      initialFolders,
      initialReports,
      initialItems
    );
  }, [userId, initialFolders, initialReports, initialItems]);

  const items = useLiveUserInboxItems(userId, initialItems);
  const { folders } = useLiveUserFolders(userId, initialFolders);

  const counts = useMemo(() => {
    let open = 0;
    let converted = 0;
    let archived = 0;
    for (const item of items) {
      if (item.isDeleted) continue;
      if (item.status === 'converted') converted += 1;
      else if (item.status === 'archived') archived += 1;
      else open += 1;
    }
    return { open, converted, archived };
  }, [items]);

  const visibleItems = useMemo(
    () => items.filter((item) => !item.isDeleted && item.status === filterStatus),
    [items, filterStatus]
  );

  const buildInboxExtras = (item: InboxItem): {
    references: ReportReferenceItem[];
    attachments: ReportAttachmentItem[];
  } => {
    const now = new Date().toISOString();
    const references: ReportReferenceItem[] = item.url.trim()
      ? [
          {
            id: makeUuid(),
            title: item.url.trim(),
            url: item.url.trim(),
            type: 'article',
            summary: item.content.trim().slice(0, 180),
            createdAt: now,
          },
        ]
      : [];

    const attachments: ReportAttachmentItem[] = [];
    if (item.attachmentId || item.inlineThumbnail) {
      attachments.push({
        id: item.attachmentId || makeUuid(),
        kind: 'image',
        title: 'صورة ملتقطة من الوارد',
        caption: item.content.trim().slice(0, 180),
        mimeType: 'image/jpeg',
        createdAt: now,
      });
    }

    return { references, attachments };
  };

  const handleOpenAsDraft = async (item: InboxItem) => {
    setBusyId(item.clientId);
    try {
      const title = deriveDraftTitleFromInbox(item);
      const { references, attachments } = buildInboxExtras(item);

      const blocks: TipTapNode[] = [];
      if (item.content.trim()) {
        for (const line of item.content.trim().split(/\r?\n/)) {
          const clean = line.trim();
          if (clean) {
            blocks.push({
              type: 'paragraph',
              content: [{ type: 'text', text: clean }],
            });
          }
        }
      }
      if (item.url.trim()) {
        blocks.push({
          type: 'paragraph',
          content: [{ type: 'text', text: `الرابط المرجعي: ${item.url.trim()}` }],
        });
      }
      if (blocks.length === 0) {
        blocks.push({ type: 'paragraph' });
      }

      const contentJson: TipTapNode = {
        type: 'doc',
        content: blocks,
      };
      const plainText = extractPlainTextFromTipTapDoc(contentJson);

      const created = await createReportLocalFirst({
        userId,
        title,
        summary: item.content.trim().slice(0, 220),
        tags: [],
        status: 'new',
        contentJson,
        plainText,
        references,
        attachments,
      });

      if (item.attachmentId) {
        await getOfflineDb()
          .mediaBlobs.update(item.attachmentId, {
            reportClientId: created.clientId,
          })
          .catch(() => {});
      }

      await patchInboxItemLocalFirst({
        userId,
        clientId: item.clientId,
        patch: {
          status: 'converted',
          convertedReportClientId: created.clientId,
        },
      });

      showToast('تم تحويل الالتقاط إلى مسودة تقرير ✓', 'success');
      router.push(`/reports/${created.clientId}?edit=1`);
    } catch {
      showToast('تعذر إنشاء المسودة.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAiConvertConfirm = async (
    payload: ConvertedReportPayload & { folderId: string | null }
  ): Promise<boolean> => {
    if (!aiTargetItem) return false;
    try {
      const extras = buildInboxExtras(aiTargetItem);
      const existingUrls = new Set(
        payload.references.map((r) => r.url.trim()).filter(Boolean)
      );
      const mergedRefs = [
        ...payload.references,
        ...extras.references.filter(
          (r) => !existingUrls.has(r.url.trim())
        ),
      ];
      const mergedAtts = [...payload.attachments, ...extras.attachments];

      const created = await createReportLocalFirst({
        userId,
        folderId: payload.folderId,
        title: payload.title,
        summary: payload.summary,
        tags: payload.tags,
        status: payload.status,
        contentJson: payload.contentJson,
        plainText: payload.plainText,
        references: mergedRefs,
        notes: payload.notes,
        attachments: mergedAtts,
        recallCards: payload.recallCards,
      });

      if (aiTargetItem.attachmentId) {
        await getOfflineDb()
          .mediaBlobs.update(aiTargetItem.attachmentId, {
            reportClientId: created.clientId,
          })
          .catch(() => {});
      }

      await patchInboxItemLocalFirst({
        userId,
        clientId: aiTargetItem.clientId,
        patch: {
          status: 'converted',
          convertedReportClientId: created.clientId,
        },
      });

      setAiTargetItem(null);
      showToast('تم إنشاء التقرير من صندوق الوارد ✓', 'success');
      router.push(`/reports/${created.clientId}`);
      return true;
    } catch {
      showToast('تعذر تحويل العنصر لتقرير.', 'error');
      return false;
    }
  };

  const tabs: Array<{ key: InboxItemStatus; label: string; count: number }> = [
    { key: 'open', label: 'المفتوحة', count: counts.open },
    { key: 'converted', label: 'تم تحويلها', count: counts.converted },
    { key: 'archived', label: 'الأرشيف', count: counts.archived },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5 dark:border-[#262B38] dark:bg-[#12151C]">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]">
            <InboxIcon className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-[#111827] sm:text-xl dark:text-[#F3F4F6]">
              صندوق الوارد السريع
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280] dark:text-[#9CA3AF]">
              أفكارك وروابطك الملتقطة أوفلاين، جاهزة للتحويل لتقارير أبحاث متكاملة.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openQuickCapture}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white shadow-sm hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
        >
          <Zap className="h-4 w-4 shrink-0" />
          <span>التقاط جديد</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = filterStatus === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterStatus(tab.key)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors ${
                active
                  ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                  : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#D1D5DB]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                  active
                    ? 'bg-white/20 text-white dark:bg-black/20 dark:text-[#0B0D11]'
                    : 'bg-[#F3F4F6] text-[#4B5563] dark:bg-[#1A1E28] dark:text-[#9CA3AF]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Items List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-8 text-center dark:border-[#2E3545] dark:bg-[#12151C]">
          <InboxIcon className="mx-auto mb-3 h-10 w-10 text-[#9CA3AF]" />
          <p className="text-base font-bold text-[#111827] dark:text-[#F3F4F6]">
            {filterStatus === 'open'
              ? 'صندوق الوارد مفتوح ونظيف حاليًا'
              : filterStatus === 'converted'
              ? 'لا توجد عناصر محوّلة بعد'
              : 'الأرشيف فارغ'}
          </p>
          <p className="mt-1 text-sm text-[#6B7280] dark:text-[#9CA3AF]">
            اضغط «التقاط سريع» في أي وقت لتسجيل فكرة أو رابط في 5 ثوانٍ حتى بدون إنترنت.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleItems.map((item) => (
            <article
              key={item.clientId}
              className="flex flex-col justify-between gap-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs dark:border-[#262B38] dark:bg-[#12151C]"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-xs font-bold text-[#374151] dark:bg-[#1A1E28] dark:text-[#D1D5DB]">
                    {item.kind === 'link' ? (
                      <Link2 className="h-3.5 w-3.5 text-sky-600" />
                    ) : item.kind === 'image' ? (
                      <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <StickyNote className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    <span>{getInboxKindLabel(item.kind)}</span>
                  </span>

                  <span className="text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                    {formatArabicRelative(item.createdAt)}
                  </span>
                </div>

                {item.content.trim() && (
                  <p
                    dir="auto"
                    className="whitespace-pre-wrap text-sm leading-7 text-[#111827] dark:text-[#F3F4F6]"
                  >
                    {item.content}
                  </p>
                )}

                {item.url.trim() && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    dir="ltr"
                    className="flex items-center gap-2 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3 py-2 text-xs font-medium text-sky-800 hover:underline dark:border-sky-800/50 dark:bg-sky-950/35 dark:text-sky-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.url}</span>
                  </a>
                )}

                {item.inlineThumbnail && (
                  <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] dark:border-[#262B38] dark:bg-[#1A1E28]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.inlineThumbnail}
                      alt="صورة مرفقة في الوارد"
                      className="max-h-44 w-full object-contain"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3 dark:border-[#262B38]">
                {item.status === 'converted' && item.convertedReportClientId && (
                  <Link
                    href={`/reports/${item.convertedReportClientId}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#0F766E]/10 px-3 text-xs font-bold text-[#0F766E] hover:bg-[#0F766E]/15 dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
                  >
                    <span>فتح التقرير الناتج</span>
                  </Link>
                )}

                {item.status !== 'converted' && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === item.clientId}
                      onClick={() => setAiTargetItem(item)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-xs font-bold text-white hover:bg-[#0D9488] disabled:opacity-60 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" />
                      <span>تحويل لتقرير بالـ AI</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === item.clientId}
                      onClick={() => handleOpenAsDraft(item)}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-60 dark:border-[#2E3545] dark:bg-[#1A1E28] dark:text-[#F3F4F6]"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 shrink-0" />
                      <span>مسودة تقرير</span>
                    </button>
                  </>
                )}

                {item.status !== 'archived' ? (
                  <button
                    type="button"
                    disabled={busyId === item.clientId}
                    onClick={() =>
                      patchInboxItemLocalFirst({
                        userId,
                        clientId: item.clientId,
                        patch: { status: 'archived' },
                      })
                    }
                    aria-label="أرشفة العنصر"
                    title="أرشفة"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#262B38] dark:text-[#9CA3AF] dark:hover:bg-[#1A1E28]"
                  >
                    <Archive className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item.clientId}
                    onClick={() =>
                      patchInboxItemLocalFirst({
                        userId,
                        clientId: item.clientId,
                        patch: { status: 'open' },
                      })
                    }
                    aria-label="إرجاع للمفتوحة"
                    title="إرجاع للمفتوحة"
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#0F766E] hover:bg-[#F0FDFA] dark:border-[#262B38] dark:text-[#14B8A6]"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyId === item.clientId}
                  onClick={() =>
                    softDeleteInboxItemLocalFirst({
                      userId,
                      clientId: item.clientId,
                    })
                  }
                  aria-label="حذف من الوارد"
                  title="حذف"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] text-rose-600 hover:bg-rose-50 dark:border-[#262B38] dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <AiReportStudioModal
        open={Boolean(aiTargetItem)}
        mode="create"
        folders={folders}
        initialRawText={
          aiTargetItem ? formatInboxItemForAiPrompt(aiTargetItem) : undefined
        }
        onClose={() => setAiTargetItem(null)}
        onConfirmCreate={handleAiConvertConfirm}
      />
    </div>
  );
}
