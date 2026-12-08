'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  type AudioSegmentRecord,
  getOfflineDb,
  type ReportAudioFileRecord,
} from '@/lib/offline/db';
import type { SpeakableBlock } from '@/lib/audio/speech-extractor';
import {
  AZURE_EGYPTIAN_VOICES,
  type TtsProviderId,
  type TtsVoiceOption,
} from '@/lib/audio/tts-providers';

export interface TtsServerStatus {
  checked: boolean;
  available: boolean;
  provider: TtsProviderId | null;
  voices: TtsVoiceOption[];
}

export function buildAudioSegmentKey(
  reportClientId: string,
  nodeId: string
): string {
  return `${reportClientId}::${nodeId}`;
}

export function estimateSpeechDurationSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1.5, Math.round((words / 2.2) * 10) / 10);
}

export async function measureAudioBlobDuration(
  blob: Blob,
  fallbackText = ''
): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    return estimateSpeechDurationSeconds(fallbackText);
  }
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<number>((resolve) => {
      const audio = new Audio();
      const timer = window.setTimeout(() => {
        resolve(estimateSpeechDurationSeconds(fallbackText));
      }, 2500);
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.round(audio.duration * 10) / 10
            : estimateSpeechDurationSeconds(fallbackText)
        );
      };
      audio.onerror = () => {
        window.clearTimeout(timer);
        resolve(estimateSpeechDurationSeconds(fallbackText));
      };
      audio.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function useTtsServerStatus(isOnline: boolean): TtsServerStatus {
  const [status, setStatus] = useState<TtsServerStatus>({
    checked: false,
    available: false,
    provider: null,
    voices: AZURE_EGYPTIAN_VOICES,
  });

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    void fetch('/api/tts/status', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as Partial<TtsServerStatus>;
      })
      .then((data) => {
        if (!active || !data) return;
        setStatus({
          checked: true,
          available: Boolean(data.available),
          provider: data.provider ?? null,
          voices:
            Array.isArray(data.voices) && data.voices.length > 0
              ? data.voices
              : AZURE_EGYPTIAN_VOICES,
        });
      })
      .catch(() => {
        if (active) {
          setStatus((prev) => ({ ...prev, checked: true, available: false }));
        }
      });
    return () => {
      active = false;
    };
  }, [isOnline]);

  return status;
}

export function useLiveReportAudioMap(
  userId: string | undefined,
  reportClientId: string
): Map<string, AudioSegmentRecord> {
  const rows = useLiveQuery(async () => {
    if (!userId || !reportClientId) return [];
    return getOfflineDb()
      .audioSegments.where('[userId+reportClientId]')
      .equals([userId, reportClientId])
      .toArray();
  }, [userId, reportClientId]);

  const map = new Map<string, AudioSegmentRecord>();
  for (const row of rows ?? []) {
    map.set(row.nodeId, row);
  }
  return map;
}

export function useLiveReportAudioFiles(
  userId: string | undefined,
  reportClientId: string
): ReportAudioFileRecord[] {
  const rows = useLiveQuery(async () => {
    if (!userId || !reportClientId) return [];
    return getOfflineDb()
      .reportAudioFiles.where('[userId+reportClientId]')
      .equals([userId, reportClientId])
      .toArray();
  }, [userId, reportClientId]);

  return rows ?? [];
}

/**
 * Generates neural TTS audio for a single SpeakableBlock via /api/tts and persists in Dexie `audioSegments`.
 */
export async function generateAndCacheBlockAudio(params: {
  userId: string;
  reportClientId: string;
  block: SpeakableBlock;
  voiceId: string;
  signal?: AbortSignal;
}): Promise<AudioSegmentRecord> {
  const { userId, reportClientId, block, voiceId, signal } = params;

  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: block.speakText,
      voice: voiceId,
      rate: 1,
    }),
    signal,
  });

  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errJson.error ?? 'تعذر توليد الصوت لهذه الفقرة.');
  }

  const mimeType = (res.headers.get('content-type') || 'audio/mpeg')
    .split(';')[0]
    .trim();
  const blob = await res.blob();
  const durationSec = await measureAudioBlobDuration(blob, block.speakText);

  const record: AudioSegmentRecord = {
    key: buildAudioSegmentKey(reportClientId, block.nodeId),
    userId,
    reportClientId,
    nodeId: block.nodeId,
    blockIndex: block.blockIndex,
    contentHash: block.contentHash,
    voiceId,
    blob,
    mimeType,
    durationSec,
    sizeBytes: blob.size,
    createdAt: new Date().toISOString(),
  };

  await getOfflineDb().audioSegments.put(record);
  return record;
}

/**
 * Incrementally generates and saves offline audio for missing/edited SpeakableBlocks (max 2 concurrent).
 */
