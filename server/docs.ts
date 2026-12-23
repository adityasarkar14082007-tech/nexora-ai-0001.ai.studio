import { z } from 'zod';
import { NOTEBOOK_FORMAT_RULES } from './modes.ts';
import type { GeminiSelection } from './providers/types.ts';

export const docPageSchema = z.object({
  pageNumber: z.number().int().positive().max(2000),
  text: z.string().max(40000),
});

export const docChatSchema = z.object({
  fileName: z.string().trim().min(1).max(240),
  fileType: z.enum(['pdf', 'txt', 'md', 'docx']),
  pageLabel: z.enum(['Page', 'Section']).default('Page'),
  totalPages: z.number().int().positive().max(2000),
  pages: z.array(docPageSchema).min(1).max(500),
  question: z.string().trim().min(1, 'Please type a question about your document.').max(4000),
  responseLanguage: z.string().max(40).optional().nullable(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(6000),
      }),
    )
    .max(8)
    .optional(),
});

export type DocChatInput = z.infer<typeof docChatSchema>;
export type DocPage = z.infer<typeof docPageSchema>;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was',
  'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now',
  'old', 'see', 'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too',
  'use', 'this', 'that', 'with', 'from', 'what', 'when', 'where', 'which', 'while',
  'will', 'about', 'after', 'could', 'would', 'should', 'into', 'more', 'some',
  'such', 'than', 'them', 'then', 'there', 'these', 'they', 'been', 'have', 'here',
  'also', 'does', 'just', 'like', 'make', 'many', 'most', 'only', 'over', 'tell',
  'very', 'your', 'page', 'pages', 'document', 'file', 'pdf', 'chapter', 'section',
  'explain', 'summarize', 'summary', 'find', 'answer', 'list', 'give', 'please',
]);

export function parseReferencedPages(
  question: string,
  totalPages: number,
): number[] {
  const refs = new Set<number>();

  // Match ranges like "pages 3-5" or "page 3 to 5" or "pp. 2–4"
  const rangeRegex = /\b(?:pages?|sections?|pp\.?|p\.?)\s*(\d+)\s*(?:-|–|to)\s*(\d+)\b/gi;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRegex.exec(question)) !== null) {
    const start = Math.max(1, Number(rangeMatch[1]));
    const end = Math.min(totalPages, Number(rangeMatch[2]));
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    for (let p = lo; p <= hi && p - lo < 12; p += 1) {
      refs.add(p);
    }
  }

  // Match single references like "page 10", "section 2", "p. 4"
  const singleRegex = /\b(?:page|section|pg\.?|p\.?)\s*(\d+)\b/gi;
  let singleMatch: RegExpExecArray | null;
  while ((singleMatch = singleRegex.exec(question)) !== null) {
    const n = Number(singleMatch[1]);
    if (n >= 1 && n <= totalPages) refs.add(n);
  }

  return Array.from(refs).sort((a, b) => a - b);
}

function tokenizeQuery(question: string): string[] {
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return Array.from(new Set(tokens));
}

export function selectRelevantPages(
  pages: DocPage[],
  question: string,
  pageLabel: 'Page' | 'Section' = 'Page',
  maxChars = 28000,
): {
  contextText: string;
  selectedPageNumbers: number[];
  truncated: boolean;
} {
  const nonEmpty = pages.filter((p) => p.text.trim().length > 0);
  if (nonEmpty.length === 0) {
    return { contextText: '', selectedPageNumbers: [], truncated: false };
  }

  const totalPages = nonEmpty.reduce((max, p) => Math.max(max, p.pageNumber), 1);
  const totalLen = nonEmpty.reduce((sum, p) => sum + p.text.length + 24, 0);
  const explicitPages = parseReferencedPages(question, totalPages);
  const explicitSet = new Set(explicitPages);

  // If user asks specifically about a few pages ("explain page 10"), prioritize those cleanly
  const isSpecificPageAsk =
    explicitPages.length > 0 &&
    explicitPages.length <= 6 &&
    /\b(explain|summarize|summary|what does|what is on|read|translate|define|questions from)\b/i.test(
      question,
    );

  if (isSpecificPageAsk) {
    const chosen = nonEmpty.filter((p) => explicitSet.has(p.pageNumber));
    if (chosen.length > 0) {
      const contextText = chosen
        .map((p) => `=== ${pageLabel} ${p.pageNumber} ===\n${p.text.trim()}`)
        .join('\n\n')
        .slice(0, maxChars);
      return {
        contextText,
        selectedPageNumbers: chosen.map((p) => p.pageNumber),
        truncated: false,
      };
    }
  }

  // Whole document fits easily inside context budget
  if (totalLen <= maxChars) {
    return {
      contextText: nonEmpty
        .map((p) => `=== ${pageLabel} ${p.pageNumber} ===\n${p.text.trim()}`)
        .join('\n\n'),
      selectedPageNumbers: nonEmpty.map((p) => p.pageNumber),
      truncated: false,
    };
  }

  // Large document: score every page locally by keyword overlap + explicit references
  const keywords = tokenizeQuery(question);
  const isSummaryAsk = /\b(summarize|summary|overview|main points|takeaways|key ideas|outline|definitions)\b/i.test(
    question,
  );

  const scored = nonEmpty.map((p) => {
    const lower = p.text.toLowerCase();
    let score = 0;
    if (explicitSet.has(p.pageNumber)) score += 1000;
    if (p.pageNumber === 1) score += 20;
    for (const kw of keywords) {
      let idx = lower.indexOf(kw);
      let hits = 0;
      while (idx !== -1 && hits < 8) {
        hits += 1;
        idx = lower.indexOf(kw, idx + kw.length);
      }
      score += hits * 5;
    }
    return { page: p, score };
  });

  // For summary requests without strong keyword hits, spread evenly across the document
  let picked: DocPage[] = [];
  let usedChars = 0;

  if (isSummaryAsk && keywords.length <= 1 && explicitPages.length === 0) {
    const step = Math.max(1, Math.floor(nonEmpty.length / 10));
    for (let i = 0; i < nonEmpty.length && usedChars < maxChars; i += step) {
      const p = nonEmpty[i]!;
      const chunk = p.text.trim().slice(0, 3200);
      if (usedChars + chunk.length + 32 > maxChars) break;
      picked.push({ pageNumber: p.pageNumber, text: chunk });
      usedChars += chunk.length + 32;
    }
  } else {
    scored.sort((a, b) => b.score - a.score || a.page.pageNumber - b.page.pageNumber);
    for (const entry of scored) {
      const raw = entry.page.text.trim();
      const budgetLeft = maxChars - usedChars;
      if (budgetLeft < 350) break;
      const chunk = raw.slice(0, Math.min(raw.length, budgetLeft - 32, 4800));
      picked.push({ pageNumber: entry.page.pageNumber, text: chunk });
      usedChars += chunk.length + 32;
    }
  }

  picked.sort((a, b) => a.pageNumber - b.pageNumber);
  return {
    contextText: picked
      .map((p) => `=== ${pageLabel} ${p.pageNumber} ===\n${p.text}`)
      .join('\n\n'),
    selectedPageNumbers: picked.map((p) => p.pageNumber),
    truncated: picked.length < nonEmpty.length,
  };
}

