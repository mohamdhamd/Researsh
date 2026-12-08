import { z } from 'zod';
import {
  cleanRawAiText,
  formatZodIssuePath,
  normalizeSmartQuotesAndCommas,
} from '@/lib/import-schema';
import {
  buildJsonRepairPrompt,
  type JsonDoctorDiagnostic,
} from '@/lib/json-doctor';
import type {
  StructuredSummary,
  StructuredSummaryTerm,
  SummaryDepthStyle,
} from '@/types';

export const SummaryTermImportSchema = z.object({
  term: z
    .string({ error: 'اسم المصطلح أو الرقم (term) مطلوب' })
    .trim()
    .min(1, 'اسم المصطلح لا يمكن أن يكون فارغًا')
    .max(300),
  meaning: z
    .string({ error: 'شرح المصطلح (meaning) مطلوب' })
    .trim()
    .min(1, 'شرح المصطلح لا يمكن أن يكون فارغًا')
    .max(1000),
});

export const SummaryImportSchema = z.object({
  tldr: z
    .string({ error: 'حقل tldr (الزتونة) مطلوب كنص' })
    .trim()
    .min(5, 'ملخص الزتونة (tldr) يجب أن لا يقل عن 5 أحرف')
    .max(3000, 'ملخص الزتونة طويل جدًا'),
  keyPoints: z
    .array(z.string().trim().min(1, 'النقطة لا يمكن أن تكون فارغة').max(1000), {
      error: 'يجب تضمين مصفوفة keyPoints تحتوي على أهم النقاط',
    })
    .min(1, 'يجب أن يحتوي حقل keyPoints على نقطة واحدة على الأقل')
    .max(30, 'الحد الأقصى هو 30 نقطة'),
  keyTerms: z
    .array(SummaryTermImportSchema)
    .max(40)
    .nullish()
    .transform((v) => v ?? []),
  actionableTakeaway: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v ?? ''),
});

export type SummaryImportData = z.infer<typeof SummaryImportSchema>;

export type SummaryDoctorStatus =
  | 'empty'
  | 'valid'
  | 'fixable'
  | 'plain_text'
  | 'schema_error'
  | 'syntax_error';

export interface SummaryDoctorReport {
  status: SummaryDoctorStatus;
  data?: SummaryImportData;
  plainTextFallback: SummaryImportData | null;
  candidateJson: string;
  fixedJson?: string;
  autoFixesApplied: string[];
  autoFixesAvailable: string[];
  diagnostics: JsonDoctorDiagnostic[];
  repairPrompt: string;
}

/**
 * Strips simple markdown bold/italic formatting for crisp bullet strings.
 */
function stripBulletPrefix(line: string): string {
  return line
    .trim()
    .replace(/^[-•*+]\s+/, '')
    .replace(/^\d+[.)]\s+/, '')
    .trim();
}

/**
 * Smart Plain-Text / Markdown fallback parser so non-JSON paste is NEVER a dead end.
 */
export function parsePlainTextSummaryFallback(
  rawText: string
): SummaryImportData | null {
  const cleaned = rawText
    .replace(/```[\s\S]*?```/g, '')
    .trim();
  const source = cleaned || rawText.trim();
  if (source.length < 5) return null;

  const lines = source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  const bulletLines: string[] = [];
  const proseLines: string[] = [];

  for (const line of lines) {
    if (/^([-•*+]|\d+[.)])\s+/.test(line)) {
      const stripped = stripBulletPrefix(line);
      if (stripped) bulletLines.push(stripped);
    } else if (/^#{1,3}\s+/.test(line)) {
      const headingText = line.replace(/^#{1,3}\s+/, '').trim();
      if (headingText && proseLines.length > 0) {
        bulletLines.push(headingText);
      } else if (headingText) {
        proseLines.push(headingText);
      }
    } else {
      proseLines.push(line);
    }
  }

  let tldr = proseLines[0] ?? bulletLines[0] ?? '';
  if (tldr.length < 5 && proseLines.length > 1) {
    tldr = proseLines.slice(0, 2).join(' — ');
  }
  if (tldr.length < 5) {
    tldr = source.slice(0, 280);
  }
  if (tldr.length > 2900) {
    tldr = `${tldr.slice(0, 2897)}...`;
  }

  const remainingProse = proseLines.slice(1).filter((p) => p.length > 3);
  const keyPoints = (
    bulletLines.length > 0 ? bulletLines : remainingProse.length > 0 ? remainingProse : [tldr]
  ).slice(0, 15);

  return {
    tldr,
    keyPoints,
    keyTerms: [],
    actionableTakeaway: '',
  };
}

