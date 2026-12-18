import type { ZodIssue } from 'zod';
import {
  cleanRawAiText,
  normalizeSmartQuotesAndCommas,
} from '@/lib/import-schema';
import type { JsonDoctorDiagnostic, JsonSnippetLine } from '@/lib/json-doctor';
import { detectAccountingWarnings } from '@/lib/courses/course-converter';
import {
  type CourseBlueprintImport,
  CourseBlueprintImportSchema,
  type SingleLessonImport,
  SingleLessonImportSchema,
  SUPPORTED_LESSON_BLOCK_TYPES,
  type UnitWithLessonsImport,
  UnitWithLessonsImportSchema,
} from '@/lib/courses/course-import-schema';

export type CourseAiImportMode =
  | 'course_blueprint'
  | 'unit_with_lessons'
  | 'single_lesson';

export type CourseParsedPayload =
  | { mode: 'course_blueprint'; data: CourseBlueprintImport }
  | { mode: 'unit_with_lessons'; data: UnitWithLessonsImport }
  | { mode: 'single_lesson'; data: SingleLessonImport };

export type CourseJsonDoctorStatus =
  | 'empty'
  | 'valid'
  | 'fixable'
  | 'syntax_error'
  | 'schema_error';

export interface CourseJsonDoctorReport {
  status: CourseJsonDoctorStatus;
  mode: CourseAiImportMode;
  parsed?: CourseParsedPayload;
  candidateJson: string;
  fixedJson?: string;
  autoFixesApplied: string[];
  autoFixesAvailable: string[];
  accountingWarnings: string[];
  diagnostics: JsonDoctorDiagnostic[];
  snippetLines: JsonSnippetLine[];
  repairPrompt: string;
  balanceRepairPrompt: string;
}

const VALID_SIMPLE_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't']);

// LaTeX macros starting with JSON escape letters (f/t/b/r/n) where a single backslash corrupts math silently
const AMBIGUOUS_LATEX_COMMAND_REGEX =
  /^(?:frac|dfrac|tfrac|cfrac|forall|flat|text|textbf|textit|textrm|textbf|times|theta|Theta|tau|to|top|triangle|tiny|tilde|begin|beta|bar|big|Big|bigg|binom|boxed|bottom|bullet|right|rightarrow|Rightarrow|rho|rangle|rceil|rfloor|neq|ne|not|nu|nabla|nless|ngtr|natural)(?![a-zA-Z])/;

/**
 * Safely repairs single-backslash LaTeX commands inside JSON string literals
 * (both invalid JSON escapes like `\sqrt`, `\sum`, `\{` AND silent formfeed/tab corruptions like `\frac`, `\text`, `\times`)
 * without ever modifying valid `\\`, `\"`, `\n`, `\uXXXX`, etc.
 */