export function extractCitedPages(
  answerText: string,
  totalPages: number,
  pageLabel: 'Page' | 'Section' = 'Page',
): number[] {
  const found = new Set<number>();
  const labelAlt = pageLabel === 'Section' ? 'sections?|pages?|p\\.?' : 'pages?|sections?|p\\.?';

  // Match ranges like [Page 3-5] or Page 3–5
  const rangeRe = new RegExp(`\\b(?:${labelAlt})\\s*(\\d+)\\s*(?:-|–|to)\\s*(\\d+)\\b`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = rangeRe.exec(answerText)) !== null) {
    const start = Math.max(1, Number(m[1]));
    const end = Math.min(totalPages, Number(m[2]));
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    for (let p = lo; p <= hi && p - lo < 10; p += 1) {
      found.add(p);
    }
  }

  // Match single citations like [Page 4], (Page 4), Page 4, [p. 4]
  const singleRe = new RegExp(`\\b(?:${labelAlt})\\s*(\\d+)\\b`, 'gi');
  while ((m = singleRe.exec(answerText)) !== null) {
    const num = Number(m[1]);
    if (num >= 1 && num <= totalPages) found.add(num);
  }

  return Array.from(found).sort((a, b) => a - b);
}

export function buildDocChatPrompt(input: DocChatInput): {
  prompt: string;
  systemInstruction: string;
  preferredModel: GeminiSelection;
  selectedPageNumbers: number[];
  truncated: boolean;
} {
  const { contextText, selectedPageNumbers, truncated } = selectRelevantPages(
    input.pages,
    input.question,
    input.pageLabel,
  );

  const label = input.pageLabel;
  const noteTruncated = truncated
    ? `\nNote: This document has ${input.totalPages} ${label.toLowerCase()}s. Showing the most relevant ${selectedPageNumbers.length} ${label.toLowerCase()}s (${selectedPageNumbers.join(', ')}). If the answer might appear in another ${label.toLowerCase()}, politely ask the user to mention the ${label.toLowerCase()} number or keywords.`
    : '';

  const systemInstruction = `You are a careful document research assistant answering questions strictly from the user's uploaded file "${input.fileName}" (${input.fileType.toUpperCase()}, ${input.totalPages} ${label.toLowerCase()}s).

Source Citation Rules (CRITICAL):
- Base every claim strictly on the text provided under "=== ${label} N ===" markers.
- Whenever you state a fact, definition, summary point, or answer from the document, cite the exact source inline as [${label} N] (for example, [${label} 1] or [${label} 10]).
- For multi-page summaries or question lists, put the source [${label} N] beside each key point or question.
- Never invent facts that are not in the document. If something is missing from the provided text, say clearly: "I could not find this in the provided ${label.toLowerCase()}s of the document."${NOTEBOOK_FORMAT_RULES}`;

  const prompt = `Uploaded Document: ${input.fileName}${noteTruncated}

${contextText}

---
User Question: ${input.question}`;

  const preferredModel: GeminiSelection =
    input.question.length < 110 &&
    contextText.length < 6000 &&
    !/\b(summarize|questions|quiz|all definitions|compare|chapter)\b/i.test(input.question)
      ? 'gemini-3.5-flash-lite'
      : 'gemini-helium';

  return {
    prompt,
    systemInstruction,
    preferredModel,
    selectedPageNumbers,
    truncated,
  };
}
