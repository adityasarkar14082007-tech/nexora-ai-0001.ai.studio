import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkX,
  Check,
  Copy,
  Download,
  FolderPlus,
  MessageSquare,
  Pencil,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, Conversation, Project } from '../types.ts';
import type { BookmarkedAnswer, ChatFolder } from '../utils/chatWorkspaceDb.ts';
import {
  downloadMarkdown,
  downloadPlainText,
  exportConversationToMarkdown,
  exportConversationToTxt,
} from '../utils/exportDocs.ts';

function getDateBucket(iso: string): 'Today' | 'Yesterday' | 'Previous 7 days' | 'Older' {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Older';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const startOf7DaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const ts = parsed.getTime();
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfYesterday) return 'Yesterday';
  if (ts >= startOf7DaysAgo) return 'Previous 7 days';
  return 'Older';
}

interface HistoryViewProps {
  conversations: Conversation[];
  projects: Project[];
  cachedMessages: Record<string, ChatMessage[]>;
  pinnedIds: number[];
  folders: ChatFolder[];
  folderMap: Record<string, string>;
  bookmarks: BookmarkedAnswer[];
  onOpenConversation: (id: number) => void;
  onRenameConversation: (id: number, title: string) => Promise<void>;
  onDeleteConversation: (id: number) => Promise<void>;
  onTogglePin: (id: number) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onAssignFolder: (conversationId: number, folderId: string | null) => void;
  onMoveConversationToProject: (conversationId: number, projectId: number | null) => Promise<void>;
  onRemoveBookmark: (id: string) => void;
}

