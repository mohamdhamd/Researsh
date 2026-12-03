import type { ZodIssue } from 'zod';
import {
  cleanRawAiText,
  formatZodIssuePath,
  normalizeSmartQuotesAndCommas,
  type ResearchImport,
  ResearchImportSchema,
  SUPPORTED_IMPORT_BLOCK_TYPES,
} from '@/lib/import-schema';

export interface JsonSnippetLine {
  lineNumber: number;
  text: string;
  isError: boolean;
}

export interface JsonDoctorDiagnostic {
  id: string;
  kind: 'syntax' | 'schema';
  path: string;
  line?: number;
  column?: number;
  arabicTitle: string;
  arabicDetail: string;
  expected?: string;
  received?: string;
}

export type JsonDoctorStatus =
  | 'empty'
  | 'valid'
  | 'fixable'
  | 'syntax_error'
  | 'schema_error';

export interface JsonDoctorReport {
  status: JsonDoctorStatus;
  data?: ResearchImport;
  candidateJson: string;
  fixedJson?: string;
  autoFixesApplied: string[];
  autoFixesAvailable: string[];
  diagnostics: JsonDoctorDiagnostic[];
  snippetLines: JsonSnippetLine[];
  repairPrompt: string;
}

function getLineColFromOffset(
  text: string,
  offset: number
): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(text.length, offset));
  const prefix = text.slice(0, safeOffset);
  const lines = prefix.split(/\r?\n/);
  return {
    line: lines.length,
    column: (lines[lines.length - 1]?.length ?? 0) + 1,
  };
}

function extractSnippetLines(
  text: string,
  targetLine: number
): JsonSnippetLine[] {
  const lines = text.split(/\r?\n/);
  const clampedLine = Math.max(1, Math.min(lines.length, targetLine));
  const start = Math.max(1, clampedLine - 1);
  const end = Math.min(lines.length, clampedLine + 1);
  const result: JsonSnippetLine[] = [];

  for (let ln = start; ln <= end; ln += 1) {
    result.push({
      lineNumber: ln,
      text: lines[ln - 1] ?? '',
      isError: ln === clampedLine,
    });
  }
  return result;
}

/**
 * Lightweight structural scanner used when JSON ends unexpectedly so we can pinpoint
 * the exact unclosed string, brace `{`, or bracket `[` line number cleanly.
 */
function findUnclosedSyntaxLocation(text: string): {
  line: number;
  column: number;
  hint: string;
} {
  const stack: Array<{ ch: '{' | '['; line: number; column: number }> = [];
  let inString = false;
  let stringStart = { line: 1, column: 1 };
  let escaped = false;
  let line = 1;
  let column = 1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      } else if (ch === '\n') {
        return {
          line: stringStart.line,
          column: stringStart.column,
          hint: `علامة تنصيص (") مفتوحة عند السطر ${stringStart.line} ومش مقفولة أو فيها سطر جديد غير مهروب.`,
        };
      }
    } else if (ch === '"') {
      inString = true;
      stringStart = { line, column };
    } else if (ch === '{' || ch === '[') {
      stack.push({ ch, line, column });
    } else if (ch === '}' || ch === ']') {
      const expectedOpen = ch === '}' ? '{' : '[';
      if (stack.length === 0 || stack[stack.length - 1].ch !== expectedOpen) {
        return {
          line,
          column,
          hint: `قوس إغلاق '${ch}' زيادة أو في غير مكانه عند السطر ${line} (عمود ${column}).`,
        };
      }
      stack.pop();
    }

    if (ch === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }

  if (inString) {
    return {
      line: stringStart.line,
      column: stringStart.column,
      hint: `علامة تنصيص مفتوحة ومش مقفولة بدأت عند السطر ${stringStart.line}.`,
    };
  }

  if (stack.length > 0) {
    const top = stack[stack.length - 1];
    const closer = top.ch === '{' ? '}' : ']';
    return {
      line: top.line,
      column: top.column,
      hint: `قوس '${top.ch}' المفتوح عند السطر ${top.line} ناقصه قوس إغلاق '${closer}'.`,
    };
  }

  const totalLines = text.split(/\r?\n/).length;
  return {
    line: totalLines,
    column: 1,
    hint: `نهاية غير متوقعة في الـ JSON عند السطر ${totalLines} (غالبًا رد الذكاء الاصطناعي اتقطع قبل ما يكمل).`,
  };
}

