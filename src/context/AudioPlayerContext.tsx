'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAppContext } from '@/components/AppProviders';
import {
  buildAudioSegmentKey,
  useTtsServerStatus,
  type TtsServerStatus,
} from '@/lib/audio/audio-vault';
import {
  extractSpeakableBlocks,
  type SpeakableBlock,
  splitForWebSpeech,
} from '@/lib/audio/speech-extractor';
import { getOfflineDb, type ReportAudioFileRecord } from '@/lib/offline/db';
import {
  resolveAttachmentBlob,
  resolveCloudDownloadUrl,
} from '@/lib/offline/media-vault';
import type { ReportAttachmentItem, ReportItem } from '@/types';

export type AudioEnginePreference = 'auto' | 'saved_offline' | 'instant_tts';
export type AudioPlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused';
export type SleepTimerMode = 'off' | '10m' | '20m' | '30m' | 'end_of_block';
export type PlaybackSpeed = 0.75 | 1 | 1.25 | 1.5 | 1.75 | 2;

export const PLAYBACK_SPEEDS: PlaybackSpeed[] = [
  0.75, 1, 1.25, 1.5, 1.75, 2,
];

const PREFS_STORAGE_KEY = 'research_audio_prefs_v1';
const PROGRESS_STORAGE_KEY = 'research_audio_progress_v1';

interface StoredAudioPrefs {
  speed: PlaybackSpeed;
  engineMode: AudioEnginePreference;
  neuralVoiceId: string;
  deviceVoiceUri: string;
  continuousMode: boolean;
  autoFollowScroll: boolean;
  includeCodeCue: boolean;
}

const DEFAULT_PREFS: StoredAudioPrefs = {
  speed: 1,
  engineMode: 'auto',
  neuralVoiceId: 'ar-EG-ShakirNeural',
  deviceVoiceUri: '',
  continuousMode: true,
  autoFollowScroll: true,
  includeCodeCue: true,
};

function readStoredPrefs(): StoredAudioPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeStoredPrefs(prefs: StoredAudioPrefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota limits
  }
}

export function getSavedAudioResumeIndex(reportClientId: string): number | null {
  if (typeof window === 'undefined' || !reportClientId) return null;
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, number>;
    const idx = map[reportClientId];
    return typeof idx === 'number' && idx > 0 ? idx : null;
  } catch {
    return null;
  }
}

function saveAudioResumeIndex(reportClientId: string, blockIndex: number) {
  if (typeof window === 'undefined' || !reportClientId) return;
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[reportClientId] = blockIndex;
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota limits
  }
}

interface DeviceVoiceItem {
  voiceURI: string;
  name: string;
  lang: string;
}

interface AudioPlayerContextValue {
  status: AudioPlaybackStatus;
  activeSessionKind: 'none' | 'report' | 'selection' | 'file';
  activeReport: ReportItem | null;
  activeReportId: string | null;
  activeReportTitle: string;
  activeLabel: string;
  blocks: SpeakableBlock[];
  currentBlockIndex: number;
  currentBlock: SpeakableBlock | null;
  activeSourceEngine: 'saved_offline' | 'instant_tts' | 'audio_file';

  prefs: StoredAudioPrefs;
  deviceVoices: DeviceVoiceItem[];
  ttsServerStatus: TtsServerStatus;

  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  setSleepTimerMode: (mode: SleepTimerMode) => void;

  autoFollowPausedByUser: boolean;
  setAutoFollowPausedByUser: (paused: boolean) => void;
  selectionDockVisible: boolean;
  setSelectionDockVisible: (visible: boolean) => void;

  studioOpen: boolean;
  openAudioStudio: (report?: ReportItem | null) => void;
  closeAudioStudio: () => void;

  setSpeed: (speed: PlaybackSpeed) => void;
  cycleSpeed: () => void;
  setEngineMode: (mode: AudioEnginePreference) => void;
  setNeuralVoiceId: (voiceId: string) => void;
  setDeviceVoiceUri: (voiceUri: string) => void;
  setContinuousMode: (enabled: boolean) => void;
  setAutoFollowScroll: (enabled: boolean) => void;
  setIncludeCodeCue: (enabled: boolean) => void;

