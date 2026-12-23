import { useRef, useState } from 'react';
import { ArrowUp, FileText, Paperclip, X } from 'lucide-react';
import type { AssistantModeId, PendingAttachment } from '../types.ts';

interface ComposerProps {
  placeholder: string;
  mode: AssistantModeId;
  disabled: boolean;
  loading: boolean;
  onSend: (prompt: string, attachment: PendingAttachment | null) => Promise<void>;
  quotaNote?: string | null;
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
  mode,
  disabled,
  loading,
  onSend,
  quotaNote,
}: ComposerProps) {
  const [prompt, setPrompt] = useState('');
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    <div className="border-t border-neutral-200 bg-white px-3 pt-3 pb-safe sm:px-6">
      <div className="mx-auto max-w-3xl">
        {fileError && (
          <p className="mb-2 text-xs text-neutral-700">{fileError}</p>
        )}

        {attachment && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-neutral-800">
              <FileText className="h-4 w-4 shrink-0 text-neutral-500" />
              <span className="truncate font-medium">{attachment.name}</span>
              <span className="text-neutral-500 tabular-nums shrink-0">
                {formatBytes(attachment.size)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attachment"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 rounded-xl border border-neutral-300 bg-white p-2 focus-within:border-neutral-900 transition-colors">
          {mode !== 'image' && (
            <>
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
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 disabled:opacity-40 transition-colors"
              >
                <Paperclip className="h-4 w-4" />
              </button>
            </>
          )}

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={1}
            disabled={disabled || loading}
            aria-label="Message input"
            className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 px-1 text-[15px] leading-snug text-neutral-900 placeholder:text-neutral-400 focus:outline-none disabled:opacity-50"
            style={{ fieldSizing: 'content' } as React.CSSProperties}
          />

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!prompt.trim() || disabled || loading}
            aria-label="Send message"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-neutral-900 text-white hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 transition-colors"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-neutral-500">
          <span>
            {mode === 'image'
              ? 'Free-tier image service · No paid billing activated automatically'
              : '4 independent models · One combined answer · Verify critical facts'}
          </span>
          {quotaNote && <span className="tabular-nums">{quotaNote}</span>}
        </div>
      </div>
    </div>
  );
}
