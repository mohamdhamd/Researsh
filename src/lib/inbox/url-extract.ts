import type { InboxItem, InboxItemKind } from '@/types';

const HTTP_URL_REGEX = /https?:\/\/[^\s<>"')\]]+/i;

/**
 * Automatically detects the first HTTP(S) URL inside freeform capture text.
 */
export function extractFirstHttpUrl(rawText: string): {
  url: string;
  cleanedText: string;
  detectedKind: 'thought' | 'link';
} {
  const match = rawText.match(HTTP_URL_REGEX);
  if (!match) {
    return {
      url: '',
      cleanedText: rawText.trim(),
      detectedKind: 'thought',
    };
  }

  let extracted = match[0].trim();
  while (/[.,،؛:!؟)\]]$/.test(extracted)) {
    extracted = extracted.slice(0, -1);
  }

  const remaining = rawText.replace(match[0], '').replace(/\s{2,}/g, ' ').trim();

  return {
    url: extracted,
    cleanedText: remaining,
    detectedKind: 'link',
  };
}

/**
 * Formats an inbox item into structured raw text ready to pre-fill AI Report Studio.
 */
export function formatInboxItemForAiPrompt(item: Pick<InboxItem, 'content' | 'url' | 'kind'>): string {
  const parts: string[] = [];
  if (item.content.trim()) {
    parts.push(item.content.trim());
  }
  if (item.url.trim()) {
    parts.push(`الرابط المرجعي: ${item.url.trim()}`);
  }
  if (item.kind === 'image' && parts.length === 0) {
    parts.push('لقطة / صورة مرجعية محفوظة من صندوق الوارد.');
  }
  return parts.join('\n\n');
}

/**
 * Derives a clean concise Arabic/English draft report title from an inbox item.
 */
export function deriveDraftTitleFromInbox(
  item: Pick<InboxItem, 'content' | 'url'>
): string {
  const firstLine = item.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);

  if (firstLine) {
    const cleaned = firstLine.length > 65 ? `${firstLine.slice(0, 62)}...` : firstLine;
    return cleaned.length >= 2 ? cleaned : `مسودة: ${cleaned}`;
  }

  if (item.url.trim()) {
    try {
      const host = new URL(item.url.trim()).hostname.replace(/^www\./, '');
      return `ملخص رابط: ${host}`;
    } catch {
      return 'مسودة من صندوق الوارد';
    }
  }

  return 'مسودة بحثية سريعة';
}

export function getInboxKindLabel(kind: InboxItemKind): string {
  if (kind === 'link') return 'رابط';
  if (kind === 'image') return 'صورة';
  return 'فكرة';
}
