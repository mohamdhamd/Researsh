'use client';

import React from 'react';
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import { useAudioPlayer } from '@/context/AudioPlayerContext';

function formatCountdown(totalSec: number | null): string | null {
  if (totalSec === null) return null;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioMiniPlayer() {
  const {
    status,
    activeSessionKind,
    activeReportTitle,
    activeLabel,
    blocks,
    currentBlockIndex,
    activeSourceEngine,
    prefs,
    sleepRemainingSec,
    selectionDockVisible,
    openAudioStudio,
    cycleSpeed,
    pause,
    resume,
    stop,
    nextBlock,
    prevBlock,
  } = useAudioPlayer();

  if (status === 'idle' || activeSessionKind === 'none') {
    return null;
  }

  const isReportSession =
    activeSessionKind === 'report' && blocks.length > 0;
  const countdown = formatCountdown(sleepRemainingSec);

  // Zero-Collision Mobile Rule: when Selection Dock occupies the bottom on < lg screens,
  // automatically dock the Mini-Player cleanly right below the top HeaderBar!
  const mobilePositionClass = selectionDockVisible
    ? 'top-[calc(4.25rem+env(safe-area-inset-top))] bottom-auto lg:top-auto lg:bottom-4'
    : 'bottom-[calc(4.2rem+env(safe-area-inset-bottom))] lg:bottom-4';

  return (
    <aside
      aria-label="مشغل الصوت الخلفي"
      className={`pointer-events-none fixed inset-x-0 z-40 px-2.5 sm:px-4 transition-all ${mobilePositionClass}`}
    >
      <div className="pointer-events-auto mx-auto flex max-w-xl flex-col gap-1.5 rounded-2xl border border-[#D1D5DB] bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md dark:border-[#2E3545] dark:bg-[#12151C]/95">
        {/* Top Row: Meta + Engine Badge + Controls */}
        <div className="flex items-center justify-between gap-2">
          {/* Play / Pause Button */}
          <button
            type="button"
            onClick={() => {
              if (status === 'playing' || status === 'loading') pause();
              else void resume();
            }}
            aria-label={status === 'playing' ? 'إيقاف مؤقت' : 'تشغيل'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-xs transition-colors hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            {status === 'loading' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : status === 'playing' ? (
              <Pause className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5" />
            )}
          </button>

          {/* Report / Block Title + Progress */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p
                dir="auto"
                className="truncate text-xs sm:text-sm font-bold text-[#111827] dark:text-[#F3F4F6]"
              >
                {activeLabel || activeReportTitle}
              </p>

              <span
                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  activeSourceEngine === 'saved_offline' ||
                  activeSourceEngine === 'audio_file'
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                    : 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200'
                }`}
              >
                {activeSourceEngine === 'saved_offline' ? (
                  <>
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    <span>أوفلاين</span>
                  </>
                ) : activeSourceEngine === 'audio_file' ? (
                  <>
                    <Volume2 className="h-2.5 w-2.5" />
                    <span>ملف صوتي</span>
                  </>
                ) : (
                  <span>فوري</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#6B7280] dark:text-[#9CA3AF]">
              <span className="truncate">{activeReportTitle}</span>
              {isReportSession && (
                <span className="shrink-0 font-semibold">
                  • فقرة {currentBlockIndex + 1} / {blocks.length}
                </span>
              )}
              {countdown && (
                <span className="shrink-0 text-amber-700 dark:text-amber-300">
                  • ⏱ {countdown}
                </span>
              )}
            </div>
          </div>

          {/* Prev / Next / Speed / Studio / Close Controls (ALL >= 44x44px!) */}
          <div className="flex shrink-0 items-center gap-0.5">
            {isReportSession && (
              <>
                <button
                  type="button"
                  disabled={currentBlockIndex <= 0}
                  onClick={() => void prevBlock()}
                  aria-label="الفقرة السابقة"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-35 dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
                >
                  <SkipForward className="h-4 w-4 ltr:rotate-180" />
                </button>
                <button
                  type="button"
                  disabled={currentBlockIndex >= blocks.length - 1}
                  onClick={() => void nextBlock()}
                  aria-label="الفقرة التالية"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-35 dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
                >
                  <SkipBack className="h-4 w-4 ltr:rotate-180" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={cycleSpeed}
              aria-label="تبديل سرعة القراءة"
              className="hidden sm:inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-2 text-xs font-bold tabular-nums text-[#0F766E] hover:bg-[#F3F4F6] dark:text-[#14B8A6] dark:hover:bg-[#1A1E28]"
            >
              {prefs.speed}x
            </button>

            <button
              type="button"
              onClick={() => openAudioStudio()}
              aria-label="إعدادات الصوت وحفظ الأوفلاين"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#374151] hover:bg-[#F3F4F6] dark:text-[#D1D5DB] dark:hover:bg-[#1A1E28]"
            >
              <Sliders className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={stop}
              aria-label="إغلاق المشغل"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#6B7280] hover:bg-rose-50 hover:text-rose-700 dark:text-[#9CA3AF] dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Thin Visual Progress Bar */}
        {isReportSession && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#E5E7EB] dark:bg-[#262B38]">
            <div
              className="h-full bg-[#0F766E] transition-all duration-300 dark:bg-[#14B8A6]"
              style={{
                width: `${Math.round(
                  ((currentBlockIndex + 1) / Math.max(1, blocks.length)) * 100
                )}%`,
              }}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