function tryCoerceSummaryObject(rawObj: unknown): {
  repairedObj: unknown;
  appliedNotes: string[];
} {
  if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) {
    return { repairedObj: rawObj, appliedNotes: [] };
  }
  const clone = structuredClone(rawObj) as Record<string, unknown>;
  const notes: string[] = [];

  if (typeof clone.keyPoints === 'string') {
    const splitPoints = clone.keyPoints
      .split(/\r?\n/)
      .map(stripBulletPrefix)
      .filter(Boolean);
    if (splitPoints.length > 0) {
      clone.keyPoints = splitPoints;
      notes.push('تحويل keyPoints من نص إلى قائمة نقاط');
    }
  }

  if (Array.isArray(clone.keyTerms)) {
    let fixedTerm = false;
    clone.keyTerms = clone.keyTerms
      .map((entry) => {
        if (typeof entry === 'string') {
          fixedTerm = true;
          const parts = entry.split(/[:\-–]/);
          return {
            term: (parts[0] ?? entry).trim(),
            meaning: (parts.slice(1).join(':') || entry).trim(),
          };
        }
        return entry;
      })
      .filter(Boolean);
    if (fixedTerm) {
      notes.push('تنسيق مصفوفة keyTerms لتطابق term و meaning');
    }
  }

  return { repairedObj: clone, appliedNotes: notes };
}

function buildSummaryZodDiagnostics(error: z.ZodError): JsonDoctorDiagnostic[] {
  return error.issues.slice(0, 12).map((issue, idx) => {
    const fieldName = formatZodIssuePath(issue.path);
    const key = issue.path[0];
    let title = `مشكلة في الحقل "${fieldName}"`;
    if (key === 'tldr') title = 'ملخص الزتونة (tldr) غير مكتمل أو مفقود';
    else if (key === 'keyPoints') title = 'قائمة أهم النقاط (keyPoints) غير مكتملة';
    else if (key === 'keyTerms') title = 'بنية المصطلحات (keyTerms) غير صحيحة';

    return {
      id: `sum-zod-${idx}`,
      kind: 'schema',
      path: fieldName,
      arabicTitle: title,
      arabicDetail: issue.message,
    };
  });
}

/**
 * Dual-mode parser for AI Summary output:
 * Supports strict JSON, auto-fixable JSON, Smart JSON Doctor diagnostics + Repair Prompt,
 * AND non-blocking plain-text/Markdown fallback.
 */
export function diagnoseAndParseSummaryInput(
  rawInput: string
): SummaryDoctorReport {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      status: 'empty',
      plainTextFallback: null,
      candidateJson: '',
      autoFixesApplied: [],
      autoFixesAvailable: [],
      diagnostics: [],
      repairPrompt: '',
    };
  }

  const plainTextFallback = parsePlainTextSummaryFallback(trimmed);
  const looksLikeJsonAttempt =
    trimmed.includes('{') || trimmed.includes('"tldr"') || trimmed.includes('"keyPoints"');

  if (!looksLikeJsonAttempt) {
    return {
      status: 'plain_text',
      plainTextFallback,
      candidateJson: trimmed,
      autoFixesApplied: [],
      autoFixesAvailable: [],
      diagnostics: [],
      repairPrompt: '',
    };
  }

  const { candidate, hadMarkdownFence, hadConversationalWrapper } =
    cleanRawAiText(trimmed);
  const autoFixesApplied: string[] = [];
  if (hadMarkdownFence) {
    autoFixesApplied.push('تم إزالة أقواس الكود (```json) تلقائيًا');
  }
  if (hadConversationalWrapper) {
    autoFixesApplied.push('تم استخراج كتلة الـ JSON وتجاهل النص المحيط');
  }

  // Pass 1: Strict JSON parse
  try {
    const parsedStrict = JSON.parse(candidate) as unknown;
    const strictValidation = SummaryImportSchema.safeParse(parsedStrict);
    if (strictValidation.success) {
      return {
        status: 'valid',
        data: strictValidation.data,
        plainTextFallback,
        candidateJson: candidate,
        autoFixesApplied,
        autoFixesAvailable: [],
        diagnostics: [],
        repairPrompt: '',
      };
    }

    const coerced = tryCoerceSummaryObject(parsedStrict);
    if (coerced.appliedNotes.length > 0) {
      const coercedValidation = SummaryImportSchema.safeParse(
        coerced.repairedObj
      );
      if (coercedValidation.success) {
        return {
          status: 'fixable',
          data: coercedValidation.data,
          plainTextFallback,
          candidateJson: candidate,
          fixedJson: JSON.stringify(coerced.repairedObj, null, 2),
          autoFixesApplied,
          autoFixesAvailable: coerced.appliedNotes,
          diagnostics: buildSummaryZodDiagnostics(strictValidation.error),
          repairPrompt: '',
        };
      }
    }

    const diagnostics = buildSummaryZodDiagnostics(strictValidation.error);
    return {
      status: 'schema_error',
      plainTextFallback,
      candidateJson: candidate,
      autoFixesApplied,
      autoFixesAvailable: [],
      diagnostics,
      repairPrompt: buildJsonRepairPrompt(candidate, diagnostics),
    };
  } catch (err) {
    // Pass 2: Try smart quotes + trailing comma auto-fix
    const normalized = normalizeSmartQuotesAndCommas(candidate);
    const fixNotes: string[] = [];
    if (/[\u201C\u201D\u201E\u201F\u2018\u2019]/.test(candidate)) {
      fixNotes.push('تصحيح علامات التنصيص المائلة (“ ”) تلقائيًا');
    }
    if (/,\s*[}\]]/.test(candidate)) {
      fixNotes.push('إزالة الفواصل الزائدة (Trailing Commas)');
    }

    if (fixNotes.length > 0 && normalized !== candidate) {
      try {
        const parsedFixed = JSON.parse(normalized) as unknown;
        const coerced = tryCoerceSummaryObject(parsedFixed);
        const validation = SummaryImportSchema.safeParse(coerced.repairedObj);
        if (validation.success) {
          return {
            status: 'fixable',
            data: validation.data,
            plainTextFallback,
            candidateJson: candidate,
            fixedJson: JSON.stringify(coerced.repairedObj, null, 2),
            autoFixesApplied,
            autoFixesAvailable: [...fixNotes, ...coerced.appliedNotes],
            diagnostics: [],
            repairPrompt: '',
          };
        }
        const diagnostics = buildSummaryZodDiagnostics(validation.error);
        return {
          status: 'schema_error',
          plainTextFallback,
          candidateJson: normalized,
          autoFixesApplied: [...autoFixesApplied, ...fixNotes],
          autoFixesAvailable: [],
          diagnostics,
          repairPrompt: buildJsonRepairPrompt(normalized, diagnostics),
        };
      } catch {
        // Fall through to syntax error diagnostic
      }
    }

    const message = err instanceof Error ? err.message : 'صيغة JSON غير مكتملة';
    const diagnostics: JsonDoctorDiagnostic[] = [
      {
        id: 'sum-syntax-0',
        kind: 'syntax',
        path: 'JSON',
        arabicTitle: 'خطأ نحوي في تركيب كود الـ JSON',
        arabicDetail: `تعذر قراءة الكود كـ JSON سليم (${message}). تأكد من إغلاق الأقواس أو استخدم زر الحفظ كملخص نصي سريع.`,
      },
    ];
    return {
      status: 'syntax_error',
      plainTextFallback,
      candidateJson: candidate,
      autoFixesApplied,
      autoFixesAvailable: [],
      diagnostics,
      repairPrompt: buildJsonRepairPrompt(candidate, diagnostics),
    };
  }
}

