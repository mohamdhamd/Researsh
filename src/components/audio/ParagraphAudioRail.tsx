'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  DownloadCloud,
  MoreVertical,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { useAudioPlayer } from '@/context/AudioPlayerContext';
import {
  generateAndCacheBlockAudio,
  useLiveReportAudioMap,
} from '@/lib/audio/audio-vault';
import type { SpeakableBlock } from '@/lib/audio/speech-extractor';
import type { ReportItem } from '@/types';

interface RailPosition {
  block: SpeakableBlock;
  top: number;
}

interface ParagraphAudioRailProps {
  editorContainerRef: React.RefObject<HTMLDivElement | null>;
  report: ReportItem;
  blocks: SpeakableBlock[];
  isEditing: boolean;
}

export function ParagraphAudioRail({
  editorContainerRef,
  report,
  blocks,
  isEditing,
}: ParagraphAudioRailProps) {
  const { user, isOnline, showToast } = useAppContext();
  const {
    status,
    activeReportId,
    activeSessionKind,
    currentBlock,
    prefs,
    ttsServerStatus,
    playReport,
    playSingleBlock,
    pause,
    resume,
  } = useAudioPlayer();

  const audioMap = useLiveReportAudioMap(user?.id, report.clientId);
  const [positions, setPositions] = useState<RailPosition[]>([]);
  const [menuBlock, setMenuBlock] = useState<{
    block: SpeakableBlock;
    top: number;
  } | null>(null);
  const [cachingNodeId, setCachingNodeId] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  // Measure ProseMirror top-level block vertical offsets cleanly via ResizeObserver
  useEffect(() => {
    if (isEditing) {
      setPositions([]);
      setMenuBlock(null);
      return;
    }

    const container = editorContainerRef.current;
    if (!container) return;

    const computePositions = () => {
      const prose = container.querySelector('.ProseMirror');
      if (!prose) return;
      const children = Array.from(prose.children) as HTMLElement[];
      const containerRect = container.getBoundingClientRect();

      const next: RailPosition[] = [];
      for (const blk of blocks) {
        if (blk.docChildIndex === null) continue;
        const el = children[blk.docChildIndex];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const top = Math.max(4, Math.round(rect.top - containerRect.top));
        next.push({ block: blk, top });
      }
      setPositions(next);
    };

    const rafId = requestAnimationFrame(computePositions);
    const proseEl = container.querySelector('.ProseMirror');
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => computePositions())
        : null;
    if (ro && proseEl) ro.observe(proseEl);
    window.addEventListener('resize', computePositions);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', computePositions);
    };
  }, [editorContainerRef, blocks, isEditing]);

  // Dismiss popover menu on outside click
  useEffect(() => {
    if (!menuBlock) return;
    const onDown = () => setMenuBlock(null);
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [menuBlock]);

  if (isEditing || positions.length === 0) return null;

  async function handleCacheSingleBlock(blk: SpeakableBlock) {
    if (!user?.id) return;
    if (!isOnline) {
      showToast('يلزم اتصال بالإنترنت لتوليد الصوت الأوفلاين.', 'info');
      return;
    }
    if (!ttsServerStatus.available) {
      showToast(
        'لم يتم تفعيل مفتاح الصوت الذكي على السيرفر بعد — استخدم الاستماع الفوري.',
        'info'
      );
      return;
    }

    setCachingNodeId(blk.nodeId);
    try {
      await generateAndCacheBlockAudio({
        userId: user.id,
        reportClientId: report.clientId,
        block: blk,
        voiceId: prefs.neuralVoiceId,
      });
      showToast('تم حفظ صوت هذه الفقرة أوفلاين ✓', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر حفظ صوت الفقرة.',
        'error'
      );
    } finally {
      setCachingNodeId(null);
    }
  }

  return (
    <div
      aria-label="أزرار الاستماع للفقرات"
      className="pointer-events-none absolute inset-y-0 start-0.5 sm:start-1.5 z-10 w-11"
    >
      {positions.map(({ block, top }) => {
        const isActiveBlock =
          activeSessionKind === 'report' &&
          activeReportId === report.clientId &&
          currentBlock?.nodeId === block.nodeId &&
          status !== 'idle';

        const isPlayingHere = isActiveBlock && status === 'playing';
        const cachedSeg = audioMap.get(block.nodeId);
        const isCached = Boolean(
          cachedSeg && cachedSeg.contentHash === block.contentHash
        );

        return (
          <div
            key={`${block.nodeId}-${block.blockIndex}`}
            style={{ top: `${top}px` }}
            className="pointer-events-auto absolute start-0 flex items-center"
          >
            <button
              type="button"
              onContextMenu={(e) => {
                e.preventDefault();
                setMenuBlock({ block, top });
              }}
              onPointerDown={() => {
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                }
                longPressTimerRef.current = window.setTimeout(() => {
                  setMenuBlock({ block, top });
                }, 480);
              }}
              onPointerUp={() => {
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onPointerLeave={() => {
                if (longPressTimerRef.current !== null) {
                  window.clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onClick={() => {
                if (isActiveBlock) {
                  if (isPlayingHere) pause();
                  else void resume();
                } else {
                  void playReport(report, block.blockIndex);
                }
              }}
              aria-label={`استماع بدءًا من: ${block.displayLabel}`}
              title="اضغط للاستماع من هنا (اضغط مطولًا للخيارات)"
              className={`relative inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
                isActiveBlock
                  ? 'bg-[#0F766E] text-white shadow-xs dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                  : 'text-[#6B7280]/75 hover:bg-[#F3F4F6] hover:text-[#0F766E] dark:text-[#9CA3AF]/75 dark:hover:bg-[#1A1E28] dark:hover:text-[#14B8A6]'
              }`}
            >
              {isPlayingHere ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              {isCached && !isActiveBlock && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 end-1.5 h-2 w-2 rounded-full bg-emerald-500"
                />
              )}
            </button>

            {isActiveBlock && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuBlock((prev) =>
                    prev?.block.nodeId === block.nodeId ? null : { block, top }
                  );
                }}
                aria-label="خيارات صوت الفقرة"
                className="inline-flex h-11 w-8 items-center justify-center rounded-lg text-[#0F766E] hover:bg-[#0F766E]/10 dark:text-[#14B8A6]"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      })}

      {/* Quick Paragraph Audio Action Menu */}
      {menuBlock && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ top: `${menuBlock.top + 44}px` }}
          className="pointer-events-auto absolute start-0 z-30 w-56 rounded-2xl border border-[#D1D5DB] bg-white p-1.5 shadow-xl dark:border-[#2E3545] dark:bg-[#12151C]"
        >
          <button
            type="button"
            onClick={() => {
              const b = menuBlock.block;
              setMenuBlock(null);
              void playReport(report, b.blockIndex);
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-start text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
          >
            <Play className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>استمع من هنا</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const b = menuBlock.block;
              setMenuBlock(null);
              void playSingleBlock(report, b.blockIndex, {
                forceSingleOnly: true,
              });
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-start text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
          >
            <Volume2 className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <span>استمع لهذه الفقرة فقط</span>
          </button>

          <button
            type="button"
            disabled={cachingNodeId === menuBlock.block.nodeId}
            onClick={() => {
              const b = menuBlock.block;
              setMenuBlock(null);
              void handleCacheSingleBlock(b);
            }}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-start text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50 dark:text-[#F3F4F6] dark:hover:bg-[#1A1E28]"
          >
            {audioMap.has(menuBlock.block.nodeId) ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <DownloadCloud className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            )}
            <span>حفظ صوت هذه الفقرة أوفلاين</span>
          </button>
        </div>
      )}
    </div>
  );
}
