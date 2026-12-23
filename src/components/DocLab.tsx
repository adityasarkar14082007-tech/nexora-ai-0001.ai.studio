import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  FileUp,
  Search,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { MarkdownContent } from './MarkdownContent.tsx';
import {
  parseDocumentFile,
  searchDocumentLocally,
  type ParsedDocument,
} from '../utils/docParser.ts';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
} from '../utils/exportDocs.ts';

interface DocMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  sourcePages?: number[];
  citedExplicitly?: boolean;
  modelLabel?: string;
  error?: string;
}

interface DocLabProps {
  responseLanguage?: string;
  onQuotaUpdate?: (note: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (clean.length < 2) {
    return <span className="whitespace-pre-wrap break-words">{text}</span>;
  }

  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((part, idx) =>
        part.toLowerCase() === clean.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded-sm bg-accent px-0.5 text-accent-ink"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </span>
  );
}

export function DocLab({ responseLanguage, onQuotaUpdate }: DocLabProps) {
  const [doc, setDoc] = useState<ParsedDocument | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [mobilePane, setMobilePane] = useState<'chat' | 'reader'>('chat');
  const [currentPage, setCurrentPage] = useState(1);
  const [localQuery, setLocalQuery] = useState('');
  const [highlightedTerm, setHighlightedTerm] = useState('');

  const [messages, setMessages] = useState<DocMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [speakingId, setSpeakingId] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, asking]);

  const searchHits = useMemo(() => {
    if (!doc) return [];
    return searchDocumentLocally(doc, localQuery);
  }, [doc, localQuery]);

  const activePageData = useMemo(() => {
    if (!doc) return null;
    return doc.pages.find((p) => p.pageNumber === currentPage) ?? doc.pages[0] ?? null;
  }, [doc, currentPage]);

  const handleFile = async (file: File) => {
    abortRef.current?.abort();
    setParseError(null);
    setParsing(true);
    try {
      const parsed = await parseDocumentFile(file);
      setDoc(parsed);
      setCurrentPage(1);
      setLocalQuery('');
      setHighlightedTerm('');
      setMessages([]);
      setQuestion('');
      setMobilePane('chat');
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to read this document.',
      );
    } finally {
      setParsing(false);
    }
  };

  const handleResetDoc = () => {
    abortRef.current?.abort();
    if (speechSupported) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setDoc(null);
    setMessages([]);
    setQuestion('');
    setLocalQuery('');
    setHighlightedTerm('');
    setParseError(null);
  };

  const jumpToPage = (pageNum: number, term?: string) => {
    if (!doc) return;
    const clamped = Math.max(1, Math.min(doc.totalPages, pageNum));
    setCurrentPage(clamped);
    if (term !== undefined) setHighlightedTerm(term);
    setMobilePane('reader');
  };

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!doc || !trimmed || asking) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsgId = Date.now();
    const assistantMsgId = userMsgId + 1;

    const history = messages
      .filter((m) => !m.error && m.content.trim())
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: trimmed },
    ]);
    setQuestion('');
    setAsking(true);
    setStatusNote('Scanning document pages…');

    try {
      const res = await authFetch('/api/docs/ask', {
        method: 'POST',
        body: JSON.stringify({
          fileName: doc.fileName,
          fileType: doc.fileType,
          pageLabel: doc.pageLabel,
          totalPages: doc.totalPages,
          pages: doc.pages.map((p) => ({
            pageNumber: p.pageNumber,
            text: p.text,
          })),
          question: trimmed,
          responseLanguage,
          history,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setQuestion((curr) => (curr ? curr : trimmed));
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: '',
            error: err.error || 'Could not answer from this document.',
          },
        ]);
        return;
      }

      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let modelLabel = 'Gemini';
      let retrievedPages: number[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let eventName = 'message';
          let dataRaw = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'sources') {
            const pages = Array.isArray(payload['pages'])
              ? (payload['pages'] as number[])
              : [];
            retrievedPages = pages;
            if (pages.length > 0) {
              setStatusNote(
                `Reading ${doc.pageLabel.toLowerCase()}${pages.length > 1 ? 's' : ''} ${pages.slice(0, 6).join(', ')}…`,
              );
            }
          } else if (eventName === 'route') {
            modelLabel = String(payload['label'] ?? 'Gemini');
          } else if (eventName === 'delta') {
            const delta =
              typeof payload['text'] === 'string' ? payload['text'] : '';
            if (delta) {
              text += delta;
              const snap = text;
              setMessages((prev) => {
                const exists = prev.some((m) => m.id === assistantMsgId);
                if (!exists) {
                  return [
                    ...prev,
                    {
                      id: assistantMsgId,
                      role: 'assistant',
                      content: snap,
                      sourcePages: retrievedPages,
                      modelLabel,
                    },
                  ];
                }
                return prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: snap, modelLabel }
                    : m,
                );
              });
            }
          } else if (eventName === 'reset') {
            text = '';
            setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
          } else if (eventName === 'done') {
            const finalContent =
              typeof payload['content'] === 'string' ? payload['content'] : text;
            const sourcePages = Array.isArray(payload['sourcePages'])
              ? (payload['sourcePages'] as number[])
              : retrievedPages;
            const citedExplicitly = Boolean(payload['citedExplicitly']);
            const finalLabel =
              typeof payload['modelLabel'] === 'string'
                ? payload['modelLabel']
                : modelLabel;
            const quota = payload['quota'] as
              | { remainingHour: number; limitHour: number }
              | undefined;

            setMessages((prev) => {
              const exists = prev.some((m) => m.id === assistantMsgId);
              if (!exists) {
                return [
                  ...prev,
                  {
                    id: assistantMsgId,
                    role: 'assistant',
                    content: finalContent,
                    sourcePages,
                    citedExplicitly,
                    modelLabel: finalLabel,
                  },
                ];
              }
              return prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: finalContent,
                      sourcePages,
                      citedExplicitly,
                      modelLabel: finalLabel,
                    }
                  : m,
              );
            });
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(
                `${quota.remainingHour}/${quota.limitHour} hourly requests left`,
              );
            }
          } else if (eventName === 'error') {
            const errMsg = String(
              payload['error'] ?? 'Unable to answer from this document.',
            );
            setMessages((prev) => [
              ...prev.filter((m) => m.id !== assistantMsgId),
              { id: assistantMsgId, role: 'assistant', content: '', error: errMsg },
            ]);
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setQuestion((curr) => (curr ? curr : trimmed));
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== assistantMsgId),
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          error:
            err instanceof Error
              ? err.message
              : 'Network error while reading document.',
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        setAsking(false);
        setStatusNote(null);
      }
    }
  };

  const handleCopy = async (id: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (id: number, text: string) => {
    if (!speechSupported) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[#*_`>~]/g, '');
      const u = new SpeechSynthesisUtterance(plain);
      u.onend = () => setSpeakingId(null);
      u.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeakingId(null);
    }
  };

  // Upload empty state
  if (!doc) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8 border-b border-line pb-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
            Document Lab
          </p>
          <h1
            className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
            style={{ textWrap: 'balance' }}
          >
            Chat with PDF &amp; Documents
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-muted">
            Upload a PDF, DOCX, TXT, or Markdown file. Read it page by page, search
            instantly on your device, and ask questions with clickable source page
            references.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt,.md,.markdown"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFile(file);
          }}
          aria-label="Upload PDF, DOCX, TXT, or Markdown file"
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => !parsing && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              if (!parsing) fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file && !parsing) void handleFile(file);
          }}
          className={`flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
            dragActive
              ? 'border-ink bg-hover'
              : 'border-line-strong bg-elevated hover:border-ink hover:bg-subtle'
          }`}
        >
          <FileUp className="mb-4 h-7 w-7 text-ink-subtle" />
          <p className="text-base font-medium text-ink">
            {parsing
              ? 'Reading pages locally with PDF.js…'
              : 'Drop a document here, or tap to choose'}
          </p>
          <p className="mt-2 text-xs text-ink-subtle">
            PDF · DOCX · TXT · Markdown · Up to 25 MB · Extracted locally in your browser
          </p>
          {!parsing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-6 min-h-[44px] rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
            >
              Choose file
            </button>
          )}
        </div>

        {parseError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-line-strong bg-subtle px-4 py-3 text-sm text-ink"
          >
            {parseError}
          </div>
        )}

        <div className="mt-10 grid grid-cols-1 gap-6 border-t border-line pt-7 sm:grid-cols-3">
          <div>
            <div className="font-mono text-[10px] tracking-[0.08em] text-ink-subtle">01</div>
            <div className="mt-1.5 text-sm font-semibold text-ink">Page-by-page reader</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              PDFs are read right in your browser using PDF.js with accurate page numbers preserved.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] tracking-[0.08em] text-ink-subtle">02</div>
            <div className="mt-1.5 text-sm font-semibold text-ink">Instant local search</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Find terms, formulas, and snippets across every page instantly with zero API usage.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] tracking-[0.08em] text-ink-subtle">03</div>
            <div className="mt-1.5 text-sm font-semibold text-ink">Cited source pages</div>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Every answer links back to its source page so you can verify facts in one tap.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const quickPrompts: Array<{ label: string; prompt: string; prefillOnly?: boolean }> = [
    {
      label: `Summarize ${doc.fileType === 'pdf' ? 'PDF' : 'document'}`,
      prompt: `Summarize this ${doc.fileType === 'pdf' ? 'PDF' : 'document'} into clear core takeaways with source ${doc.pageLabel.toLowerCase()} numbers.`,
    },
    {
      label: `Explain ${doc.pageLabel.toLowerCase()} ${currentPage}`,
      prompt: `Explain ${doc.pageLabel.toLowerCase()} ${currentPage} in plain, easy-to-understand language.`,
    },
    {
      label: 'Generate questions',
      prompt: `Generate 6 exam-style questions with short answers from this document, citing the ${doc.pageLabel.toLowerCase()} number for each.`,
    },
    {
      label: 'Extract definitions',
      prompt: `Extract all important definitions and key terms from this document with their source ${doc.pageLabel.toLowerCase()} numbers.`,
    },
    {
      label: 'Find an answer',
      prompt: 'Find where the document answers: ',
      prefillOnly: true,
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      {/* Compact loaded-document bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="h-4 w-4 shrink-0 text-ink-subtle" />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-ink">{doc.fileName}</div>
            <div className="text-[11px] text-ink-subtle tabular-nums">
              {doc.fileType.toUpperCase()}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {doc.totalPages} {doc.pageLabel.toLowerCase()}
              {doc.totalPages === 1 ? '' : 's'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {doc.totalWords.toLocaleString()} words
              <span className="mx-1.5 hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline">{formatBytes(doc.fileSize)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Mobile pane switch */}
          <div className="flex items-center rounded-lg border border-line bg-canvas p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('chat')}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                mobilePane === 'chat'
                  ? 'bg-elevated text-ink'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('reader')}
              className={`min-h-[34px] rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                mobilePane === 'reader'
                  ? 'bg-elevated text-ink'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              Reader
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetDoc}
            className="min-h-[36px] rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
          >
            New file
          </button>
        </div>
      </div>

      {/* Main split workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Reader & Local Search pane */}
        <section
          className={`min-h-0 flex-col border-line bg-canvas lg:col-span-5 lg:flex lg:border-r ${
            mobilePane === 'reader' ? 'flex' : 'hidden'
          }`}
        >
          {/* Local search */}
          <div className="shrink-0 border-b border-line p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="search"
                value={localQuery}
                onChange={(e) => {
                  setLocalQuery(e.target.value);
                  setHighlightedTerm(e.target.value);
                }}
                placeholder={`Search inside this ${doc.fileType === 'pdf' ? 'PDF' : 'document'}…`}
                aria-label="Search inside document"
                className="min-h-[40px] w-full rounded-lg border border-line-strong bg-elevated pl-9 pr-8 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalQuery('');
                    setHighlightedTerm('');
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {localQuery.trim().length >= 2 && (
              <div className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto">
                {searchHits.length === 0 ? (
                  <p className="px-1 py-1 text-xs text-ink-subtle">
                    No matches found in any {doc.pageLabel.toLowerCase()}.
                  </p>
                ) : (
                  <>
                    <div className="px-1 text-[11px] text-ink-subtle tabular-nums">
                      Found in {searchHits.length} {doc.pageLabel.toLowerCase()}
                      {searchHits.length === 1 ? '' : 's'}
                    </div>
                    {searchHits.map((hit) => (
                      <button
                        key={hit.pageNumber}
                        type="button"
                        onClick={() => jumpToPage(hit.pageNumber, localQuery.trim())}
                        className={`block w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          currentPage === hit.pageNumber
                            ? 'border-ink bg-subtle text-ink'
                            : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between font-mono text-[10px] text-ink-subtle tabular-nums">
                          <span>
                            {doc.pageLabel} {hit.pageNumber}
                          </span>
                          <span>
                            {hit.matchCount} match{hit.matchCount === 1 ? '' : 'es'}
                          </span>
                        </div>
                        <p className="line-clamp-2 leading-relaxed">
                          <HighlightedText text={hit.snippet} query={localQuery} />
                        </p>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Page navigation controls */}
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-subtle/60 px-3 py-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label={`Previous ${doc.pageLabel.toLowerCase()}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-line bg-elevated px-2.5 text-xs font-medium text-ink hover:bg-hover disabled:opacity-40 whitespace-nowrap"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>

            <div className="flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
              <span>{doc.pageLabel}</span>
              <input
                type="number"
                min={1}
                max={doc.totalPages}
                value={currentPage}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isInteger(val) && val >= 1 && val <= doc.totalPages) {
                    setCurrentPage(val);
                  }
                }}
                aria-label="Current page number"
                className="h-8 w-14 rounded-md border border-line-strong bg-elevated px-1.5 text-center text-xs text-ink focus:border-ink focus:outline-none tabular-nums"
              />
              <span>of {doc.totalPages}</span>
            </div>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(doc.totalPages, p + 1))}
              disabled={currentPage >= doc.totalPages}
              aria-label={`Next ${doc.pageLabel.toLowerCase()}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-line bg-elevated px-2.5 text-xs font-medium text-ink hover:bg-hover disabled:opacity-40 whitespace-nowrap"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Active page extracted text */}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <div className="mb-3 flex items-center justify-between text-[11px] text-ink-subtle tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-muted">
                <BookOpen className="h-3.5 w-3.5" />
                {doc.pageLabel} {activePageData?.pageNumber ?? currentPage}
              </span>
              <span>{activePageData?.wordCount ?? 0} words</span>
            </div>
            {activePageData?.text ? (
              <div className="text-sm leading-7 text-ink-muted">
                <HighlightedText
                  text={activePageData.text}
                  query={highlightedTerm}
                />
              </div>
            ) : (
              <p className="text-xs text-ink-subtle">
                This {doc.pageLabel.toLowerCase()} contains no extractable text.
              </p>
            )}
          </div>
        </section>

        {/* Q&A Chat pane */}
        <section
          className={`min-h-0 flex-col bg-canvas lg:col-span-7 lg:flex ${
            mobilePane === 'chat' ? 'flex' : 'hidden'
          }`}
        >
          {/* Messages */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-xl flex-col justify-center py-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
                  Ready to query
                </p>
                <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-ink">
                  Ask anything about this file
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                  Answers stay grounded in your uploaded content and show clickable{' '}
                  {doc.pageLabel.toLowerCase()} numbers so you can check the source immediately.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  {quickPrompts.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => {
                        if (q.prefillOnly) {
                          setQuestion(q.prompt);
                          questionRef.current?.focus();
                        } else {
                          void handleAsk(q.prompt);
                        }
                      }}
                      className="min-h-[38px] rounded-lg border border-line bg-elevated px-3.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-subtle transition-colors whitespace-nowrap"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-2xl space-y-6">
                {messages.map((msg) =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl bg-user px-4 py-2.5 text-sm leading-relaxed text-ink">
                        <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                      </div>
                    </div>
                  ) : (
                    <article key={msg.id} className="border-b border-line pb-6 last:border-b-0">
                      <div className="mb-2.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle">
                        <span className="font-semibold text-ink">NEXORA AI</span>
                        <span aria-hidden="true">·</span>
                        <span>{msg.modelLabel || 'Gemini'}</span>
                      </div>

                      {msg.error ? (
                        <div
                          role="alert"
                          className="rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink"
                        >
                          {msg.error}
                        </div>
                      ) : (
                        <>
                          <MarkdownContent content={msg.content} />

                          {/* Source Page Numbers — Unique feature */}
                          {msg.sourcePages && msg.sourcePages.length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                              <span className="mr-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                                {msg.citedExplicitly ? 'Source pages' : 'Pages read'}
                              </span>
                              {msg.sourcePages.map((pg) => (
                                <button
                                  key={pg}
                                  type="button"
                                  onClick={() => jumpToPage(pg)}
                                  className="min-h-[30px] rounded-md border border-line-strong bg-subtle px-2.5 font-mono text-[11px] text-ink hover:border-ink hover:bg-hover transition-colors tabular-nums whitespace-nowrap"
                                >
                                  {doc.pageLabel} {pg}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Action bar */}
                          {msg.content && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg.id, msg.content)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>
                              {speechSupported && (
                                <button
                                  type="button"
                                  onClick={() => handleSpeak(msg.id, msg.content)}
                                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                                >
                                  {speakingId === msg.id ? (
                                    <Square className="h-3 w-3" />
                                  ) : (
                                    <Volume2 className="h-3.5 w-3.5" />
                                  )}
                                  <span>{speakingId === msg.id ? 'Stop' : 'Listen'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => downloadMarkdown(doc.fileName, msg.content)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Markdown</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void exportAnswerToPdf(doc.fileName, msg.content)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void exportAnswerToDocx(doc.fileName, msg.content)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>DOCX</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  ),
                )}

                {asking && statusNote && (
                  <p className="text-xs text-ink-subtle">{statusNote}</p>
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Question composer */}
          <div className="shrink-0 border-t border-line bg-canvas px-4 py-3 pb-safe sm:px-6">
            {messages.length > 0 && (
              <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {quickPrompts.slice(0, 4).map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    disabled={asking}
                    onClick={() => void handleAsk(q.prompt)}
                    className="min-h-[30px] rounded-md border border-line bg-elevated px-2.5 text-[11px] text-ink-muted hover:border-line-strong hover:text-ink disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAsk(question);
              }}
              className="flex items-end gap-2 rounded-xl border border-line-strong bg-elevated p-2 focus-within:border-ink transition-colors"
            >
              <textarea
                ref={questionRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleAsk(question);
                  }
                }}
                rows={1}
                disabled={asking}
                placeholder={`Ask about ${doc.fileName} (e.g. "Explain ${doc.pageLabel.toLowerCase()} ${currentPage}")…`}
                aria-label="Ask a question about this document"
                className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
                style={{ fieldSizing: 'content' } as React.CSSProperties}
              />
              {asking ? (
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    abortRef.current = null;
                    setAsking(false);
                    setStatusNote(null);
                  }}
                  aria-label="Stop generating"
                  title="Stop generating"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-hover transition-colors"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!question.trim()}
                  aria-label="Send document question"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:bg-subtle disabled:text-ink-subtle transition-colors"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