  playReport: (report: ReportItem, startBlockIndex?: number) => Promise<void>;
  playSingleBlock: (
    report: ReportItem,
    blockIndex: number,
    options?: { forceSingleOnly?: boolean }
  ) => Promise<void>;
  playSelection: (text: string, reportTitle?: string) => Promise<void>;
  playAudioAttachment: (
    attachment: ReportAttachmentItem,
    reportTitle?: string
  ) => Promise<void>;
  playLocalAudioFile: (
    fileRec: ReportAudioFileRecord,
    reportTitle?: string
  ) => Promise<void>;

  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
  nextBlock: () => Promise<void>;
  prevBlock: () => Promise<void>;
  seekBlock: (blockIndex: number) => Promise<void>;
  refreshActiveReportContent: (updatedReport: ReportItem) => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

function pickBestArabicVoice(
  voices: SpeechSynthesisVoice[],
  preferredUri: string
): SpeechSynthesisVoice | null {
  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri);
    if (exact) return exact;
  }
  const egypt = voices.find((v) =>
    v.lang.toLowerCase().replace('_', '-').startsWith('ar-eg')
  );
  if (egypt) return egypt;

  const anyArabic = voices.find((v) =>
    v.lang.toLowerCase().startsWith('ar')
  );
  return anyArabic ?? null;
}