function diagnoseSyntaxError(
  candidate: string,
  parseError: unknown
): {
  diagnostic: JsonDoctorDiagnostic;
  snippetLines: JsonSnippetLine[];
} {
  const rawMsg =
    parseError instanceof Error ? parseError.message : 'JSON Syntax Error';

  let line = 1;
  let column = 1;

  const lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(rawMsg);
  const posMatch = /at position\s+(\d+)/i.exec(rawMsg);

  if (lineColMatch) {
    line = Number(lineColMatch[1]);
    column = Number(lineColMatch[2]);
  } else if (posMatch) {
    const loc = getLineColFromOffset(candidate, Number(posMatch[1]));
    line = loc.line;
    column = loc.column;
  } else if (/unexpected end of json/i.test(rawMsg)) {
    const unclosed = findUnclosedSyntaxLocation(candidate);
    return {
      diagnostic: {
        id: 'syntax-eof',
        kind: 'syntax',
        path: `سطر ${unclosed.line}، عمود ${unclosed.column}`,
        line: unclosed.line,
        column: unclosed.column,
        arabicTitle: `نهاية ناقصة أو قوس مش مقفول عند السطر ${unclosed.line}`,
        arabicDetail: unclosed.hint,
      },
      snippetLines: extractSnippetLines(candidate, unclosed.line),
    };
  }

  let arabicTitle = `خطأ في بناء الـ JSON عند السطر ${line} (عمود ${column})`;
  let arabicDetail = `تعذر تحليل الـ JSON بالقرب من السطر ${line}: ${rawMsg}`;

  if (/expected\s*['"]?,['"]?\s*or\s*['"]?[}\]]/i.test(rawMsg)) {
    arabicTitle = `فاصلة ناقصة (,) أو قوس غير مغلق عند السطر ${line}`;
    arabicDetail = `غالبًا نسيت تحط فاصلة (,) بين عنصرين أو قوس إغلاق عند السطر ${line} (عمود ${column}).`;
  } else if (/expected property name/i.test(rawMsg)) {
    arabicTitle = `اسم حقل ناقص أو فاصلة زائدة قبل القوس عند السطر ${line}`;
    arabicDetail = `لازم أسماء الحقول تكون بين علامات تنصيص مزدوجة "..." وبدون فاصلة زائدة قبل '}' عند السطر ${line}.`;
  } else if (/expected\s*['"]?:['"]?/i.test(rawMsg)) {
    arabicTitle = `علامة النقطتين (:) ناقصة بعد اسم الحقل عند السطر ${line}`;
    arabicDetail = `تأكد من وجود ':' بين اسم الحقل وقيمته عند السطر ${line} (عمود ${column}).`;
  } else if (/unterminated string/i.test(rawMsg)) {
    arabicTitle = `نص بدون علامة تنصيص ختامية (") عند السطر ${line}`;
    arabicDetail = `قوس أو علامة تنصيص مش مقفولة عند السطر ${line} (عمود ${column}).`;
  } else if (/unexpected token/i.test(rawMsg)) {
    arabicTitle = `رمز غير متوقع عند السطر ${line}`;
    arabicDetail = `تأكد إن الأقواس وعلامات التنصيص والفواصل مضبوطة عند السطر ${line} (عمود ${column}).`;
  }

  return {
    diagnostic: {
      id: 'syntax-parse',
      kind: 'syntax',
      path: `سطر ${line}، عمود ${column}`,
      line,
      column,
      arabicTitle,
      arabicDetail,
    },
    snippetLines: extractSnippetLines(candidate, line),
  };
}

/**
 * Attempts non-destructive structural repairs for trivial LLM slips (trailing commas,
 * curly smart quotes, case variations on enums, unknown block types that carry a `text` string,
 * or legacy `attachment.url` -> `externalUrl`).
 */
