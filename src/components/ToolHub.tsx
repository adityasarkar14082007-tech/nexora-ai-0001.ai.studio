import { useEffect, useRef, useState } from 'react';
import {
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Languages,
  Mail,
  NotebookPen,
  RotateCcw,
  Search,
  SpellCheck,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ToolDefinition, ToolId } from '../types.ts';

const TOOL_ICONS: Record<ToolId, typeof FileText> = {
  summarizer: FileText,
  grammar: SpellCheck,
  email: Mail,
  translator: Languages,
  simplifier: AlignLeft,
  notes: NotebookPen,
  quiz: HelpCircle,
  resume: Briefcase,
};
import { MarkdownContent } from './MarkdownContent.tsx';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
} from '../utils/exportDocs.ts';

interface ToolHubProps {
  tools: ToolDefinition[];
  loadingTools: boolean;
  initialToolId?: ToolId | null;
  onBackToToolbox?: () => void;
  onQuotaUpdate?: (note: string) => void;
}

const CATEGORIES: Array<'All' | 'Writing' | 'Study' | 'Career'> = [
  'All',
  'Writing',
  'Study',
  'Career',
];

function buildInitialInputs(tool: ToolDefinition): Record<string, string> {
  const initial: Record<string, string> = {};
  for (const field of tool.fields) {
    initial[field.key] = field.defaultValue ?? '';
  }
  return initial;
}

