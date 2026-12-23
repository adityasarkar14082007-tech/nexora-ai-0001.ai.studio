import { useEffect, useRef, useState } from 'react';
import { ArrowUp, FileText, Paperclip, X } from 'lucide-react';
import type { AssistantModeId, PendingAttachment } from '../types.ts';

interface ComposerProps {
  placeholder: string;
  mode: AssistantModeId;
  disabled: boolean;
  loading: boolean;
  onSend: (prompt: string, attachment: PendingAttachment | null) => Promise<void>;
  quotaNote?: string | null;
  prefillRequest?: { text: string; seq: number } | null;
}

const ACCEPTED_EXT = '.pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp';
const MAX_BYTES = 8 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Composer({
  placeholder,
  disabled,
  loading,
  onSend,
  quotaNote,
  prefillRequest,
}: ComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!prefillRequest) return;
    setPrompt(prefillRequest.text);
    const el = textareaRef.current;
    if (el) {
      el.focus();
      const len = prefillRequest.text.length;
      el.setSelectionRange(len, len);
    }
  }, [prefillRequest]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileError(null);
    if (file.size > MAX_BYTES) {
      setFileError('File exceeds the 8 MB limit. Please upload a smaller document or image.');
      return;
    }

    const mimeType =
      file.type ||
      (file.name.endsWith('.md')
        ? 'text/markdown'
        : file.name.endsWith('.txt')
          ? 'text/plain'
          : file.name.endsWith('.csv')
            ? 'text/csv'
            : file.name.endsWith('.json')
              ? 'application/json'
              : file.name.endsWith('.pdf')
                ? 'application/pdf'
                : '');

    if (!mimeType) {
      setFileError('Unsupported file format. Please upload PDF, TXT, MD, CSV, JSON, PNG, JPG, or WEBP.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) {
        setFileError('Could not read the selected file.');
        return;
      }
      setAttachment({
        name: file.name,
        mimeType,
        base64,
        size: file.size,
      });
    };
    reader.onerror = () => {
      setFileError('Could not read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || disabled || loading) return;
    const nextAttachment = attachment;
    setPrompt('');
    setAttachment(null);
    setFileError(null);
    await onSend(trimmed, nextAttachment);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="border-t border-line bg-canvas px-3 pt-3 pb-safe sm:px-6">
      <div className="mx-auto max-w-3xl">
        {fileError && (
          <p className="mb-2 text-xs text-ink-muted">{fileError}</p>
        )}

        {attachment && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line bg-subtle px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-ink">
              <FileText className="h-4 w-4 shrink-0 text-ink-subtle" />
              <span className="truncate font-medium">{attachment.name}</span>
              <span className="text-ink-subtle tabular-nums shrink-0">
                {formatBytes(attachment.size)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attachment"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-elevated p-2 focus-within:border-ink transition-colors">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXT}
            onChange={handleFileChange}
            className="hidden"
            aria-label="Attach PDF, document, or image"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || loading}
            aria-label="Attach file"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-40 transition-colors"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={1}
            disabled={disabled || loading}
            aria-label="Message input"
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 px-1 text-[15px] leading-snug text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
            style={{ fieldSizing: 'content' } as React.CSSProperties}
          />

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!prompt.trim() || disabled || loading}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:bg-subtle disabled:text-ink-subtle transition-colors"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-subtle">
          <span>4 independent models · One combined answer · Verify critical facts</span>
          {quotaNote && <span className="tabular-nums">{quotaNote}</span>}
        </div>
      </div>
    </div>
  );
}
