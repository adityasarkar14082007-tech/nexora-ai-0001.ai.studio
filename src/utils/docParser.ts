import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type SupportedDocType = 'pdf' | 'txt' | 'md' | 'docx';

export interface ParsedDocPage {
  pageNumber: number;
  text: string;
  wordCount: number;
}

export interface ParsedDocument {
  fileName: string;
  fileType: SupportedDocType;
  fileSize: number;
  pageLabel: 'Page' | 'Section';
  totalPages: number;
  totalWords: number;
  pages: ParsedDocPage[];
}

export interface DocSearchHit {
  pageNumber: number;
  matchCount: number;
  snippet: string;
}

const MAX_DOC_BYTES = 25 * 1024 * 1024;
const SECTION_TARGET_WORDS = 420;

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function splitIntoSections(rawText: string): ParsedDocPage[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  // Respect explicit form feeds if present
  if (normalized.includes('\f')) {
    return normalized
      .split('\f')
      .map((chunk, idx) => {
        const text = chunk.trim();
        return { pageNumber: idx + 1, text, wordCount: countWords(text) };
      })
      .filter((p) => p.text.length > 0)
      .map((p, idx) => ({ ...p, pageNumber: idx + 1 }));
  }

  const paragraphs = normalized.split(/\n{2,}/);
  const sections: ParsedDocPage[] = [];
  let buffer: string[] = [];
  let bufferWords = 0;

  const flush = () => {
    const text = buffer.join('\n\n').trim();
    if (!text) return;
    sections.push({
      pageNumber: sections.length + 1,
      text,
      wordCount: countWords(text),
    });
    buffer = [];
    bufferWords = 0;
  };

  for (const para of paragraphs) {
    const cleaned = para.trim();
    if (!cleaned) continue;
    const words = countWords(cleaned);
    if (bufferWords > 0 && bufferWords + words > SECTION_TARGET_WORDS) {
      flush();
    }
    buffer.push(cleaned);
    bufferWords += words;
  }
  flush();

  return sections;
}

function detectDocType(file: File): SupportedDocType | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (
    name.endsWith('.docx') ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (name.endsWith('.md') || name.endsWith('.markdown') || file.type === 'text/markdown') {
    return 'md';
  }
  if (name.endsWith('.txt') || file.type === 'text/plain') return 'txt';
  return null;
}

function joinPdfTextItems(
  items: Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>,
): string {
  let out = '';
  let lastY: number | null = null;

  for (const item of items) {
    const str = item.str ?? '';
    if (!str && !item.hasEOL) continue;

    const currentY = Array.isArray(item.transform) ? item.transform[5] : null;
    if (lastY !== null && currentY !== null && Math.abs(currentY - lastY) > 6) {
      if (!out.endsWith('\n')) out += '\n';
    } else if (out && !out.endsWith('\n') && !out.endsWith(' ') && str && !str.startsWith(' ')) {
      out += ' ';
    }

    out += str;
    if (item.hasEOL && !out.endsWith('\n')) out += '\n';
    if (currentY !== null) lastY = currentY;
  }

  return out
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function parseDocumentFile(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_DOC_BYTES) {
    throw new Error('This file is larger than 25 MB. Please upload a smaller document.');
  }

  const fileType = detectDocType(file);
  if (!fileType) {
    throw new Error('Unsupported format. Upload a PDF, DOCX, TXT, or Markdown (.md) file.');
  }

  if (fileType === 'pdf') {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
    let pdf: Awaited<typeof loadingTask.promise> | null = null;
    try {
      pdf = await loadingTask.promise;

      const pages: ParsedDocPage[] = [];
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const pageText = joinPdfTextItems(
          content.items as Array<{ str?: string; hasEOL?: boolean; transform?: number[] }>,
        );
        pages.push({
          pageNumber: pageNum,
          text: pageText,
          wordCount: countWords(pageText),
        });
      }

      const totalWords = pages.reduce((sum, p) => sum + p.wordCount, 0);
      if (totalWords === 0) {
        throw new Error(
          'No readable text was found in this PDF. It may be scanned as images—try attaching it in regular chat for image reading.',
        );
      }

      return {
        fileName: file.name,
        fileType: 'pdf',
        fileSize: file.size,
        pageLabel: 'Page',
        totalPages: pdf.numPages,
        totalWords,
        pages,
      };
    } catch (err) {
      const name = (err as { name?: string })?.name ?? '';
      if (name === 'PasswordException') {
        throw new Error('This PDF is password-protected. Please unlock it first and try again.');
      }
      if (name === 'InvalidPDFException' || name === 'FormatError') {
        throw new Error('This PDF file appears corrupted or unreadable.');
      }
      throw err;
    } finally {
      await loadingTask.destroy().catch(() => {
        // Ignore cleanup errors
      });
    }
  }

  if (fileType === 'docx') {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    const pages = splitIntoSections(result.value ?? '');
    if (pages.length === 0) {
      throw new Error('No readable text was found inside this DOCX file.');
    }
    return {
      fileName: file.name,
      fileType: 'docx',
      fileSize: file.size,
      pageLabel: 'Section',
      totalPages: pages.length,
      totalWords: pages.reduce((sum, p) => sum + p.wordCount, 0),
      pages,
    };
  }

  const rawText = await file.text();
  const pages = splitIntoSections(rawText);
  if (pages.length === 0) {
    throw new Error('This file appears to be empty.');
  }

  return {
    fileName: file.name,
    fileType,
    fileSize: file.size,
    pageLabel: 'Section',
    totalPages: pages.length,
    totalWords: pages.reduce((sum, p) => sum + p.wordCount, 0),
    pages,
  };
}

export function searchDocumentLocally(
  doc: ParsedDocument,
  rawQuery: string,
): DocSearchHit[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length < 2) return [];

  const terms = Array.from(
    new Set(
      query
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  );
  if (terms.length === 0) return [];

  const hits: DocSearchHit[] = [];

  for (const page of doc.pages) {
    const lower = page.text.toLowerCase();
    if (!lower) continue;

    // Exact phrase first; fallback to any matching term
    let firstIdx = lower.indexOf(query);
    let matchCount = 0;

    if (firstIdx !== -1) {
      let pos = firstIdx;
      while (pos !== -1) {
        matchCount += 1;
        pos = lower.indexOf(query, pos + query.length);
      }
    } else {
      for (const term of terms) {
        let pos = lower.indexOf(term);
        while (pos !== -1) {
          if (firstIdx === -1 || pos < firstIdx) firstIdx = pos;
          matchCount += 1;
          pos = lower.indexOf(term, pos + term.length);
        }
      }
    }

    if (matchCount === 0 || firstIdx === -1) continue;

    const start = Math.max(0, firstIdx - 70);
    const end = Math.min(page.text.length, firstIdx + 120);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < page.text.length ? '…' : '';
    const snippet = `${prefix}${page.text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;

    hits.push({
      pageNumber: page.pageNumber,
      matchCount,
      snippet,
    });
  }

  return hits.sort((a, b) => b.matchCount - a.matchCount || a.pageNumber - b.pageNumber);
}
