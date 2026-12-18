import type { TipTapNode } from '@/lib/tiptap-utils';
import type {
  ExtractedFormulaItem,
  FinancialTableRow,
  FormulaVariableItem,
  JournalEntryLine,
  WorkedExampleStep,
} from '@/types';

/**
 * Walks any TipTap document JSON cleanly and extracts all `formulaBlock` nodes
 * so the Course Formula Sheet loads in 0ms without re-parsing rich prose.
 */
export function extractFormulasFromTipTapDoc(
  doc: unknown
): ExtractedFormulaItem[] {
  const results: ExtractedFormulaItem[] = [];

  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return;
    const n = node as TipTapNode;

    if (n.type === 'formulaBlock') {
      const attrs = (n.attrs ?? {}) as Record<string, unknown>;
      const rawVars = Array.isArray(attrs.variables) ? attrs.variables : [];
      const variables: FormulaVariableItem[] = rawVars
        .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
        .map((v) => ({
          symbol: String(v.symbol ?? '').trim(),
          meaning: String(v.meaning ?? '').trim(),
        }))
        .filter((v) => v.symbol || v.meaning);

      const id =
        typeof attrs.id === 'string' && attrs.id.trim()
          ? attrs.id.trim()
          : `f-${results.length + 1}`;
      const nameAr = String(attrs.nameAr ?? '').trim() || 'معادلة محاسبية';
      const nameEn = String(attrs.nameEn ?? '').trim();
      const latex = String(attrs.latex ?? '').trim();
      const practicalMeaning = String(attrs.practicalMeaning ?? '').trim();

      if (nameAr || latex) {
        results.push({
          id,
          nameAr,
          nameEn,
          latex,
          variables,
          practicalMeaning,
        });
      }
      return;
    }

    if (Array.isArray(n.content)) {
      for (const child of n.content) {
        walk(child);
      }
    }
  }

  walk(doc);
  return results;
}

/**
 * Extracts searchable plain text from a Lesson TipTap JSON doc, including
 * Formulas, Journal Entry accounts/descriptions, Worked Examples, and Financial Tables.
 */
export function extractPlainTextFromLessonDoc(doc: unknown): string {
  const chunks: string[] = [];

  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return;
    const n = node as TipTapNode;

    if (typeof n.text === 'string' && n.text.trim()) {
      chunks.push(n.text);
      return;
    }

    const attrs = (n.attrs ?? {}) as Record<string, unknown>;

    if (n.type === 'formulaBlock') {
      const parts = [
        attrs.nameAr,
        attrs.nameEn,
        attrs.latex,
        attrs.practicalMeaning,
        ...(Array.isArray(attrs.variables)
          ? (attrs.variables as FormulaVariableItem[]).map(
              (v) => `${v.symbol} ${v.meaning}`
            )
          : []),
      ];
      chunks.push(parts.filter(Boolean).join(' '));
      return;
    }

    if (n.type === 'journalEntryBlock') {
      const lines = Array.isArray(attrs.lines)
        ? (attrs.lines as JournalEntryLine[]).map(
            (l) => `${l.account} ${l.note ?? ''} ${l.debit} ${l.credit}`
          )
        : [];
      chunks.push(
        [attrs.title, attrs.description, ...lines, attrs.explanation]
          .filter(Boolean)
          .join(' ')
      );
      return;
    }

    if (n.type === 'workedExampleBlock') {
      const given = Array.isArray(attrs.given) ? attrs.given : [];
      const steps = Array.isArray(attrs.steps)
        ? (attrs.steps as WorkedExampleStep[]).map(
            (s) => `${s.title} ${s.calculation ?? ''} ${s.explanation}`
          )
        : [];
      chunks.push(
        [
          attrs.title,
          ...given,
          attrs.required,
          ...steps,
          attrs.finalAnswer,
          attrs.accountingInsight,
        ]
          .filter(Boolean)
          .join(' ')
      );
      return;
    }

    if (n.type === 'financialTableBlock') {
      const headers = Array.isArray(attrs.headers) ? attrs.headers : [];
      const rows = Array.isArray(attrs.rows)
        ? (attrs.rows as FinancialTableRow[]).map((r) => r.cells.join(' '))
        : [];
      chunks.push(
        [attrs.title, ...headers, ...rows, attrs.footnote]
          .filter(Boolean)
          .join(' ')
      );
      return;
    }

    if (Array.isArray(n.content)) {
      for (const child of n.content) {
        walk(child);
      }
    }
  }

  walk(doc);
  return chunks.join('\n').trim();
}