function tryCoerceFixableObject(parsed: unknown): {
  repairedObj: unknown;
  appliedNotes: string[];
} {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { repairedObj: parsed, appliedNotes: [] };
  }

  const appliedNotes: string[] = [];
  const root = { ...(parsed as Record<string, unknown>) };

  if (typeof root.status === 'string') {
    const lowerStatus = root.status.trim().toLowerCase();
    if (
      lowerStatus !== root.status &&
      ['new', 'studying', 'completed'].includes(lowerStatus)
    ) {
      root.status = lowerStatus;
      appliedNotes.push('توحيد حالة التقرير (status) لحروف صغيرة');
    }
  }

  if (Array.isArray(root.attachments)) {
    root.attachments = root.attachments.map((att, idx) => {
      if (!att || typeof att !== 'object') return att;
      const copy = { ...(att as Record<string, unknown>) };
      if (!copy.externalUrl && typeof copy.url === 'string') {
        copy.externalUrl = copy.url;
        delete copy.url;
        appliedNotes.push(
          `تحويل الحقل القديم url إلى externalUrl في المرفق رقم ${idx + 1}`
        );
      }
      return copy;
    });
  }

  if (Array.isArray(root.blocks)) {
    root.blocks = root.blocks.map((blk, idx) => {
      if (!blk || typeof blk !== 'object') return blk;
      const copy = { ...(blk as Record<string, unknown>) };
      const rawType = typeof copy.type === 'string' ? copy.type : '';
      const isSupported = (
        SUPPORTED_IMPORT_BLOCK_TYPES as readonly string[]
      ).includes(rawType);

      if (!isSupported && typeof copy.text === 'string' && copy.text.trim()) {
        appliedNotes.push(
          `تحويل البلوك غير المعروف "${rawType || 'بدون نوع'}" رقم ${idx + 1} إلى فقرة (paragraph)`
        );
        return {
          type: 'paragraph',
          text: copy.text,
          ...(typeof copy.highlight === 'string'
            ? { highlight: copy.highlight }
            : {}),
        };
      }

      if (rawType === 'table' && !Array.isArray(copy.rows)) {
        copy.rows = [];
        appliedNotes.push(
          `إضافة مصفوفة صفوف (rows) فارغة للجدول رقم ${idx + 1}`
        );
      }

      return copy;
    });
  }

  return { repairedObj: root, appliedNotes };
}

function approximateFieldLineNumber(
  candidate: string,
  path: PropertyKey[]
): number | undefined {
  const lines = candidate.split(/\r?\n/);
  if (path.length === 0) return 1;

  const firstKey = String(path[0]);
  const rootRegex = new RegExp(`"${firstKey}"\\s*:`);
  let startIdx = lines.findIndex((ln) => rootRegex.test(ln));
  if (startIdx === -1) return undefined;

  if (typeof path[1] === 'number' && path.length >= 2) {
    const targetItemIndex = path[1];
    const searchField = path[2] ? String(path[2]) : undefined;
    let braceMatches = -1;
    let depth = 0;

    for (let i = startIdx; i < lines.length; i += 1) {
      const ln = lines[i];
      for (const ch of ln) {
        if (ch === '{' || ch === '[') {
          if (depth === 1 && ch === '{') {
            braceMatches += 1;
          }
          depth += 1;
        } else if (ch === '}' || ch === ']') {
          depth -= 1;
          if (depth <= 0 && i > startIdx) break;
        }
      }

      if (braceMatches === targetItemIndex) {
        if (!searchField) return i + 1;
        for (let j = i; j < Math.min(lines.length, i + 15); j += 1) {
          if (lines[j].includes(`"${searchField}"`)) {
            return j + 1;
          }
        }
        return i + 1;
      }
    }
  }

  return startIdx + 1;
}

function getValueAtPath(root: unknown, path: PropertyKey[]): unknown {
  let curr: unknown = root;
  for (const seg of path) {
    if (curr === null || curr === undefined || typeof curr !== 'object') {
      return undefined;
    }
    curr = (curr as Record<PropertyKey, unknown>)[seg];
  }
  return curr;
}