export function ToolHub({
  tools,
  loadingTools,
  initialToolId = null,
  onBackToToolbox,
  onQuotaUpdate,
}: ToolHubProps) {
  const [category, setCategory] = useState<'All' | 'Writing' | 'Study' | 'Career'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(initialToolId);

  useEffect(() => {
    if (initialToolId) {
      setActiveToolId(initialToolId);
    }
  }, [initialToolId]);
  const [inputsByTool, setInputsByTool] = useState<Record<string, Record<string, string>>>({});
  const [outputsByTool, setOutputsByTool] = useState<
    Record<string, { content: string; modelLabel?: string; error?: string }>
  >({});
  const [runningToolId, setRunningToolId] = useState<ToolId | null>(null);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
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
    if (!exportOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const activeTool = tools.find((t) => t.id === activeToolId) ?? null;

  const openTool = (tool: ToolDefinition) => {
    if (!inputsByTool[tool.id]) {
      setInputsByTool((prev) => ({
        ...prev,
        [tool.id]: buildInitialInputs(tool),
      }));
    }
    setCopied(false);
    if (speechSupported) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setActiveToolId(tool.id);
  };

  const updateField = (toolId: ToolId, key: string, value: string) => {
    setInputsByTool((prev) => ({
      ...prev,
      [toolId]: {
        ...(prev[toolId] ?? {}),
        [key]: value,
      },
    }));
  };

  const handleClearTool = (tool: ToolDefinition) => {
    abortRef.current?.abort();
    setRunningToolId(null);
    setInputsByTool((prev) => ({
      ...prev,
      [tool.id]: buildInitialInputs(tool),
    }));
    setOutputsByTool((prev) => ({
      ...prev,
      [tool.id]: { content: '' },
    }));
    if (speechSupported) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
  };

  const handleRun = async (e: React.FormEvent, tool: ToolDefinition) => {
    e.preventDefault();
    const currentInputs = inputsByTool[tool.id] ?? buildInitialInputs(tool);

    for (const field of tool.fields) {
      if (field.required && !(currentInputs[field.key] ?? '').trim()) {
        setOutputsByTool((prev) => ({
          ...prev,
          [tool.id]: {
            content: prev[tool.id]?.content ?? '',
            error: `Please fill in "${field.label}".`,
          },
        }));
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunningToolId(tool.id);
    setOutputsByTool((prev) => ({
      ...prev,
      [tool.id]: { content: '', modelLabel: 'Choosing best model…', error: undefined },
    }));
    setCopied(false);
    if (speechSupported) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }

    try {
      const res = await authFetch('/api/tools/run', {
        method: 'POST',
        body: JSON.stringify({
          toolId: tool.id,
          inputs: currentInputs,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setOutputsByTool((prev) => ({
          ...prev,
          [tool.id]: {
            content: '',
            error: err.error || 'Could not run this tool. Please try again.',
          },
        }));
        return;
      }

      if (!res.body) {
        setOutputsByTool((prev) => ({
          ...prev,
          [tool.id]: { content: '', error: 'Empty response from server.' },
        }));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';
      let currentLabel = 'Gemini';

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
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataRaw += line.slice(5).trim();
            }
          }
          if (!dataRaw) continue;

          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'route') {
            currentLabel = String(payload['label'] ?? 'Gemini');
            setOutputsByTool((prev) => ({
              ...prev,
              [tool.id]: {
                content: streamedText,
                modelLabel: currentLabel,
              },
            }));
          } else if (eventName === 'delta') {
            const delta = typeof payload['text'] === 'string' ? payload['text'] : '';
            if (delta) {
              streamedText += delta;
              const snapshot = streamedText;
              setOutputsByTool((prev) => ({
                ...prev,
                [tool.id]: {
                  content: snapshot,
                  modelLabel: currentLabel,
                },
              }));
            }
          } else if (eventName === 'reset') {
            streamedText = '';
            setOutputsByTool((prev) => ({
              ...prev,
              [tool.id]: {
                content: '',
                modelLabel: currentLabel,
              },
            }));
          } else if (eventName === 'done') {
            const finalContent =
              typeof payload['content'] === 'string' ? payload['content'] : streamedText;
            const modelLabel =
              typeof payload['modelLabel'] === 'string' ? payload['modelLabel'] : currentLabel;
            const quota = payload['quota'] as
              | { remainingHour: number; limitHour: number }
              | undefined;
            setOutputsByTool((prev) => ({
              ...prev,
              [tool.id]: {
                content: finalContent,
                modelLabel,
              },
            }));
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
            }
          } else if (eventName === 'error') {
            setOutputsByTool((prev) => ({
              ...prev,
              [tool.id]: {
                content: streamedText,
                error:
                  typeof payload['error'] === 'string'
                    ? payload['error']
                    : 'Unable to run tool.',
              },
            }));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setOutputsByTool((prev) => ({
        ...prev,
        [tool.id]: {
          content: '',
          error: err instanceof Error ? err.message : 'Network error. Please retry.',
        },
      }));
    } finally {
      if (abortRef.current === controller) {
        setRunningToolId(null);
      }
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (text: string) => {
    if (!speechSupported) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text
        .replace(/```[\s\S]*?```/g, ' Code omitted. ')
        .replace(/[#*_`>~]/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
      const utterance = new SpeechSynthesisUtterance(plain);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  };

  // Dedicated split-pane interface for the selected tool
  if (activeTool) {
    const values = inputsByTool[activeTool.id] ?? buildInitialInputs(activeTool);
    const out = outputsByTool[activeTool.id];
    const isRunning = runningToolId === activeTool.id;

    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => {
                if (speechSupported) {
                  window.speechSynthesis.cancel();
                  setSpeaking(false);
                }
                if (onBackToToolbox) {
                  onBackToToolbox();
                } else {
                  setActiveToolId(null);
                }
              }}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{onBackToToolbox ? 'Toolbox' : 'All tools'}</span>
            </button>
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {activeTool.name}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">{activeTool.shortDesc}</p>
          </div>
          <span className="rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-ink-muted">
            {activeTool.category}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          {/* Input pane */}
          <form
            onSubmit={(e) => void handleRun(e, activeTool)}
            className="space-y-4 rounded-2xl border border-line bg-elevated p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {activeTool.fields.map((field) => {
                const isWide = field.type === 'textarea' || field.key === 'skills';
                return (
                  <label
                    key={field.key}
                    className={`block ${isWide ? 'sm:col-span-2' : ''}`}
                  >
                    <span className="mb-1.5 block text-xs font-medium text-ink">
                      {field.label}
                      {field.required && (
                        <span className="ml-0.5 text-ink-subtle">*</span>
                      )}
                    </span>

                    {field.type === 'textarea' ? (
                      <textarea
                        value={values[field.key] ?? ''}
                        onChange={(e) =>
                          updateField(activeTool.id, field.key, e.target.value)
                        }
                        placeholder={field.placeholder}
                        rows={field.rows ?? 6}
                        className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                      />
                    ) : field.type === 'select' ? (
                      <select
                        value={values[field.key] ?? field.defaultValue ?? ''}
                        onChange={(e) =>
                          updateField(activeTool.id, field.key, e.target.value)
                        }
                        className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={values[field.key] ?? ''}
                        onChange={(e) =>
                          updateField(activeTool.id, field.key, e.target.value)
                        }
                        placeholder={field.placeholder}
                        className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                      />
                    )}
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => handleClearTool(activeTool)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line px-3.5 text-xs font-medium text-ink-muted hover:border-line-strong hover:bg-hover hover:text-ink transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>

              <button
                type="submit"
                disabled={isRunning}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
              >
                {isRunning ? 'Generating…' : activeTool.submitLabel}
              </button>
            </div>
          </form>

          {/* Output pane */}
          <section className="flex min-h-[320px] flex-col rounded-2xl border border-line bg-elevated">
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <h2 className="text-xs font-medium text-ink-muted">
                {activeTool.outputTitle}
              </h2>
              {out?.modelLabel && (
                <span className="truncate text-xs text-ink-subtle">
                  {out.modelLabel}
                </span>
              )}
            </div>

            <div className="flex-1 p-5">
              {out?.error && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink"
                >
                  {out.error}
                </div>
              )}

              {out?.content ? (
                <MarkdownContent content={out.content} />
              ) : isRunning ? (
                <p className="text-sm text-ink-muted">Drafting with Gemini…</p>
              ) : (
                <p className="text-sm leading-relaxed text-ink-subtle">
                  Fill in the details on the left and press{' '}
                  <span className="font-medium text-ink">{activeTool.submitLabel}</span>.
                  Your result will stream here ready to copy or export.
                </p>
              )}
            </div>

            {out?.content && !isRunning && (
              <div className="flex flex-wrap items-center gap-1 border-t border-line px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopy(out.content)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                {speechSupported && (
                  <button
                    type="button"
                    onClick={() => handleSpeak(out.content)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                  >
                    {speaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{speaking ? 'Stop' : 'Listen'}</span>
                  </button>
                )}

                <div ref={exportMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setExportOpen((v) => !v)}
                    aria-expanded={exportOpen}
                    aria-haspopup="menu"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export</span>
                    <ChevronDown className="h-3 w-3 text-ink-subtle" />
                  </button>

                  {exportOpen && (
                    <div
                      role="menu"
                      className="absolute bottom-full left-0 z-20 mb-1.5 min-w-[144px] rounded-xl border border-line bg-elevated p-1 shadow-sm"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadMarkdown(activeTool.name, out.content);
                          setExportOpen(false);
                        }}
                        className="flex w-full min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Markdown (.md)</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          void exportAnswerToPdf(activeTool.name, out.content);
                          setExportOpen(false);
                        }}
                        className="flex w-full min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>PDF (.pdf)</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          void exportAnswerToDocx(activeTool.name, out.content);
                          setExportOpen(false);
                        }}
                        className="flex w-full min-h-[34px] items-center gap-2 rounded-lg px-2.5 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Word (.docx)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // Tool Hub directory grid view
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleTools = tools.filter((t) => {
    const matchesCategory = category === 'All' || t.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      t.name.toLowerCase().includes(normalizedQuery) ||
      t.shortDesc.toLowerCase().includes(normalizedQuery) ||
      t.category.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Tool Hub
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Focused writing, study, and career tools ready to run in one step.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Filter tools by category"
            className="inline-flex w-fit items-center gap-1 rounded-xl border border-line bg-subtle p-1"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-elevated text-ink shadow-xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tools…"
              aria-label="Search tools"
              className="w-full min-h-[40px] rounded-xl border border-line bg-elevated pl-9 pr-9 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {loadingTools ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border border-line bg-subtle" />
          ))}
        </div>
      ) : visibleTools.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-line bg-elevated px-6 py-12 text-center">
          <p className="text-sm font-medium text-ink">No tools match your filter.</p>
          <p className="mt-1 text-xs text-ink-muted">
            Try a different search term or switch back to all categories.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('All');
              setSearchQuery('');
            }}
            className="mt-4 min-h-[38px] rounded-xl border border-line-strong bg-canvas px-4 text-xs font-medium text-ink hover:bg-hover transition-colors"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {visibleTools.map((tool) => {
            const Icon = TOOL_ICONS[tool.id] ?? FileText;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => openTool(tool)}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-elevated p-4 text-left hover:border-line-strong hover:bg-subtle/60 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-subtle text-ink-muted group-hover:text-ink transition-colors">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] text-ink-subtle">{tool.category}</span>
                  </div>
                  <h2 className="mt-3 text-sm font-semibold text-ink">{tool.name}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted line-clamp-2">
                    {tool.shortDesc}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-1 text-xs font-medium text-ink-subtle group-hover:text-ink transition-colors">
                  <span>Open tool</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
