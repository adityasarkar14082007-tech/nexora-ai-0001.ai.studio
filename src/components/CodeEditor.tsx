import { useRef, useState } from 'react';
import { Check, Copy, RotateCcw, Trash2 } from 'lucide-react';
import { HighlightedCode } from '../utils/highlight.tsx';

interface CodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  language: string;
  languageLabel: string;
  fileExt: string;
  placeholder?: string;
  onLoadSample?: () => void;
  heightClass?: string;
}

export function CodeEditor({
  value,
  onChange,
  language,
  languageLabel,
  fileExt,
  placeholder = 'Paste or write your code here…',
  onLoadSample,
  heightClass = 'h-[320px] sm:h-[360px]',
}: CodeEditorProps) {
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const lines = value.length === 0 ? [''] : value.split('\n');
  const lineCount = lines.length;
  const indentUnit = language === 'python' ? '    ' : '  ';

  const syncScroll = () => {
    const el = textareaRef.current;
    if (!el) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = el.scrollTop;
      highlightRef.current.scrollLeft = el.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = el.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();

    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    if (!e.shiftKey) {
      const next = value.slice(0, start) + indentUnit + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + indentUnit.length;
      });
      return;
    }

    // Shift+Tab: remove one indent unit before cursor
    const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const prefix = value.slice(lineStart, start);
    let removeLen = 0;
    if (prefix.startsWith(indentUnit)) {
      removeLen = indentUnit.length;
    } else if (prefix.startsWith(' ')) {
      const match = prefix.match(/^ +/);
      removeLen = Math.min(indentUnit.length, match ? match[0].length : 0);
    }

    if (removeLen > 0) {
      const next = value.slice(0, lineStart) + value.slice(lineStart + removeLen);
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = Math.max(lineStart, start - removeLen);
        el.selectionEnd = Math.max(lineStart, end - removeLen);
      });
    }
  };

  const handleCopy = async () => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-elevated">
      {/* Editor Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-subtle px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs font-medium text-ink truncate">
            main.{fileExt}
          </span>
          <span className="text-[11px] text-ink-subtle tabular-nums shrink-0">
            {languageLabel} · {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onLoadSample && (
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Sample</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!value.trim()}
            aria-label="Copy code"
            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-line bg-elevated px-2 text-xs font-medium text-ink hover:bg-hover disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => onChange('')}
            disabled={!value}
            aria-label="Clear editor"
            title="Clear code"
            className="flex h-[30px] w-[30px] items-center justify-center rounded-md text-ink-subtle hover:bg-hover hover:text-ink disabled:opacity-40 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      <div className={`relative flex w-full overflow-hidden bg-elevated ${heightClass}`}>
        {/* Line Numbers Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="code-editor-layer w-11 shrink-0 select-none overflow-hidden border-r border-line bg-subtle/60 py-3 pr-2.5 text-right text-ink-subtle tabular-nums"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1}>{i + 1}</div>
          ))}
        </div>

        {/* Highlight Backdrop + Transparent Editable Textarea */}
        <div className="relative min-w-0 flex-1 overflow-hidden">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            className="code-editor-layer pointer-events-none absolute inset-0 m-0 overflow-hidden p-3 text-ink"
          >
            <code>
              {value ? (
                <HighlightedCode code={value} language={language} trailingNewline />
              ) : (
                <span className="text-ink-subtle">{placeholder}</span>
              )}
            </code>
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label={`${languageLabel} code editor`}
            className="code-editor-layer absolute inset-0 h-full w-full resize-none overflow-auto bg-transparent p-3 text-transparent caret-[var(--ink)] selection:bg-line-strong/40 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