function buildHumanZodDiagnostic(
  issue: ZodIssue,
  index: number,
  parsedJson: unknown,
  candidate: string
): JsonDoctorDiagnostic {
  const pathStr =
    issue.path.length > 0 ? issue.path.map(String).join('.') : 'root';
  const humanLoc = formatZodIssuePath(issue.path);
  const line = approximateFieldLineNumber(candidate, issue.path);
  const receivedVal = getValueAtPath(parsedJson, issue.path);
  const rootField = issue.path[0] ? String(issue.path[0]) : '';
  const itemIdx = typeof issue.path[1] === 'number' ? issue.path[1] : null;
  const subField = issue.path[2] ? String(issue.path[2]) : '';

  let arabicDetail = issue.message;

  if (rootField === 'blocks' && itemIdx !== null) {
    const blockNum = itemIdx + 1;
    const rawBlock = getValueAtPath(parsedJson, ['blocks', itemIdx]) as
      | Record<string, unknown>
      | undefined;
    const blockType =
      typeof rawBlock?.type === 'string' ? rawBlock.type : undefined;

    if (issue.code === 'invalid_union') {
      arabicDetail = blockType
        ? `البلوك رقم ${blockNum} نوعه "${blockType}" غير مدعوم أو تنسيقه غلط — الأنواع المسموحة: ${SUPPORTED_IMPORT_BLOCK_TYPES.join(', ')}`
        : `البلوك رقم ${blockNum} ناقصه حقل "type" أو بنيته غير صالحة.`;
    } else if (blockType === 'table' && subField === 'headers') {
      arabicDetail = `الجدول رقم ${blockNum} ناقصه مصفوفة الأعمدة (headers) أو مكتوبة غلط.`;
    } else if (blockType === 'table' && subField === 'rows') {
      arabicDetail = `صفوف الجدول رقم ${blockNum} (rows) لازم تكون مصفوفة من الصفوف (مثال: [["بيان", "قيمة"]]).`;
    } else {
      arabicDetail = `${humanLoc} — ${issue.message}`;
    }
  } else if (rootField === 'references' && itemIdx !== null) {
    const refNum = itemIdx + 1;
    if (subField === 'url') {
      arabicDetail = `references[${itemIdx}].url (المصدر رقم ${refNum}) — الرابط لازم يبدأ بـ http:// أو https://`;
    } else {
      arabicDetail = `المصدر رقم ${refNum}: ${issue.message}`;
    }
  } else if (rootField === 'attachments' && itemIdx !== null) {
    arabicDetail = `المرفق رقم ${itemIdx + 1} (${subField || 'البيانات'}): ${issue.message}`;
  } else if (rootField === 'title') {
    arabicDetail = 'عنوان التقرير الرئيسي (title) مطلوب ويجب أن يكون نصًا لا يقل عن حرفين.';
  } else if (rootField === 'blocks' && issue.path.length === 1) {
    arabicDetail =
      'مصفوفة blocks مطلوبة ويجب أن تحتوي على عنصر واحد على الأقل (مثل heading أو paragraph).';
  }

  return {
    id: `schema-${index}`,
    kind: 'schema',
    path: pathStr,
    line,
    arabicTitle: `${humanLoc}${line ? ` (حول سطر ${line})` : ''}`,
    arabicDetail,
    received:
      receivedVal === undefined ? 'غير موجود' : JSON.stringify(receivedVal),
  };
}

/**
 * Generates a ready-to-paste prompt telling Gemini/ChatGPT the exact broken lines
 * and schema fields to repair without losing any research content.
 */
export function buildJsonRepairPrompt(
  rawOrCandidateJson: string,
  diagnostics: JsonDoctorDiagnostic[]
): string {
  const errorsList = diagnostics
    .map((d, i) => {
      const lineHint = d.line ? ` (السطر ${d.line})` : '';
      return `${i + 1}. [${d.path}]${lineHint}: ${d.arabicDetail}`;
    })
    .join('\n');

  const trimmedCode = rawOrCandidateJson.trim();
  const safeSnippet =
    trimmedCode.length > 14000
      ? `${trimmedCode.slice(0, 14000)}\n... [باقي النص مقصوص للطول]`
      : trimmedCode;

  return `كان في أخطاء في كود الـ JSON اللي رجّعته، ودي قائمة الأخطاء المكتشفة بالظبط:

${errorsList}

صلّح الأخطاء المحددة دي فقط من غير ما تمسح أو تختصر محتوى التقرير، والتزم بمخطط الحقول المطلوب، ورجّعلي الـ JSON السليم بالكامل داخل \`\`\`json ... \`\`\` بدون أي كلام إضافي.

الكود اللي محتاج تصليح:
\`\`\`json
${safeSnippet}
\`\`\``;
}

/**
 * Runs Smart JSON Doctor over raw clipboard/pasted AI text:
 * - Extracts JSON cleanly from Markdown code fences
 * - Detects & offers safe one-click quick fixes for trailing commas / smart quotes / unknown block fallbacks
 * - Translates syntax errors with exact line, column & 3-line code snippet
 * - Maps all Zod schema errors into actionable numbered Arabic diagnostics + AI Repair Prompt
 */
