import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkX,
  Check,
  Copy,
  Download,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import type { BookmarkedAnswer } from '../utils/chatWorkspaceDb.ts';
import { downloadMarkdown, downloadPlainText } from '../utils/exportDocs.ts';

interface BookmarksModalProps {
  open: boolean;
  onClose: () => void;
  bookmarks: BookmarkedAnswer[];
  onRemove: (id: string) => void;
  onOpenConversation: (conversationId: number) => void;
}

export function BookmarksModal({
  open,
  onClose,
  bookmarks,
  onRemove,
  onOpenConversation,
}: BookmarksModalProps) {
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.conversationTitle.toLowerCase().includes(q) ||
        b.content.toLowerCase().includes(q),
    );
  }, [bookmarks, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bookmarks-dialog-title"
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-elevated text-ink shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 id="bookmarks-dialog-title" className="text-sm font-semibold text-ink">
              Bookmarked Answers
            </h2>
            <p className="text-[11px] text-ink-subtle">
              Saved locally in your browser with IndexedDB ({bookmarks.length})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bookmarks"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-line px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved answers…"
              aria-label="Search bookmarked answers"
              className="w-full min-h-[38px] rounded-lg border border-line bg-subtle pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-subtle">
              {bookmarks.length === 0
                ? 'No bookmarked answers yet. Tap Bookmark under any AI reply to save it here.'
                : 'No bookmarks match your search.'}
            </p>
          ) : (
            filtered.map((item) => (
              <article
                key={item.id}
                className="rounded-xl border border-line bg-subtle/50 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-ink">
                      {item.conversationTitle}
                    </div>
                    <div className="text-[11px] text-ink-subtle">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.conversationId && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenConversation(item.conversationId!);
                          onClose();
                        }}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Chat</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(item.content)
                          .then(() => {
                            setCopiedId(item.id);
                            if (copyTimerRef.current !== null) {
                              window.clearTimeout(copyTimerRef.current);
                            }
                            copyTimerRef.current = window.setTimeout(() => {
                              setCopiedId(null);
                              copyTimerRef.current = null;
                            }, 1500);
                          })
                          .catch(() => {});
                      }}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      {copiedId === item.id ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPlainText(item.conversationTitle, item.content)}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Download className="h-3 w-3" />
                      <span>TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMarkdown(item.conversationTitle, item.content)}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Download className="h-3 w-3" />
                      <span>MD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label="Remove bookmark"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink-subtle hover:bg-hover hover:text-ink"
                    >
                      <BookmarkX className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-muted line-clamp-6">
                  {item.content}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