export function repairLatexBackslashesInJson(rawJson: string): {
  text: string;
  fixedCount: number;
} {
  let out = '';
  let inString = false;
  let fixedCount = 0;

  for (let i = 0; i < rawJson.length; i += 1) {
    const ch = rawJson[i];

    if (!inString) {
      if (ch === '"') {
        inString = true;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }

    if (ch !== '\\') {
      out += ch;
      continue;
    }

    const next = rawJson[i + 1];
    if (next === undefined) {
      out += '\\\\';
      fixedCount += 1;
      continue;
    }

    // Valid Unicode escape \uXXXX -> preserve intact
    if (next === 'u') {
      const hex = rawJson.slice(i + 2, i + 6);
      if (/^[0-9a-fA-F]{4}$/.test(hex)) {
        out += rawJson.slice(i, i + 6);
        i += 5;
        continue;
      }
      out += '\\\\u';
      fixedCount += 1;
      i += 1;
      continue;
    }

    // Valid simple escapes (", \, /, b, f, n, r, t)
    if (VALID_SIMPLE_ESCAPES.has(next)) {
      if (next === '\\') {
        // Already escaped pair `\\` -> keep exact 2 chars
        out += '\\\\';
        i += 1;
        continue;
      }

      if (next === 'f' || next === 't' || next === 'b' || next === 'r' || next === 'n') {
        const tailSlice = rawJson.slice(i + 1, i + 20);
        if (AMBIGUOUS_LATEX_COMMAND_REGEX.test(tailSlice)) {
          out += '\\\\' + next;
          fixedCount += 1;
          i += 1;
          continue;
        }
      }

      out += '\\' + next;
      i += 1;
      continue;
    }

    // Invalid JSON escape sequence inside string (e.g., \s, \p, \d, \c, \{, \}, \%, \a) -> escape the backslash!
    out += '\\\\' + next;
    fixedCount += 1;
    i += 1;
  }

  return { text: out, fixedCount };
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
  const clamped = Math.max(1, Math.min(lines.length, targetLine));
  const start = Math.max(1, clamped - 1);
  const end = Math.min(lines.length, clamped + 1);
  const result: JsonSnippetLine[] = [];
  for (let ln = start; ln <= end; ln += 1) {
    result.push({
      lineNumber: ln,
      text: lines[ln - 1] ?? '',
      isError: ln === clamped,
    });
  }
  return result;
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
    line = candidate.split(/\r?\n/).length;
  }

  let arabicTitle = `خطأ صياغي في كود الـ JSON عند السطر ${line} (عمود ${column})`;
  let arabicDetail = `تعذر تحليل الـ JSON عند السطر ${line}: ${rawMsg}`;

  if (/bad escaped character|invalid escape/i.test(rawMsg)) {
    arabicTitle = `علامة backslash (\\) غير مهروبة داخل نص عند السطر ${line}`;
    arabicDetail = `في كود المعادلات (LaTeX) داخل JSON لازم نكتب \\\\ مرتين (مثل \\\\frac أو \\\\sqrt) عند السطر ${line}.`;
  } else if (/unexpected end of json/i.test(rawMsg)) {
    arabicTitle = `الرد مقطوع أو ناقصه قوس إغلاق عند السطر ${line}`;
    arabicDetail = `تأكد إن كل الأقواس { } و [ ] مقفولة في نهاية الرد عند السطر ${line}.`;
  } else if (/expected\s*['"]?,['"]?/i.test(rawMsg)) {
    arabicTitle = `فاصلة (,) ناقصة أو قوس غير مغلق عند السطر ${line}`;
    arabicDetail = `تأكد من وضع فاصلة بين العناصر عند السطر ${line} (عمود ${column}).`;
  }

  return {
    diagnostic: {
      id: 'course-syntax-err',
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

function formatCourseIssueLocation(path: PropertyKey[]): string {
  if (path.length === 0) return 'جذر البيانات';
  return path
    .map((segment) => {
      if (typeof segment === 'number') return `#${segment + 1}`;
      switch (String(segment)) {
        case 'units':
          return 'الوحدات';
        case 'lessons':
          return 'الدروس';
        case 'blocks':
          return 'عناصر الدرس';
        case 'quiz':
          return 'أسئلة الاختبار';
        case 'teachingPrep':
          return 'تجهيز اليوتيوب';
        case 'lines':
          return 'سطور القيد';
        case 'steps':
          return 'خطوات الحل';
        case 'variables':
          return 'متغيرات المعادلة';
        default:
          return String(segment);
      }
    })
    .join(' ← ');
}

function buildZodDiagnostic(issue: ZodIssue, idx: number): JsonDoctorDiagnostic {
  const pathStr = issue.path.map(String).join('.') || 'root';
  const locAr = formatCourseIssueLocation(issue.path);
  let detail = issue.message;

  if (issue.code === 'invalid_union') {
    detail = `نوع البلوك غير صالح أو ناقصه حقول مطلوبة — الأنواع المسموحة: ${SUPPORTED_LESSON_BLOCK_TYPES.join(', ')}`;
  }

  return {
    id: `course-zod-${idx}`,
    kind: 'schema',
    path: pathStr,
    arabicTitle: locAr,
    arabicDetail: detail,
  };
}

function validateByMode(
  parsedObj: unknown,
  mode: CourseAiImportMode
):
  | { ok: true; payload: CourseParsedPayload }
  | { ok: false; issues: ZodIssue[] } {
  if (mode === 'single_lesson') {
    const res = SingleLessonImportSchema.safeParse(parsedObj);
    if (res.success) {
      return { ok: true, payload: { mode: 'single_lesson', data: res.data } };
    }
    return { ok: false, issues: res.error.issues };
  }

  if (mode === 'unit_with_lessons') {
    const res = UnitWithLessonsImportSchema.safeParse(parsedObj);
    if (res.success) {
      return {
        ok: true,
        payload: { mode: 'unit_with_lessons', data: res.data },
      };
    }
    return { ok: false, issues: res.error.issues };
  }

  const res = CourseBlueprintImportSchema.safeParse(parsedObj);
  if (res.success) {
    return {
      ok: true,
      payload: { mode: 'course_blueprint', data: res.data },
    };
  }
  return { ok: false, issues: res.error.issues };
}

export function buildCourseJsonRepairPrompt(
  rawOrCandidateJson: string,
  diagnostics: JsonDoctorDiagnostic[],
  accountingWarnings: string[] = []
): string {
  const errorLines = diagnostics.map(
    (d, i) => `${i + 1}. [${d.arabicTitle}]: ${d.arabicDetail}`
  );
  const warningLines = accountingWarnings.map(
    (w, i) => `${diagnostics.length + i + 1}. ${w}`
  );

  const combined = [...errorLines, ...warningLines].join('\n');
  const trimmed = rawOrCandidateJson.trim();
  const safeSnippet =
    trimmed.length > 14000
      ? `${trimmed.slice(0, 14000)}\n... [باقي النص مقصوص للطول]`
      : trimmed;

  return `كان في أخطاء في كود الـ JSON الخاص بالكورس/الدرس أو اتزان القيود، ودي القائمة بالظبط:

${combined}

ملاحظات التصليح المطلوبة:
1. صلّح الأخطاء المذكورة فقط من غير ما تحذف أو تختصر الشرح أو المعادلات.
2. في معادلات LaTeX داخل الـ JSON اكتب double backslash دايماً زي \`\\\\frac{A}{B}\` و \`\\\\text{...}\`.
3. تأكد إن أي قيد يومية (\`journalEntry\`) متزن 100% (مجموع \`debit\` يساوي مجموع \`credit\`).
4. رجّعلي الـ JSON السليم بالكامل داخل \`\`\`json ... \`\`\` فقط بدون أي كلام إضافي.

الكود المحتاج تصليح:
\`\`\`json
${safeSnippet}
\`\`\``;
}

/**
 * Mode-aware Smart JSON Doctor for Course Blueprints, Units+Lessons, and Single Lessons.
 * Handles markdown fences, smart quotes, trailing commas, unescaped LaTeX backslashes,
 * schema diagnostics, and accounting journal-entry balance verification.
 */
export function diagnoseAndParseCourseJson(
  rawInput: string,
  mode: CourseAiImportMode
): CourseJsonDoctorReport {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      status: 'empty',
      mode,
      candidateJson: '',
      autoFixesApplied: [],
      autoFixesAvailable: [],
      accountingWarnings: [],
      diagnostics: [],
      snippetLines: [],
      repairPrompt: '',
      balanceRepairPrompt: '',
    };
  }

  const { candidate, hadMarkdownFence, hadConversationalWrapper } =
    cleanRawAiText(trimmed);
  const autoFixesApplied: string[] = [];
  if (hadMarkdownFence) {
    autoFixesApplied.push('تمت إزالة علامات الكود (```json) تلقائيًا');
  }
  if (hadConversationalWrapper) {
    autoFixesApplied.push('تم استخراج كود الـ JSON وتجاهل الكلام المحيط');
  }

  // Check pre-parse LaTeX escapes + quotes + trailing commas
  const latexRepaired = repairLatexBackslashesInJson(candidate);
  const normalizedQuotes = normalizeSmartQuotesAndCommas(latexRepaired.text);

  const availableFixes: string[] = [];
  if (latexRepaired.fixedCount > 0) {
    availableFixes.push(
      `إصلاح علامات LaTeX داخل المعادلات (${latexRepaired.fixedCount} علامة \\ إلى \\\\)`
    );
  }
  if (/[\u201C\u201D\u201E\u201F\u2018\u2019]/.test(candidate)) {
    availableFixes.push('تحويل علامات التنصيص المائلة إلى علامات JSON قياسية');
  }
  if (/,\s*[}\]]/.test(candidate)) {
    availableFixes.push('إزالة الفواصل الزائدة (Trailing Commas)');
  }

  // Pass 1: Strict parse & validation with zero structural modifications (only if no silent LaTeX corruption exists)
  let strictErr: unknown = null;
  if (availableFixes.length === 0) {
    try {
      const parsedStrict = JSON.parse(candidate);
      const schemaRes = validateByMode(parsedStrict, mode);
      if (schemaRes.ok) {
        const accountingWarnings = detectAccountingWarnings(schemaRes.payload);
        return {
          status: 'valid',
          mode,
          parsed: schemaRes.payload,
          candidateJson: candidate,
          autoFixesApplied,
          autoFixesAvailable: [],
          accountingWarnings,
          diagnostics: [],
          snippetLines: [],
          repairPrompt: '',
          balanceRepairPrompt:
            accountingWarnings.length > 0
              ? buildCourseJsonRepairPrompt(candidate, [], accountingWarnings)
              : '',
        };
      }

      const diagnostics = schemaRes.issues.slice(0, 15).map(buildZodDiagnostic);
      return {
        status: 'schema_error',
        mode,
        candidateJson: candidate,
        autoFixesApplied,
        autoFixesAvailable: [],
        accountingWarnings: [],
        diagnostics,
        snippetLines: [],
        repairPrompt: buildCourseJsonRepairPrompt(candidate, diagnostics),
        balanceRepairPrompt: '',
      };
    } catch (err) {
      strictErr = err;
    }
  }

  // Pass 2: Try repaired LaTeX backslashes + smart quotes + trailing commas
  try {
    const parsedFixed = JSON.parse(normalizedQuotes);
    const schemaFixed = validateByMode(parsedFixed, mode);

    if (schemaFixed.ok) {
      const accountingWarnings = detectAccountingWarnings(schemaFixed.payload);
      return {
        status: 'fixable',
        mode,
        parsed: schemaFixed.payload,
        candidateJson: candidate,
        fixedJson: JSON.stringify(parsedFixed, null, 2),
        autoFixesApplied,
        autoFixesAvailable: availableFixes,
        accountingWarnings,
        diagnostics: [],
        snippetLines: [],
        repairPrompt: '',
        balanceRepairPrompt:
          accountingWarnings.length > 0
            ? buildCourseJsonRepairPrompt(
                JSON.stringify(parsedFixed, null, 2),
                [],
                accountingWarnings
              )
            : '',
      };
    }

    const diagnostics = schemaFixed.issues.slice(0, 15).map(buildZodDiagnostic);
    return {
      status: 'schema_error',
      mode,
      candidateJson: normalizedQuotes,
      autoFixesApplied: [...autoFixesApplied, ...availableFixes],
      autoFixesAvailable: [],
      accountingWarnings: [],
      diagnostics,
      snippetLines: [],
      repairPrompt: buildCourseJsonRepairPrompt(normalizedQuotes, diagnostics),
      balanceRepairPrompt: '',
    };
  } catch (err) {
    strictErr = strictErr ?? err;
  }

  // Pass 3: Unfixable Syntax Error -> Line/Col diagnostic + snippet + Repair Prompt
  const { diagnostic, snippetLines } = diagnoseSyntaxError(candidate, strictErr);
  const diagnostics = [diagnostic];
  return {
    status: 'syntax_error',
    mode,
    candidateJson: candidate,
    autoFixesApplied,
    autoFixesAvailable: [],
    accountingWarnings: [],
    diagnostics,
    snippetLines,
    repairPrompt: buildCourseJsonRepairPrompt(candidate, diagnostics),
    balanceRepairPrompt: '',
  };
}