export function AudioPlayerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isOnline, showToast } = useAppContext();
  const ttsServerStatus = useTtsServerStatus(isOnline);

  const [prefs, setPrefs] = useState<StoredAudioPrefs>(DEFAULT_PREFS);
  const [status, setStatus] = useState<AudioPlaybackStatus>('idle');
  const [activeSessionKind, setActiveSessionKind] = useState<
    'none' | 'report' | 'selection' | 'file'
  >('none');

  const [activeReport, setActiveReport] = useState<ReportItem | null>(null);
  const [activeReportTitle, setActiveReportTitle] = useState('');
  const [activeLabel, setActiveLabel] = useState('');
  const [blocks, setBlocks] = useState<SpeakableBlock[]>([]);
  const [currentBlockIndex, setCurrentBlockIndex] = useState(0);
  const [activeSourceEngine, setActiveSourceEngine] = useState<
    'saved_offline' | 'instant_tts' | 'audio_file'
  >('instant_tts');

  const [deviceVoices, setDeviceVoices] = useState<DeviceVoiceItem[]>([]);
  const [sleepTimerMode, setSleepTimerModeState] =
    useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(
    null
  );
  const [autoFollowPausedByUser, setAutoFollowPausedByUser] = useState(false);
  const [selectionDockVisible, setSelectionDockVisible] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);

  // Refs to guarantee monotonic async cancellation and zero-overlap audio playback
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const playbackTokenRef = useRef(0);
  const prefsRef = useRef(prefs);
  const blocksRef = useRef(blocks);
  const currentIndexRef = useRef(currentBlockIndex);
  const activeReportRef = useRef(activeReport);
  const continuousOverrideRef = useRef<boolean | null>(null);
  const sleepTimerModeRef = useRef<SleepTimerMode>('off');
  const webSpeechChunksRef = useRef<string[]>([]);
  const webSpeechChunkIdxRef = useRef(0);
  const activeReportIdRef = useRef<string | null>(null);

  useEffect(() => {
    setPrefs(readStoredPrefs());
  }, []);

  useEffect(() => {
    prefsRef.current = prefs;
    writeStoredPrefs(prefs);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = prefs.speed;
    }
  }, [prefs]);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  useEffect(() => {
    currentIndexRef.current = currentBlockIndex;
  }, [currentBlockIndex]);

  useEffect(() => {
    activeReportRef.current = activeReport;
    activeReportIdRef.current = activeReport?.clientId ?? null;
  }, [activeReport]);

  useEffect(() => {
    sleepTimerModeRef.current = sleepTimerMode;
  }, [sleepTimerMode]);

  // Discover available device Web Speech voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const sorted = [...list].sort((a, b) => {
        const aEg = a.lang.toLowerCase().startsWith('ar-eg') ? 0 : 1;
        const bEg = b.lang.toLowerCase().startsWith('ar-eg') ? 0 : 1;
        if (aEg !== bEg) return aEg - bEg;
        const aAr = a.lang.toLowerCase().startsWith('ar') ? 0 : 1;
        const bAr = b.lang.toLowerCase().startsWith('ar') ? 0 : 1;
        return aAr - bAr;
      });
      setDeviceVoices(
        sorted.map((v) => ({
          voiceURI: v.voiceURI,
          name: `${v.name} (${v.lang})`,
          lang: v.lang,
        }))
      );
    };
    syncVoices();
    window.speechSynthesis.onvoiceschanged = syncVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const revokeCurrentAudioUrl = useCallback(() => {
    if (objectUrlRef.current) {
      try {
        URL.revokeObjectURL(objectUrlRef.current);
      } catch {
        // Ignore
      }
      objectUrlRef.current = null;
    }
  }, []);

  const haltLowLevelEngines = useCallback(() => {
    playbackTokenRef.current += 1;

    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.removeAttribute('src');
        audioElRef.current.load();
      } catch {
        // Ignore
      }
    }
    revokeCurrentAudioUrl();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, [revokeCurrentAudioUrl]);

  const stop = useCallback(() => {
    haltLowLevelEngines();
    setStatus('idle');
    setActiveSessionKind('none');
    setSleepTimerModeState('off');
    setSleepRemainingSec(null);
    setAutoFollowPausedByUser(false);
  }, [haltLowLevelEngines]);

  const ensureAudioElement = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioElRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      audioElRef.current = audio;
    }
    audioElRef.current.playbackRate = prefsRef.current.speed;
    return audioElRef.current;
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      haltLowLevelEngines();
    };
  }, [haltLowLevelEngines]);

  // Core block runner supporting saved Dexie Blob -> fallback to chunked Web Speech
  const startSpeakingChunksWebSpeech = useCallback(
    (
      chunks: string[],
      startChunkIdx: number,
      token: number,
      onAllChunksFinished: () => void
    ) => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        chunks.length === 0
      ) {
        onAllChunksFinished();
        return;
      }

      webSpeechChunksRef.current = chunks;
      setActiveSourceEngine('instant_tts');

      const speakNext = (idx: number) => {
        if (playbackTokenRef.current !== token) return;
        if (idx >= chunks.length) {
          onAllChunksFinished();
          return;
        }

        webSpeechChunkIdxRef.current = idx;
        const chunkText = chunks[idx];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        const voices = window.speechSynthesis.getVoices();
        const chosenVoice = pickBestArabicVoice(
          voices,
          prefsRef.current.deviceVoiceUri
        );
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang;
        } else {
          utterance.lang = 'ar-EG';
        }
        utterance.rate = prefsRef.current.speed;

        utterance.onend = () => {
          if (playbackTokenRef.current !== token) return;
          speakNext(idx + 1);
        };

        utterance.onerror = () => {
          if (playbackTokenRef.current !== token) return;
          // Move forward gracefully rather than freezing forever
          speakNext(idx + 1);
        };

        setStatus('playing');
        window.speechSynthesis.speak(utterance);
      };

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      speakNext(startChunkIdx);
    },
    []
  );

  const playBlockAtIndex = useCallback(
    async (
      blockIdx: number,
      reportObj: ReportItem,
      blocksList: SpeakableBlock[],
      allowContinue: boolean
    ) => {
      if (blockIdx < 0 || blockIdx >= blocksList.length) {
        stop();
        return;
      }

      haltLowLevelEngines();
      const myToken = playbackTokenRef.current;

      const blk = blocksList[blockIdx];
      currentIndexRef.current = blockIdx;
      setCurrentBlockIndex(blockIdx);
      setActiveLabel(blk.sectionHeading || blk.displayLabel);
      setStatus('loading');
      saveAudioResumeIndex(reportObj.clientId, blockIdx);

      const handleBlockComplete = () => {
        if (playbackTokenRef.current !== myToken) return;

        if (sleepTimerModeRef.current === 'end_of_block') {
          setSleepTimerModeState('off');
          setSleepRemainingSec(null);
          setStatus('paused');
          return;
        }

        const shouldContinue =
          continuousOverrideRef.current !== null
            ? continuousOverrideRef.current
            : allowContinue && prefsRef.current.continuousMode;

        const nextIdx = blockIdx + 1;
        if (shouldContinue && nextIdx < blocksRef.current.length) {
          const targetReport = activeReportRef.current ?? reportObj;
          void playBlockAtIndex(
            nextIdx,
            targetReport,
            blocksRef.current,
            true
          );
        } else {
          setStatus('idle');
        }
      };

      // Step 1: Try saved offline Egyptian-Arabic Blob from Dexie if engineMode allows it
      let cachedBlob: Blob | null = null;
      if (prefsRef.current.engineMode !== 'instant_tts' && user?.id) {
        try {
          const key = buildAudioSegmentKey(reportObj.clientId, blk.nodeId);
          const seg = await getOfflineDb().audioSegments.get(key);
          if (playbackTokenRef.current !== myToken) return;
          if (seg?.blob && seg.contentHash === blk.contentHash) {
            cachedBlob = seg.blob;
          }
        } catch {
          // Fall back seamlessly to Web Speech
        }
      }

      if (cachedBlob) {
        const audio = ensureAudioElement();
        if (audio) {
          revokeCurrentAudioUrl();
          const objUrl = URL.createObjectURL(cachedBlob);
          objectUrlRef.current = objUrl;
          setActiveSourceEngine('saved_offline');
          audio.src = objUrl;
          audio.playbackRate = prefsRef.current.speed;

          audio.onended = () => {
            handleBlockComplete();
          };
          audio.onerror = () => {
            if (playbackTokenRef.current !== myToken) return;
            const fallbackChunks = splitForWebSpeech(blk.speakText, 180);
            startSpeakingChunksWebSpeech(
              fallbackChunks,
              0,
              myToken,
              handleBlockComplete
            );
          };

          try {
            await audio.play();
            if (playbackTokenRef.current === myToken) {
              setStatus('playing');
            }
            return;
          } catch {
            // Browser blocked autoplay or corrupted blob -> gracefully fall back to Web Speech
          }
        }
      }

      // Step 2: Instant Chunked Web Speech API fallback (never drops or blocks!)
      const chunks = splitForWebSpeech(blk.speakText, 180);
      if (chunks.length === 0) {
        handleBlockComplete();
        return;
      }

      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        setStatus('idle');
        showToast('متصفحك الحالي لا يدعم النطق التلقائي بدون ملف صوتي محفوظ.', 'error');
        return;
      }

      startSpeakingChunksWebSpeech(chunks, 0, myToken, handleBlockComplete);
    },
    [
      ensureAudioElement,
      haltLowLevelEngines,
      revokeCurrentAudioUrl,
      showToast,
      startSpeakingChunksWebSpeech,
      stop,
      user?.id,
    ]
  );

  const playReport = useCallback(
    async (report: ReportItem, startBlockIndex = 0) => {
      const extracted = extractSpeakableBlocks(report, {
        includeCodeCue: prefsRef.current.includeCodeCue,
        includeSummary: true,
      });

      if (extracted.length === 0) {
        showToast('لا يوجد نص مقروء في هذا التقرير بعد.', 'info');
        return;
      }

      continuousOverrideRef.current = true;
      setActiveSessionKind('report');
      setActiveReport(report);
      setActiveReportTitle(report.title);
      setBlocks(extracted);
      blocksRef.current = extracted;
      setAutoFollowPausedByUser(false);

      const safeIdx = Math.max(
        0,
        Math.min(extracted.length - 1, startBlockIndex)
      );
      await playBlockAtIndex(safeIdx, report, extracted, true);
    },
    [playBlockAtIndex, showToast]
  );

  const playSingleBlock = useCallback(
    async (
      report: ReportItem,
      blockIndex: number,
      options?: { forceSingleOnly?: boolean }
    ) => {
      const extracted = extractSpeakableBlocks(report, {
        includeCodeCue: prefsRef.current.includeCodeCue,
        includeSummary: true,
      });
      if (extracted.length === 0) {
        showToast('لا يوجد نص مقروء في هذه الفقرة.', 'info');
        return;
      }

      const continueFlag = options?.forceSingleOnly
        ? false
        : prefsRef.current.continuousMode;
      continuousOverrideRef.current = continueFlag;
      setActiveSessionKind('report');
      setActiveReport(report);
      setActiveReportTitle(report.title);
      setBlocks(extracted);
      blocksRef.current = extracted;
      setAutoFollowPausedByUser(false);

      const safeIdx = Math.max(0, Math.min(extracted.length - 1, blockIndex));
      await playBlockAtIndex(safeIdx, report, extracted, continueFlag);
    },
    [playBlockAtIndex, showToast]
  );

  const playSelection = useCallback(
    async (text: string, reportTitle = 'مقتطف محدد') => {
      const chunks = splitForWebSpeech(text, 180);
      if (chunks.length === 0) {
        showToast('النص المحدد لا يحتوي على كلمات مقروءة.', 'info');
        return;
      }

      haltLowLevelEngines();
      const myToken = playbackTokenRef.current;

      setActiveSessionKind('selection');
      setActiveReportTitle(reportTitle);
      setActiveLabel('تشغيل النص المحدد');
      setBlocks([]);
      blocksRef.current = [];

      startSpeakingChunksWebSpeech(chunks, 0, myToken, () => {
        if (playbackTokenRef.current === myToken) {
          setStatus('idle');
          setActiveSessionKind('none');
        }
      });
    },
    [haltLowLevelEngines, showToast, startSpeakingChunksWebSpeech]
  );

  const playMediaSourceUrl = useCallback(
    async (src: string, title: string, reportTitle = '') => {
      haltLowLevelEngines();
      const myToken = playbackTokenRef.current;
      const audio = ensureAudioElement();
      if (!audio) return;

      setActiveSessionKind('file');
      setActiveSourceEngine('audio_file');
      setActiveReportTitle(reportTitle || title);
      setActiveLabel(title);
      setStatus('loading');

      audio.src = src;
      audio.playbackRate = prefsRef.current.speed;
      audio.onended = () => {
        if (playbackTokenRef.current === myToken) {
          setStatus('idle');
        }
      };
      audio.onerror = () => {
        if (playbackTokenRef.current === myToken) {
          setStatus('idle');
          showToast('تعذر تشغيل الملف الصوتي.', 'error');
        }
      };

      try {
        await audio.play();
        if (playbackTokenRef.current === myToken) {
          setStatus('playing');
        }
      } catch {
        setStatus('paused');
        showToast('اضغط تشغيل لبدء الملف الصوتي.', 'info');
      }
    },
    [ensureAudioElement, haltLowLevelEngines, showToast]
  );

  const playAudioAttachment = useCallback(
    async (attachment: ReportAttachmentItem, reportTitle = '') => {
      const cached = await resolveAttachmentBlob(attachment.id);
      if (cached?.blob) {
        const objUrl = URL.createObjectURL(cached.blob);
        revokeCurrentAudioUrl();
        objectUrlRef.current = objUrl;
        await playMediaSourceUrl(objUrl, attachment.title, reportTitle);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        showToast(
          'الملف الصوتي غير محفوظ أوفلاين بعد — اتصل بالإنترنت لحفظه أولًا.',
          'error'
        );
        return;
      }

      try {
        const url = await resolveCloudDownloadUrl(attachment, {
          download: false,
        });
        if (!url) {
          showToast('لا يوجد مصدر لتشغيل الملف الصوتي.', 'error');
          return;
        }
        await playMediaSourceUrl(url, attachment.title, reportTitle);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'تعذر تشغيل الملف الصوتي.',
          'error'
        );
      }
    },
    [playMediaSourceUrl, revokeCurrentAudioUrl, showToast]
  );

  const playLocalAudioFile = useCallback(
    async (fileRec: ReportAudioFileRecord, reportTitle = '') => {
      const objUrl = URL.createObjectURL(fileRec.blob);
      revokeCurrentAudioUrl();
      objectUrlRef.current = objUrl;
      await playMediaSourceUrl(objUrl, fileRec.title, reportTitle);
    },
    [playMediaSourceUrl, revokeCurrentAudioUrl]
  );

  const pause = useCallback(() => {
    if (status !== 'playing' && status !== 'loading') return;
    if (
      activeSourceEngine === 'saved_offline' ||
      activeSourceEngine === 'audio_file'
    ) {
      audioElRef.current?.pause();
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // On Android Chrome, cancel cleanly & keep webSpeechChunkIdxRef for instant reliable resume
      playbackTokenRef.current += 1;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setStatus('paused');
  }, [activeSourceEngine, status]);

  const resume = useCallback(async () => {
    if (status !== 'paused') return;

    if (
      activeSourceEngine === 'saved_offline' ||
      activeSourceEngine === 'audio_file'
    ) {
      try {
        await audioElRef.current?.play();
        setStatus('playing');
      } catch {
        showToast('تعذر استئناف التشغيل الصوتي.', 'error');
      }
      return;
    }

    const token = playbackTokenRef.current + 1;
    playbackTokenRef.current = token;
    const chunks = webSpeechChunksRef.current;
    const startIdx = webSpeechChunkIdxRef.current;

    if (activeSessionKind === 'selection') {
      startSpeakingChunksWebSpeech(chunks, startIdx, token, () => {
        if (playbackTokenRef.current === token) {
          setStatus('idle');
          setActiveSessionKind('none');
        }
      });
      return;
    }

    const targetReport = activeReportRef.current;
    if (!targetReport) return;

    startSpeakingChunksWebSpeech(chunks, startIdx, token, () => {
      if (playbackTokenRef.current !== token) return;
      const nextIdx = currentIndexRef.current + 1;
      const shouldCont =
        continuousOverrideRef.current !== null
          ? continuousOverrideRef.current
          : prefsRef.current.continuousMode;

      if (shouldCont && nextIdx < blocksRef.current.length) {
        void playBlockAtIndex(nextIdx, targetReport, blocksRef.current, true);
      } else {
        setStatus('idle');
      }
    });
  }, [
    activeSessionKind,
    activeSourceEngine,
    playBlockAtIndex,
    showToast,
    startSpeakingChunksWebSpeech,
    status,
  ]);

  const nextBlock = useCallback(async () => {
    const rep = activeReportRef.current;
    if (!rep || blocksRef.current.length === 0) return;
    const nextIdx = Math.min(
      blocksRef.current.length - 1,
      currentIndexRef.current + 1
    );
    if (nextIdx === currentIndexRef.current && status === 'playing') return;
    await playBlockAtIndex(nextIdx, rep, blocksRef.current, true);
  }, [playBlockAtIndex, status]);

  const prevBlock = useCallback(async () => {
    const rep = activeReportRef.current;
    if (!rep || blocksRef.current.length === 0) return;
    const prevIdx = Math.max(0, currentIndexRef.current - 1);
    await playBlockAtIndex(prevIdx, rep, blocksRef.current, true);
  }, [playBlockAtIndex]);

  const seekBlock = useCallback(
    async (blockIndex: number) => {
      const rep = activeReportRef.current;
      if (!rep || blocksRef.current.length === 0) return;
      await playBlockAtIndex(
        Math.max(0, Math.min(blocksRef.current.length - 1, blockIndex)),
        rep,
        blocksRef.current,
        true
      );
    },
    [playBlockAtIndex]
  );

  const refreshActiveReportContent = useCallback((updatedReport: ReportItem) => {
    if (activeReportIdRef.current !== updatedReport.clientId) return;
    setActiveReport(updatedReport);
    setActiveReportTitle(updatedReport.title);
    const updatedBlocks = extractSpeakableBlocks(updatedReport, {
      includeCodeCue: prefsRef.current.includeCodeCue,
      includeSummary: true,
    });
    setBlocks(updatedBlocks);
    blocksRef.current = updatedBlocks;
  }, []);

  // Sleep Timer countdown interval
  const setSleepTimerMode = useCallback((mode: SleepTimerMode) => {
    setSleepTimerModeState(mode);
    if (mode === '10m') setSleepRemainingSec(600);
    else if (mode === '20m') setSleepRemainingSec(1200);
    else if (mode === '30m') setSleepRemainingSec(1800);
    else setSleepRemainingSec(null);
  }, []);

  useEffect(() => {
    if (
      sleepTimerMode === 'off' ||
      sleepTimerMode === 'end_of_block' ||
      status !== 'playing'
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(timer);
          setSleepTimerModeState('off');
          pause();
          showToast('انتهى مؤقت النوم — تم إيقاف التشغيل مؤقتًا.', 'info');
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [sleepTimerMode, status, pause, showToast]);

  // Lock-Screen & Bluetooth MediaSession Controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }

    if (status === 'idle') {
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    navigator.mediaSession.playbackState =
      status === 'playing' ? 'playing' : 'paused';

    const currentBlk = blocks[currentBlockIndex];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentBlk?.sectionHeading || activeLabel || activeReportTitle,
        artist: activeReportTitle || 'مفكرة الأبحاث',
        album:
          activeSourceEngine === 'saved_offline'
            ? 'صوت مصري محفوظ أوفلاين'
            : 'الاستماع الذكي',
        artwork: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      });
    } catch {
      // Ignore on unsupported mobile webviews
    }

    navigator.mediaSession.setActionHandler('play', () => void resume());
    navigator.mediaSession.setActionHandler('pause', () => pause());
    navigator.mediaSession.setActionHandler('stop', () => stop());
    navigator.mediaSession.setActionHandler(
      'previoustrack',
      activeSessionKind === 'report' ? () => void prevBlock() : null
    );
    navigator.mediaSession.setActionHandler(
      'nexttrack',
      activeSessionKind === 'report' ? () => void nextBlock() : null
    );
  }, [
    activeLabel,
    activeReportTitle,
    activeSessionKind,
    activeSourceEngine,
    blocks,
    currentBlockIndex,
    nextBlock,
    pause,
    prevBlock,
    resume,
    status,
    stop,
  ]);

  const setSpeed = useCallback((speed: PlaybackSpeed) => {
    setPrefs((prev) => ({ ...prev, speed }));
    if (audioElRef.current) {
      audioElRef.current.playbackRate = speed;
    }
  }, []);

  const cycleSpeed = useCallback(() => {
    setPrefs((prev) => {
      const idx = PLAYBACK_SPEEDS.indexOf(prev.speed);
      const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
      if (audioElRef.current) {
        audioElRef.current.playbackRate = next;
      }
      return { ...prev, speed: next };
    });
  }, []);

  const openAudioStudio = useCallback((report?: ReportItem | null) => {
    if (report) {
      setActiveReport(report);
      setActiveReportTitle(report.title);
      const extracted = extractSpeakableBlocks(report, {
        includeCodeCue: prefsRef.current.includeCodeCue,
        includeSummary: true,
      });
      setBlocks(extracted);
      blocksRef.current = extracted;
    }
    setStudioOpen(true);
  }, []);

  const currentBlock =
    activeSessionKind === 'report' && blocks[currentBlockIndex]
      ? blocks[currentBlockIndex]
      : null;

  const value = useMemo<AudioPlayerContextValue>(
    () => ({
      status,
      activeSessionKind,
      activeReport,
      activeReportId: activeReport?.clientId ?? null,
      activeReportTitle,
      activeLabel,
      blocks,
      currentBlockIndex,
      currentBlock,
      activeSourceEngine,
      prefs,
      deviceVoices,
      ttsServerStatus,
      sleepTimerMode,
      sleepRemainingSec,
      setSleepTimerMode,
      autoFollowPausedByUser,
      setAutoFollowPausedByUser,
      selectionDockVisible,
      setSelectionDockVisible,
      studioOpen,
      openAudioStudio,
      closeAudioStudio: () => setStudioOpen(false),
      setSpeed,
      cycleSpeed,
      setEngineMode: (engineMode) =>
        setPrefs((p) => ({ ...p, engineMode })),
      setNeuralVoiceId: (neuralVoiceId) =>
        setPrefs((p) => ({ ...p, neuralVoiceId })),
      setDeviceVoiceUri: (deviceVoiceUri) =>
        setPrefs((p) => ({ ...p, deviceVoiceUri })),
      setContinuousMode: (continuousMode) =>
        setPrefs((p) => ({ ...p, continuousMode })),
      setAutoFollowScroll: (autoFollowScroll) =>
        setPrefs((p) => ({ ...p, autoFollowScroll })),
      setIncludeCodeCue: (includeCodeCue) =>
        setPrefs((p) => ({ ...p, includeCodeCue })),
      playReport,
      playSingleBlock,
      playSelection,
      playAudioAttachment,
      playLocalAudioFile,
      pause,
      resume,
      stop,
      nextBlock,
      prevBlock,
      seekBlock,
      refreshActiveReportContent,
    }),
    [
      activeLabel,
      activeReport,
      activeReportTitle,
      activeSessionKind,
      activeSourceEngine,
      autoFollowPausedByUser,
      blocks,
      currentBlock,
      currentBlockIndex,
      cycleSpeed,
      deviceVoices,
      nextBlock,
      openAudioStudio,
      pause,
      playAudioAttachment,
      playLocalAudioFile,
      playReport,
      playSelection,
      playSingleBlock,
      prefs,
      prevBlock,
      refreshActiveReportContent,
      resume,
      seekBlock,
      selectionDockVisible,
      setSleepTimerMode,
      setSpeed,
      sleepRemainingSec,
      sleepTimerMode,
      status,
      stop,
      studioOpen,
      ttsServerStatus,
    ]
  );

  return (
    <AudioPlayerContext.Provider value={value}>
      {children}
    </AudioPlayerContext.Provider>
  );
}

export function useAudioPlayer() {
  const ctx = useContext(AudioPlayerContext);
  if (!ctx) {
    throw new Error(
      'useAudioPlayer must be used within AudioPlayerProvider.'
    );
  }
  return ctx;
}