export async function generateOfflineAudioPack(params: {
  userId: string;
  reportClientId: string;
  blocks: SpeakableBlock[];
  voiceId: string;
  signal?: AbortSignal;
  onProgress?: (info: { done: number; total: number }) => void;
}): Promise<{ generated: number; skippedCached: number }> {
  const { userId, reportClientId, blocks, voiceId, signal, onProgress } = params;
  const db = getOfflineDb();

  const existing = await db.audioSegments
    .where('[userId+reportClientId]')
    .equals([userId, reportClientId])
    .toArray();
  const existingMap = new Map(existing.map((e) => [e.nodeId, e]));

  const pendingBlocks = blocks.filter((b) => {
    const match = existingMap.get(b.nodeId);
    return (
      !match ||
      match.contentHash !== b.contentHash ||
      match.voiceId !== voiceId
    );
  });

  const total = pendingBlocks.length;
  const skippedCached = blocks.length - total;
  if (total === 0) {
    onProgress?.({ done: 0, total: 0 });
    return { generated: 0, skippedCached };
  }

  let done = 0;
  onProgress?.({ done: 0, total });

  let cursor = 0;
  async function worker() {
    while (cursor < pendingBlocks.length) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const idx = cursor;
      cursor += 1;
      const targetBlock = pendingBlocks[idx];
      await generateAndCacheBlockAudio({
        userId,
        reportClientId,
        block: targetBlock,
        voiceId,
        signal,
      });
      done += 1;
      onProgress?.({ done, total });
    }
  }

  const concurrency = Math.min(2, pendingBlocks.length);
  await Promise.all(Array.from({ length: concurrency }).map(() => worker()));

  return { generated: done, skippedCached };
}

/**
 * Combines cached MP3 audio segments in block order into a single downloadable audio file.
 */
export async function downloadReportOfflineAudioPack(params: {
  userId: string;
  reportClientId: string;
  reportTitle: string;
  blocks: SpeakableBlock[];
}): Promise<void> {
  const { userId, reportClientId, reportTitle, blocks } = params;
  const rows = await getOfflineDb()
    .audioSegments.where('[userId+reportClientId]')
    .equals([userId, reportClientId])
    .toArray();
  const byNodeId = new Map(rows.map((r) => [r.nodeId, r]));

  const orderedBlobs: Blob[] = [];
  let mimeType = 'audio/mpeg';
  for (const blk of blocks) {
    const seg = byNodeId.get(blk.nodeId);
    if (seg?.blob) {
      orderedBlobs.push(seg.blob);
      mimeType = seg.mimeType || mimeType;
    }
  }

  if (orderedBlobs.length === 0) {
    throw new Error('لا توجد مقاطع صوتية محفوظة لهذا التقرير بعد.');
  }

  // Merge cleanly (if WAV headers present strip extra 44-byte headers cleanly; MP3 frames concatenate directly)
  let mergedBlob: Blob;
  let ext = 'mp3';

  if (mimeType.includes('wav')) {
    ext = 'wav';
    const pcmChunks: Uint8Array[] = [];
    let headerChunk: Uint8Array | null = null;
    for (let i = 0; i < orderedBlobs.length; i += 1) {
      const ab = await orderedBlobs[i].arrayBuffer();
      const bytes = new Uint8Array(ab);
      if (i === 0 && bytes.length > 44) {
        headerChunk = new Uint8Array(bytes.slice(0, 44));
        pcmChunks.push(bytes.slice(44));
      } else if (bytes.length > 44) {
        pcmChunks.push(bytes.slice(44));
      }
    }
    const totalPcm = pcmChunks.reduce((acc, c) => acc + c.byteLength, 0);
    if (headerChunk) {
      const view = new DataView(headerChunk.buffer);
      view.setUint32(4, 36 + totalPcm, true);
      view.setUint32(40, totalPcm, true);
      mergedBlob = new Blob([headerChunk.buffer as ArrayBuffer, ...pcmChunks.map((c) => c.buffer as ArrayBuffer)], {
        type: 'audio/wav',
      });
    } else {
      mergedBlob = new Blob(orderedBlobs, { type: mimeType });
    }
  } else {
    mergedBlob = new Blob(orderedBlobs, { type: 'audio/mpeg' });
  }

  const safeTitle =
    reportTitle
      .trim()
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, '-')
      .slice(0, 60) || 'report-audio';

  const url = URL.createObjectURL(mergedBlob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
}

export async function clearReportOfflineAudio(
  userId: string,
  reportClientId: string
): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const db = getOfflineDb();
  const keys = await db.audioSegments
    .where('[userId+reportClientId]')
    .equals([userId, reportClientId])
    .primaryKeys();
  if (keys.length > 0) {
    await db.audioSegments.bulkDelete(keys);
  }
  return keys.length;
}

export async function clearAllAudioCache(userId: string): Promise<number> {
  if (typeof window === 'undefined') return 0;
  const db = getOfflineDb();
  const keys = await db.audioSegments
    .where('userId')
    .equals(userId)
    .primaryKeys();
  if (keys.length > 0) {
    await db.audioSegments.bulkDelete(keys);
  }
  return keys.length;
}

export async function saveStandaloneReportAudioFile(params: {
  userId: string;
  reportClientId: string;
  file: File;
  title?: string;
}): Promise<ReportAudioFileRecord> {
  const { userId, reportClientId, file } = params;
  const durationSec = await measureAudioBlobDuration(file);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `af-${Date.now()}`;
  const rec: ReportAudioFileRecord = {
    id,
    userId,
    reportClientId,
    title: params.title?.trim() || file.name.replace(/\.[^/.]+$/, '') || 'ملخص صوتي',
    blob: file,
    mimeType: file.type || 'audio/mpeg',
    durationSec,
    sizeBytes: file.size,
    uploadStatus: 'local_only',
    createdAt: new Date().toISOString(),
  };
  await getOfflineDb().reportAudioFiles.put(rec);
  return rec;
}
