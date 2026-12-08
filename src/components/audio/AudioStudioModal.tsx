'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Download,
  Headphones,
  Loader2,
  Music,
  Play,
  Sliders,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useAppContext } from '@/components/AppProviders';
import { BottomSheet } from '@/components/BottomSheet';
import {
  PLAYBACK_SPEEDS,
  type SleepTimerMode,
  useAudioPlayer,
} from '@/context/AudioPlayerContext';
import {
  clearReportOfflineAudio,
  downloadReportOfflineAudioPack,
  generateOfflineAudioPack,
  saveStandaloneReportAudioFile,
  useLiveReportAudioFiles,
  useLiveReportAudioMap,
} from '@/lib/audio/audio-vault';
import {
  extractSpeakableBlocks,
  type SpeakableBlock,
} from '@/lib/audio/speech-extractor';
import { formatBytes } from '@/lib/offline/media-vault';

function getSectionsSummary(blocks: SpeakableBlock[]) {
  const map = new Map<string, SpeakableBlock[]>();
  for (const blk of blocks) {
    const key = blk.sectionHeading || 'متن التقرير';
    const existing = map.get(key) ?? [];
    existing.push(blk);
    map.set(key, existing);
  }
  return Array.from(map.entries()).map(([heading, items]) => ({
    heading,
    blocks: items,
  }));
}