export function diagnoseAndParseJson(rawInput: string): JsonDoctorReport {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      status: 'empty',
      candidateJson: '',
      autoFixesApplied: [],
      autoFixesAvailable: [],
      diagnostics: [],
      snippetLines: [],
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

  // Pass 1: Strict parse of the clean extracted JSON
  let strictParseErr: unknown = null;
  let parsedStrict: unknown = undefined;
  let strictParsedOk = false;

  try {
    parsedStrict = JSON.parse(candidate);
    strictParsedOk = true;
  } catch (err) {
    strictParseErr = err;
  }

  if (strictParsedOk) {
    const strictValidation = ResearchImportSchema.safeParse(parsedStrict);
    if (strictValidation.success) {
      return {
        status: 'valid',
        data: strictValidation.data,
        candidateJson: candidate,
        autoFixesApplied,
        autoFixesAvailable: [],
        diagnostics: [],
        snippetLines: [],
        repairPrompt: '',
      };
    }

    // Check if structural quick auto-fix resolves all Zod issues cleanly
    const coerced = tryCoerceFixableObject(parsedStrict);
    if (coerced.appliedNotes.length > 0) {
      const fixedCheck = ResearchImportSchema.safeParse(coerced.repairedObj);
      if (fixedCheck.success) {
        return {
          status: 'fixable',
          data: fixedCheck.data,
          candidateJson: candidate,
          fixedJson: JSON.stringify(coerced.repairedObj, null, 2),
          autoFixesApplied,
          autoFixesAvailable: coerced.appliedNotes,
          diagnostics: strictValidation.error.issues.map((issue, idx) =>
            buildHumanZodDiagnostic(issue, idx, parsedStrict, candidate)
          ),
          snippetLines: [],
          repairPrompt: '',
        };
      }
    }

    // Schema error that requires user or AI repair
    const schemaDiagnostics = strictValidation.error.issues
      .slice(0, 15)
      .map((issue, idx) =>
        buildHumanZodDiagnostic(issue, idx, parsedStrict, candidate)
      );

    return {
      status: 'schema_error',
      candidateJson: candidate,
      autoFixesApplied,
      autoFixesAvailable: [],
      diagnostics: schemaDiagnostics,
      snippetLines: [],
      repairPrompt: buildJsonRepairPrompt(candidate, schemaDiagnostics),
    };
  }

  // Pass 2: Strict JSON.parse failed -> check if normalizing smart quotes & trailing commas fixes it cleanly!
  const normalizedText = normalizeSmartQuotesAndCommas(candidate);
  const syntaxNotes: string[] = [];
  if (/[\u201C\u201D\u201E\u201F\u2018\u2019]/.test(candidate)) {
    syntaxNotes.push('تحويل علامات التنصيص المائلة (“ ”) إلى علامات JSON قياسية (")');
  }
  if (/,\s*[}\]]/.test(candidate)) {
    syntaxNotes.push('إزالة الفواصل الزائدة (Trailing Commas) قبل أقواس الإغلاق');
  }

  if (syntaxNotes.length > 0 && normalizedText !== candidate) {
    try {
      const parsedAfterSyntaxFix = JSON.parse(normalizedText);
      const coerced = tryCoerceFixableObject(parsedAfterSyntaxFix);
      const validationAfterFix = ResearchImportSchema.safeParse(
        coerced.repairedObj
      );

      if (validationAfterFix.success) {
        return {
          status: 'fixable',
          data: validationAfterFix.data,
          candidateJson: candidate,
          fixedJson: JSON.stringify(coerced.repairedObj, null, 2),
          autoFixesApplied,
          autoFixesAvailable: [...syntaxNotes, ...coerced.appliedNotes],
          diagnostics: [diagnoseSyntaxError(candidate, strictParseErr).diagnostic],
          snippetLines: diagnoseSyntaxError(candidate, strictParseErr).snippetLines,
          repairPrompt: '',
        };
      }

      // Syntax became valid after quote/comma cleanup, but schema STILL has issues!
      const schemaDiagnostics = validationAfterFix.error.issues
        .slice(0, 15)
        .map((issue, idx) =>
          buildHumanZodDiagnostic(
            issue,
            idx,
            parsedAfterSyntaxFix,
            normalizedText
          )
        );
      return {
        status: 'schema_error',
        candidateJson: normalizedText,
        autoFixesApplied: [...autoFixesApplied, ...syntaxNotes],
        autoFixesAvailable: [],
        diagnostics: schemaDiagnostics,
        snippetLines: [],
        repairPrompt: buildJsonRepairPrompt(normalizedText, schemaDiagnostics),
      };
    } catch {
      // Still broken syntax even after normalization -> fall through to exact syntax diagnostic
    }
  }

  // Pass 3: Unfixable Syntax Error -> exact Arabic diagnostic + snippet + Repair Prompt
  const { diagnostic, snippetLines } = diagnoseSyntaxError(
    candidate,
    strictParseErr
  );
  const diagnostics = [diagnostic];
  return {
    status: 'syntax_error',
    candidateJson: candidate,
    autoFixesApplied,
    autoFixesAvailable: [],
    diagnostics,
    snippetLines,
    repairPrompt: buildJsonRepairPrompt(candidate, diagnostics),
  };
}