export function HistoryView({
  conversations,
  projects,
  cachedMessages,
  pinnedIds,
  folders,
  folderMap,
  bookmarks,
  onOpenConversation,
  onRenameConversation,
  onDeleteConversation,
  onTogglePin,
  onCreateFolder,
  onDeleteFolder,
  onAssignFolder,
  onMoveConversationToProject,
  onRemoveBookmark,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'chats' | 'saved'>('chats');
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [workspaceFilter, setWorkspaceFilter] = useState<string>('all');
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');

  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const q = query.trim().toLowerCase();

  const filteredChats = useMemo(() => {
    return conversations.filter((c) => {
      if (workspaceFilter !== 'all') {
        if (workspaceFilter === 'none' && c.projectId !== null) return false;
        if (workspaceFilter !== 'none' && String(c.projectId) !== workspaceFilter) return false;
      }
      if (folderFilter !== 'all') {
        const assigned = folderMap[String(c.id)] ?? null;
        if (folderFilter === 'pinned' && !pinnedSet.has(c.id)) return false;
        if (folderFilter !== 'pinned' && assigned !== folderFilter) return false;
      }
      if (!q) return true;
      if (c.title.toLowerCase().includes(q)) return true;
      const msgs = cachedMessages[String(c.id)] ?? [];
      return msgs.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [conversations, workspaceFilter, folderFilter, folderMap, pinnedSet, q, cachedMessages]);

  const filteredBookmarks = useMemo(() => {
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.conversationTitle.toLowerCase().includes(q) ||
        b.content.toLowerCase().includes(q),
    );
  }, [bookmarks, q]);

  const grouped = useMemo(() => {
    const order: Array<'Pinned' | 'Today' | 'Yesterday' | 'Previous 7 days' | 'Older'> = [
      'Pinned',
      'Today',
      'Yesterday',
      'Previous 7 days',
      'Older',
    ];
    const map: Record<string, Conversation[]> = {
      Pinned: [],
      Today: [],
      Yesterday: [],
      'Previous 7 days': [],
      Older: [],
    };
    for (const c of filteredChats) {
      if (pinnedSet.has(c.id)) map.Pinned.push(c);
      else map[getDateBucket(c.updatedAt || c.createdAt)].push(c);
    }
    return order.map((label) => ({ label, items: map[label] })).filter((g) => g.items.length > 0);
  }, [filteredChats, pinnedSet]);

  const handleCommitRename = async (id: number) => {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    await onRenameConversation(id, trimmed);
  };

  const handleAddFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = folderDraft.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setFolderDraft('');
    setAddingFolder(false);
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            History
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Search past conversations, organize folders, and revisit saved answers.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="History sections"
          className="inline-flex items-center gap-1 rounded-xl border border-line bg-subtle p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'chats'}
            onClick={() => setTab('chats')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              tab === 'chats' ? 'bg-elevated text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Conversations ({conversations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'saved'}
            onClick={() => setTab('saved')}
            className={`min-h-[34px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
              tab === 'saved' ? 'bg-elevated text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Saved ({bookmarks.length})
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'chats' ? 'Search titles or cached messages…' : 'Search saved answers…'}
            aria-label={tab === 'chats' ? 'Search conversations' : 'Search saved answers'}
            className="w-full min-h-[42px] rounded-xl border border-line bg-elevated pl-9 pr-9 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {tab === 'chats' && (
          <div className="flex flex-wrap items-center gap-2">
            {projects.length > 0 && (
              <select
                value={workspaceFilter}
                onChange={(e) => setWorkspaceFilter(e.target.value)}
                aria-label="Filter by workspace"
                className="min-h-[40px] rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-accent focus:outline-none"
              >
                <option value="all">All workspaces</option>
                <option value="none">Unassigned</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              aria-label="Filter by folder"
              className="min-h-[40px] rounded-lg border border-line bg-elevated px-3 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="all">All folders</option>
              <option value="pinned">Pinned only</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setAddingFolder((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New folder</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'chats' && addingFolder && (
        <form onSubmit={handleAddFolder} className="mb-4 flex max-w-sm items-center gap-2">
          <input
            type="text"
            value={folderDraft}
            onChange={(e) => setFolderDraft(e.target.value)}
            placeholder="Folder name (e.g., Finals)"
            maxLength={32}
            autoFocus
            className="min-h-[38px] flex-1 rounded-lg border border-line-strong bg-elevated px-3 text-xs text-ink focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={!folderDraft.trim()}
            className="min-h-[38px] rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-ink disabled:opacity-40"
          >
            Add
          </button>
        </form>
      )}

      {tab === 'chats' && folders.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-ink-subtle">
          <span>Folders:</span>
          {folders.map((f) => (
            <span key={f.id} className="inline-flex items-center gap-1 text-ink-muted">
              <button
                type="button"
                onClick={() => setFolderFilter((cur) => (cur === f.id ? 'all' : f.id))}
                className={`hover:text-ink ${folderFilter === f.id ? 'font-semibold text-accent underline underline-offset-2' : ''}`}
              >
                {f.name}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (folderFilter === f.id) setFolderFilter('all');
                  onDeleteFolder(f.id);
                }}
                aria-label={`Delete folder ${f.name}`}
                className="text-ink-subtle hover:text-danger"
              >
                <X className="h-3 w-3" />
              </button>
              <span aria-hidden="true" className="text-line-strong">·</span>
            </span>
          ))}
        </div>
      )}

      {tab === 'saved' ? (
        filteredBookmarks.length === 0 ? (
          <div className="rounded-2xl border border-line bg-elevated px-6 py-12 text-center">
            <Bookmark className="mx-auto h-6 w-6 text-ink-subtle" />
            <p className="mt-2 text-sm font-medium text-ink">
              {bookmarks.length === 0 ? 'No saved answers yet' : 'No saved answers match'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Click Save under any AI response to bookmark it here for quick revision.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBookmarks.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-line bg-elevated p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-ink">
                      {item.conversationTitle}
                    </h2>
                    <div className="text-xs text-ink-subtle tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {item.conversationId && (
                      <button
                        type="button"
                        onClick={() => onOpenConversation(item.conversationId!)}
                        className="min-h-[32px] rounded-lg px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink"
                      >
                        Open chat
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText(item.content)
                          .then(() => {
                            setCopiedId(item.id);
                            window.setTimeout(() => setCopiedId(null), 1500);
                          })
                          .catch(() => {});
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPlainText(item.conversationTitle, item.content)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>TXT</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMarkdown(item.conversationTitle, item.content)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>MD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(item.id)}
                      aria-label="Remove saved answer"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-danger"
                    >
                      <BookmarkX className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-muted line-clamp-4">
                  {item.content}
                </p>
              </article>
            ))}
          </div>
        )
      ) : grouped.length === 0 ? (
        <div className="rounded-2xl border border-line bg-elevated px-6 py-12 text-center">
          <MessageSquare className="mx-auto h-6 w-6 text-ink-subtle" />
          <p className="mt-2 text-sm font-medium text-ink">
            {conversations.length === 0 ? 'No conversations yet' : 'No matching conversations'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {conversations.length === 0
              ? 'Start a chat from the home screen and it will appear here.'
              : 'Try adjusting your search or filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.label} className="space-y-2">
              <h2 className="px-1 text-xs font-medium text-ink-subtle">{group.label}</h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated">
                {group.items.map((c) => {
                  const isPinned = pinnedSet.has(c.id);
                  const isRenaming = renamingId === c.id;
                  const confirming = confirmDeleteId === c.id;
                  const projName = projects.find((p) => p.id === c.projectId)?.name;
                  const cached = cachedMessages[String(c.id)] ?? [];
                  const assignedFolder = folderMap[String(c.id)] ?? '';

                  return (
                    <li key={c.id} className="px-4 py-3">
                      {isRenaming ? (
                        <form
                          className="flex items-center gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleCommitRename(c.id);
                          }}
                        >
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            maxLength={120}
                            autoFocus
                            aria-label="Rename conversation"
                            className="min-h-[38px] flex-1 rounded-lg border border-accent bg-canvas px-3 text-sm text-ink focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="min-h-[38px] rounded-lg bg-accent px-3 text-xs font-medium text-accent-ink"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="min-h-[38px] rounded-lg border border-line px-3 text-xs text-ink-muted hover:bg-hover"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <button
                            type="button"
                            onClick={() => onOpenConversation(c.id)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
                          >
                            {isPinned ? (
                              <Pin className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                            ) : (
                              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" />
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-ink hover:underline">
                                {c.title}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-subtle tabular-nums">
                                <span>{new Date(c.updatedAt || c.createdAt).toLocaleDateString()}</span>
                                {projName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{projName}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-1 pl-7 sm:pl-0 shrink-0">
                            {projects.length > 0 && (
                              <select
                                value={c.projectId ? String(c.projectId) : ''}
                                onChange={(e) =>
                                  void onMoveConversationToProject(
                                    c.id,
                                    e.target.value ? Number(e.target.value) : null,
                                  )
                                }
                                aria-label={`Move ${c.title} to workspace`}
                                className="min-h-[32px] max-w-[130px] rounded-lg border border-line bg-canvas px-2 text-xs text-ink-muted focus:border-accent focus:outline-none"
                              >
                                <option value="">No workspace</option>
                                {projects.map((p) => (
                                  <option key={p.id} value={String(p.id)}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            {folders.length > 0 && (
                              <select
                                value={assignedFolder}
                                onChange={(e) =>
                                  onAssignFolder(c.id, e.target.value || null)
                                }
                                aria-label={`Move ${c.title} to folder`}
                                className="min-h-[32px] max-w-[110px] rounded-lg border border-line bg-canvas px-2 text-xs text-ink-muted focus:border-accent focus:outline-none"
                              >
                                <option value="">No folder</option>
                                {folders.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => onTogglePin(c.id)}
                              aria-label={isPinned ? `Unpin ${c.title}` : `Pin ${c.title}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg hover:bg-hover transition-colors ${
                                isPinned ? 'text-accent' : 'text-ink-subtle hover:text-ink'
                              }`}
                            >
                              <Pin className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenameDraft(c.title);
                                setRenamingId(c.id);
                              }}
                              aria-label={`Rename ${c.title}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {cached.length > 0 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => exportConversationToTxt(c.title, cached)}
                                  title="Export TXT"
                                  aria-label={`Export ${c.title} as TXT`}
                                  className="min-h-[32px] rounded-lg px-2 text-xs text-ink-subtle hover:bg-hover hover:text-ink"
                                >
                                  TXT
                                </button>
                                <button
                                  type="button"
                                  onClick={() => exportConversationToMarkdown(c.title, cached)}
                                  title="Export Markdown"
                                  aria-label={`Export ${c.title} as Markdown`}
                                  className="min-h-[32px] rounded-lg px-2 text-xs text-ink-subtle hover:bg-hover hover:text-ink"
                                >
                                  MD
                                </button>
                              </>
                            )}
                            {confirming ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  void onDeleteConversation(c.id);
                                }}
                                onBlur={() => setConfirmDeleteId(null)}
                                className="min-h-[32px] rounded-lg bg-danger px-2.5 text-xs font-medium text-white"
                              >
                                Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(c.id)}
                                aria-label={`Delete ${c.title}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