export function AudioStudioModal() {
  const { user, isOnline, showToast } = useAppContext();
  const {
    studioOpen,
    closeAudioStudio,
    activeReport,
    blocks: contextBlocks,
    currentBlockIndex,
    activeReportId,
    status,
    prefs,
    deviceVoices,
    ttsServerStatus,
    sleepTimerMode,
    setSleepTimerMode,
    setSpeed,
    setEngineMode,
    setNeuralVoiceId,
    setDeviceVoiceUri,
    setContinuousMode,
    setAutoFollowScroll,
    setIncludeCodeCue,
    playReport,
    playLocalAudioFile,
  } = useAudioPlayer();

  const reportBlocks = useMemo(() => {
    if (!activeReport) return contextBlocks;
    return extractSpeakableBlocks(activeReport, {
      includeCodeCue: prefs.includeCodeCue,
      includeSummary: true,
    });
  }, [activeReport, contextBlocks, prefs.includeCodeCue]);

  const audioMap = useLiveReportAudioMap(user?.id, activeReport?.clientId ?? '');
  const attachedAudioFiles = useLiveReportAudioFiles(
    user?.id,
    activeReport?.clientId ?? ''
  );

  const sections = useMemo(
    () => getSectionsSummary(reportBlocks),
    [reportBlocks]
  );

  const [selectedVoiceId, setSelectedVoiceId] = useState(prefs.neuralVoiceId);
  const [selectedSectionIdx, setSelectedSectionIdx] = useState(0);
  const [genProgress, setGenProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [downloadingMp3, setDownloadingMp3] = useState(false);
  const [uploadingAudioFile, setUploadingAudioFile] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (
      ttsServerStatus.voices.length > 0 &&
      !ttsServerStatus.voices.some((v) => v.id === selectedVoiceId)
    ) {
      setSelectedVoiceId(ttsServerStatus.voices[0].id);
    }
  }, [ttsServerStatus.voices, selectedVoiceId]);

  const cachedStats = useMemo(() => {
    let cachedCount = 0;
    let totalBytes = 0;
    for (const blk of reportBlocks) {
      const rec = audioMap.get(blk.nodeId);
      if (rec && rec.contentHash === blk.contentHash) {
        cachedCount += 1;
        totalBytes += rec.sizeBytes;
      }
    }
    return {
      cachedCount,
      totalCount: reportBlocks.length,
      totalBytes,
    };
  }, [audioMap, reportBlocks]);

  if (!studioOpen) return null;

  async function handleGenerateAudio(targetBlocks: SpeakableBlock[]) {
    if (!user?.id || !activeReport) return;
    if (!isOnline) {
      showToast(
        'يتطلب توليد الحزمة الصوتية اتصالًا بالإنترنت لمرة واحدة فقط.',
        'info'
      );
      return;
    }
    if (!ttsServerStatus.available) {
      showToast(
        'لم يتم تفعيل مفتاح الصوت الذكي على السيرفر بعد — يمكنك استخدام الاستماع الفوري أو رفع ملف صوتي.',
        'info'
      );
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setGenProgress({ done: 0, total: targetBlocks.length });

    try {
      const res = await generateOfflineAudioPack({
        userId: user.id,
        reportClientId: activeReport.clientId,
        blocks: targetBlocks,
        voiceId: selectedVoiceId,
        signal: controller.signal,
        onProgress: setGenProgress,
      });
      setNeuralVoiceId(selectedVoiceId);
      if (res.generated === 0 && res.skippedCached > 0) {
        showToast('جميع الفقرات المحددة محفوظة أوفلاين بالفعل ✓', 'success');
      } else {
        showToast(
          `تم حفظ ${res.generated} مقطع صوتي أوفلاين بنجاح (${res.skippedCached} فقرة لم تتغير).`,
          'success'
        );
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        showToast('تم إيقاف التوليد — المقاطع المكتملة محفوظة.', 'info');
      } else {
        showToast(
          err instanceof Error ? err.message : 'تعذر توليد الصوت الأوفلاين.',
          'error'
        );
      }
    } finally {
      abortControllerRef.current = null;
      setGenProgress(null);
    }
  }

  async function handleDownloadMp3() {
    if (!user?.id || !activeReport || downloadingMp3) return;
    setDownloadingMp3(true);
    try {
      await downloadReportOfflineAudioPack({
        userId: user.id,
        reportClientId: activeReport.clientId,
        reportTitle: activeReport.title,
        blocks: reportBlocks,
      });
      showToast('تم تجميع وتنزيل الملف الصوتي بنجاح.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'تعذر تنزيل الملف الصوتي.',
        'error'
      );
    } finally {
      setDownloadingMp3(false);
    }
  }

  async function handleClearReportAudio() {
    if (!user?.id || !activeReport) return;
    const deleted = await clearReportOfflineAudio(
      user.id,
      activeReport.clientId
    );
    showToast(`تم حذف ${deleted} مقطع صوتي من ذاكرة هذا التقرير.`, 'info');
  }

  async function handleStandaloneAudioUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id || !activeReport) return;

    setUploadingAudioFile(true);
    try {
      const saved = await saveStandaloneReportAudioFile({
        userId: user.id,
        reportClientId: activeReport.clientId,
        file,
      });
      showToast(`تم حفظ «${saved.title}» للاستماع أوفلاين ✓`, 'success');
    } catch {
      showToast('تعذر حفظ الملف الصوتي على الجهاز.', 'error');
    } finally {
      setUploadingAudioFile(false);
    }
  }

  return (
    <BottomSheet
      open={studioOpen}
      onClose={closeAudioStudio}
      title="استوديو الصوت الأوفلاين والتحكم"
      badge={activeReport?.title || 'المشغل الذكي'}
      maxWidthClass="sm:max-w-xl"
    >
      <div className="space-y-4">
        {/* Offline Coverage Card */}
        {activeReport && (
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-2.5 dark:border-[#262B38] dark:bg-[#1A1E28]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111827] dark:text-[#F3F4F6]">
                <Headphones className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                <span>تغطية الصوت المحفوظ أوفلاين</span>
              </div>

              {cachedStats.cachedCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {cachedStats.cachedCount} / {cachedStats.totalCount} فقرة (
                    {formatBytes(cachedStats.totalBytes)})
                  </span>
                </span>
              ) : (
                <span className="rounded-full bg-[#E5E7EB] px-2.5 py-0.5 text-xs font-medium text-[#4B5563] dark:bg-[#262B38] dark:text-[#9CA3AF]">
                  لم يتم التحويل لصوت محفوظ بعد
                </span>
              )}
            </div>

            {!ttsServerStatus.available && (
              <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-950 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-100">
                <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  لم يتم تفعيل مفتاح الصوت الذكي على السيرفر بعد —{' '}
                  <strong>الاستماع الفوري</strong> (بصوت المتصفح `ar-EG`) و
                  <strong>رفع ملف صوتي جاهز</strong> يعملان مجانًا 100%. لتفعيل
                  التوليد التلقائي بالعامية المصرية أضف مفاتيح Azure أو OpenAI
                  في `.env`.
                </span>
              </div>
            )}

            {/* Voice Selector */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="audio-neural-voice"
                  className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                >
                  صوت التوليد السحابي (مصري طبيعي)
                </label>
                <select
                  id="audio-neural-voice"
                  value={selectedVoiceId}
                  onChange={(e) => {
                    setSelectedVoiceId(e.target.value);
                    setNeuralVoiceId(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base sm:text-sm text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                >
                  {ttsServerStatus.voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="audio-device-voice"
                  className="block text-xs font-bold text-[#4B5563] dark:text-[#9CA3AF]"
                >
                  صوت الجهاز (للاستماع الفوري)
                </label>
                <select
                  id="audio-device-voice"
                  value={prefs.deviceVoiceUri}
                  onChange={(e) => setDeviceVoiceUri(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-base sm:text-sm text-[#111827] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                >
                  <option value="">تلقائي (يفضل ar-EG / العربية)</option>
                  {deviceVoices.map((dv) => (
                    <option key={dv.voiceURI} value={dv.voiceURI}>
                      {dv.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Generation Progress or Actions */}
            {genProgress ? (
              <div className="space-y-2 rounded-xl border border-[#0F766E]/30 bg-white p-3 dark:border-[#14B8A6]/30 dark:bg-[#12151C]">
                <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                  <span className="flex items-center gap-1.5 text-[#0F766E] dark:text-[#14B8A6]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      جاري تحويل الفقرة {genProgress.done} من {genProgress.total}...
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => abortControllerRef.current?.abort()}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>إلغاء</span>
                  </button>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E7EB] dark:bg-[#262B38]">
                  <div
                    className="h-full bg-[#0F766E] transition-all dark:bg-[#14B8A6]"
                    style={{
                      width: `${Math.round(
                        (genProgress.done / Math.max(1, genProgress.total)) *
                          100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={!isOnline || !ttsServerStatus.available}
                  onClick={() => void handleGenerateAudio(reportBlocks)}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#0D9488] disabled:opacity-50 dark:bg-[#14B8A6] dark:text-[#0B0D11]"
                >
                  <Volume2 className="h-4 w-4 shrink-0" />
                  <span>توليد وحفظ صوت التقرير كامل للأوفلاين</span>
                </button>

                {/* Partial Section Generation (saves TTS quota) */}
                {sections.length > 1 && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      aria-label="اختيار قسم لتحويله"
                      value={selectedSectionIdx}
                      onChange={(e) =>
                        setSelectedSectionIdx(Number(e.target.value))
                      }
                      className="min-h-11 flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3 text-base sm:text-sm dark:border-[#2E3545] dark:bg-[#12151C]"
                    >
                      {sections.map((sec, idx) => (
                        <option key={`${sec.heading}-${idx}`} value={idx}>
                          {sec.heading} ({sec.blocks.length} فقرة)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!isOnline || !ttsServerStatus.available}
                      onClick={() =>
                        void handleGenerateAudio(
                          sections[selectedSectionIdx]?.blocks ?? []
                        )
                      }
                      className="min-h-11 shrink-0 rounded-xl border border-[#0F766E]/35 bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#0F766E] hover:bg-[#0F766E]/5 disabled:opacity-50 dark:border-[#14B8A6]/35 dark:bg-[#12151C] dark:text-[#14B8A6]"
                    >
                      تحويل القسم فقط
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Download / Upload Standalone Audio / Delete Local Audio */}
            <div className="flex flex-wrap gap-2 pt-1">
              {cachedStats.cachedCount > 0 && (
                <>
                  <button
                    type="button"
                    disabled={downloadingMp3}
                    onClick={() => void handleDownloadMp3()}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs sm:text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-55 dark:border-[#262B38] dark:bg-[#12151C] dark:text-[#F3F4F6]"
                  >
                    {downloadingMp3 ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                    )}
                    <span>تنزيل ملف صوتي</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleClearReportAudio()}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800/60 dark:bg-[#12151C] dark:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>حذف المحفوظ</span>
                  </button>
                </>
              )}

              <label className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D1D5DB] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#111827] hover:border-[#0F766E] dark:border-[#2E3545] dark:bg-[#12151C] dark:text-[#F3F4F6]">
                {uploadingAudioFile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
                )}
                <span>رفع ملف صوتي جاهز للتقرير (MP3 / M4A)</span>
                <input
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg"
                  onChange={handleStandaloneAudioUpload}
                  className="sr-only"
                />
              </label>
            </div>

            {attachedAudioFiles.length > 0 && (
              <div className="space-y-1.5 border-t border-[#E5E7EB] pt-2.5 dark:border-[#262B38]">
                <p className="text-xs font-bold text-[#6B7280] dark:text-[#9CA3AF]">
                  ملفات صوتية مرفقة أوفلاين (مثل NotebookLM):
                </p>
                {attachedAudioFiles.map((af) => (
                  <div
                    key={af.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 dark:border-[#262B38] dark:bg-[#12151C]"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <Music className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#14B8A6]" />
                      <span className="truncate text-xs font-semibold">
                        {af.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void playLocalAudioFile(af, activeReport.title)
                      }
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-[#0F766E]/10 px-3 text-xs font-bold text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>تشغيل</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Engine Mode + Speed + Sleep Timer + Behavior Toggles */}
        <div className="space-y-3.5 rounded-2xl border border-[#E5E7EB] bg-white p-4 dark:border-[#262B38] dark:bg-[#12151C]">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Sliders className="h-4 w-4 text-[#0F766E] dark:text-[#14B8A6]" />
            <span>إعدادات التشغيل والسرعة</span>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              المحرك المفضل:
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'auto', label: 'تلقائي ذكي' },
                  { id: 'saved_offline', label: 'المحفوظ أوفلاين' },
                  { id: 'instant_tts', label: 'الفوري بالمتصفح' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEngineMode(opt.id)}
                  className={`min-h-11 rounded-xl border px-2 text-xs font-semibold transition-colors ${
                    prefs.engineMode === opt.id
                      ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              سرعة القراءة:
            </p>
            <div className="grid grid-cols-6 gap-1.5">
              {PLAYBACK_SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeed(sp)}
                  className={`min-h-11 rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                    prefs.speed === sp
                      ? 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#14B8A6] dark:bg-[#14B8A6] dark:text-[#0B0D11]'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                  }`}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#6B7280] dark:text-[#9CA3AF]">
              مؤقت النوم:
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'off', label: 'إيقاف' },
                  { id: '10m', label: '10 د' },
                  { id: '20m', label: '20 د' },
                  { id: '30m', label: '30 د' },
                  { id: 'end_of_block', label: 'نهاية الفقرة' },
                ] as Array<{ id: SleepTimerMode; label: string }>
              ).map((tm) => (
                <button
                  key={tm.id}
                  type="button"
                  onClick={() => setSleepTimerMode(tm.id)}
                  className={`min-h-11 rounded-xl border px-1 text-[11px] sm:text-xs font-semibold transition-colors ${
                    sleepTimerMode === tm.id
                      ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:border-[#14B8A6] dark:bg-[#14B8A6]/15 dark:text-[#14B8A6]'
                      : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] dark:border-[#262B38] dark:bg-[#1A1E28] dark:text-[#D1D5DB]'
                  }`}
                >
                  {tm.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 border-t border-[#E5E7EB] pt-2 dark:border-[#262B38]">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm">
              <input
                type="checkbox"
                checked={prefs.continuousMode}
                onChange={(e) => setContinuousMode(e.target.checked)}
                className="h-5 w-5 accent-[#0F766E]"
              />
              <span>الاستمرار للفقرة التالية تلقائيًا</span>
            </label>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm">
              <input
                type="checkbox"
                checked={prefs.autoFollowScroll}
                onChange={(e) => setAutoFollowScroll(e.target.checked)}
                className="h-5 w-5 accent-[#0F766E]"
              />
              <span>تتبع تلقائي بالتمرير أثناء القراءة</span>
            </label>

            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm">
              <input
                type="checkbox"
                checked={prefs.includeCodeCue}
                onChange={(e) => setIncludeCodeCue(e.target.checked)}
                className="h-5 w-5 accent-[#0F766E]"
              />
              <span>نطق تنبيه مختصر عند وجود كود برمجي</span>
            </label>
          </div>
        </div>

        {activeReport && status === 'idle' && (
          <button
            type="button"
            onClick={() => {
              const startAt =
                activeReportId === activeReport.clientId
                  ? currentBlockIndex
                  : 0;
              void playReport(activeReport, startAt);
              closeAudioStudio();
            }}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-base font-bold text-white hover:bg-[#0D9488] dark:bg-[#14B8A6] dark:text-[#0B0D11]"
          >
            <Play className="h-4 w-4" />
            <span>بدء الاستماع الآن</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