export function buildStructuredSummaryRecord(
  data: SummaryImportData,
  style?: SummaryDepthStyle
): StructuredSummary {
  const cleanTerms: StructuredSummaryTerm[] = (data.keyTerms ?? [])
    .map((t) => ({ term: t.term.trim(), meaning: t.meaning.trim() }))
    .filter((t) => t.term && t.meaning);

  return {
    tldr: data.tldr.trim(),
    keyPoints: data.keyPoints.map((p) => p.trim()).filter(Boolean),
    keyTerms: cleanTerms,
    actionableTakeaway: (data.actionableTakeaway ?? '').trim(),
    ...(style ? { style } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function formatStructuredSummaryForClipboard(
  title: string,
  summary: StructuredSummary
): string {
  const lines: string[] = [];
  if (title.trim()) {
    lines.push(`📌 ملخص: ${title.trim()}`);
  }
  lines.push(`\nالزتونة:\n${summary.tldr}`);

  if (summary.keyPoints.length > 0) {
    lines.push('\nأهم النقاط:');
    for (const point of summary.keyPoints) {
      lines.push(`• ${point}`);
    }
  }

  if (summary.keyTerms && summary.keyTerms.length > 0) {
    lines.push('\nمصطلحات وأرقام مهمة:');
    for (const term of summary.keyTerms) {
      lines.push(`- ${term.term}: ${term.meaning}`);
    }
  }

  if (summary.actionableTakeaway?.trim()) {
    lines.push(`\nالخلاصة العملية:\n${summary.actionableTakeaway.trim()}`);
  }

  return lines.join('\n').trim();
}

export function buildSpeakableSummaryText(summary: StructuredSummary): string {
  const parts: string[] = [`ملخص التقرير. الزتونة: ${summary.tldr}`];
  if (summary.keyPoints.length > 0) {
    parts.push(`أهم النقاط: ${summary.keyPoints.join('. ')}`);
  }
  if (summary.keyTerms && summary.keyTerms.length > 0) {
    parts.push(
      `مصطلحات مهمة: ${summary.keyTerms
        .map((t) => `${t.term}: ${t.meaning}`)
        .join('. ')}`
    );
  }
  if (summary.actionableTakeaway?.trim()) {
    parts.push(`الخلاصة العملية: ${summary.actionableTakeaway.trim()}`);
  }
  return parts.join('\n');
}
