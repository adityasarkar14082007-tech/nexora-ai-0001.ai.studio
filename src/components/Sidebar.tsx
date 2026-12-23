import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Briefcase,
  Calculator,
  Check,
  ChevronDown,
  Code2,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { AssistantMode, AssistantModeId, ChatMessage, Conversation, Project, ThemeId } from '../types.ts';
import type { ThemePreset } from '../hooks/useTheme.ts';
import type { VoiceLanguageOption } from '../hooks/useVoiceLanguage.ts';
import type { ChatFolder } from '../utils/chatWorkspaceDb.ts';
import { BrandMark } from './BrandMark.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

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

interface SidebarProps {
  openMobile: boolean;
  onCloseMobile: () => void;
  collapsedDesktop?: boolean;
  onToggleCollapseDesktop?: () => void;
  modes: AssistantMode[];
  activeMode: AssistantModeId;
  onSelectMode: (mode: AssistantModeId) => void;
  conversations: Conversation[];
  activeConversationId: number | null;
  onSelectConversation: (id: number) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: number) => void;
  onRenameConversation: (id: number, title: string) => Promise<void>;
  pinnedIds: number[];
  onTogglePin: (id: number) => void;
  folders: ChatFolder[];
  folderMap: Record<string, string>;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onAssignFolder: (conversationId: number, folderId: string | null) => void;
  cachedMessages: Record<string, ChatMessage[]>;
  bookmarksCount: number;
  onOpenBookmarks: () => void;
  projects: Project[];
  activeProjectId: number | null;
  onOpenProjects: () => void;
  onOpenSettings: () => void;
  userEmail: string;
  userName?: string | null;
  onUpdateName?: (name: string) => Promise<void>;
  theme: ThemeId;
  themePresets: ThemePreset[];
  onSelectTheme: (theme: ThemeId) => void;
  language: string;
  languages: VoiceLanguageOption[];
  onSelectLanguage: (code: string) => void;
  onSignOut: () => void;
  activeView: 'chat' | 'tools' | 'study' | 'docs' | 'career' | 'planner' | 'code' | 'utilities';
  onSelectView: (view: 'chat' | 'tools' | 'study' | 'docs' | 'career' | 'planner' | 'code' | 'utilities') => void;
}

export function Sidebar({
  openMobile,
  onCloseMobile,
  collapsedDesktop = false,
  onToggleCollapseDesktop,
  modes,
  activeMode,
  onSelectMode,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onRenameConversation,
  pinnedIds,
  onTogglePin,
  folders,
  folderMap,
  onCreateFolder,
  onDeleteFolder,
  onAssignFolder,
  cachedMessages,
  bookmarksCount,
  onOpenBookmarks,
  projects,
  activeProjectId,
  onOpenProjects,
  onOpenSettings,
  userEmail,
  userName,
  onUpdateName,
  theme,
  themePresets,
  onSelectTheme,
  language,
  languages,
  onSelectLanguage,
  onSignOut,
  activeView,
  onSelectView,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [addingFolder, setAddingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [modesOpen, setModesOpen] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    if (!openMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [openMobile, onCloseMobile]);

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (!trimmed || !onUpdateName) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      await onUpdateName(trimmed);
      setEditingName(false);
    } catch {
      // Keep editor open if saving failed
    } finally {
      setSavingName(false);
    }
  };

  const handleCommitRename = async (id: number) => {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    await onRenameConversation(id, trimmed);
  };

  const handleAddFolder = () => {
    const trimmed = folderDraft.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setFolderDraft('');
    setAddingFolder(false);
  };

  const pinnedSet = new Set(pinnedIds);
  const searchQuery = search.trim().toLowerCase();

  const filteredConversations = conversations.filter((c) => {
    const matchesProject = activeProjectId === null || c.projectId === activeProjectId;
    if (!matchesProject) return false;

    if (selectedFolderId !== 'all') {
      const assigned = folderMap[String(c.id)] ?? null;
      if (selectedFolderId === 'unfiled' && assigned !== null) return false;
      if (selectedFolderId !== 'unfiled' && assigned !== selectedFolderId) return false;
    }

    if (!searchQuery) return true;
    if (c.title.toLowerCase().includes(searchQuery)) return true;
    const cached = cachedMessages[String(c.id)] ?? [];
    return cached.some((m) => m.content.toLowerCase().includes(searchQuery));
  });

  const pinnedConversations = filteredConversations.filter((c) => pinnedSet.has(c.id));
  const regularConversations = filteredConversations.filter((c) => !pinnedSet.has(c.id));

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const mainNavItems: Array<{
    id: 'chat' | 'tools' | 'planner' | 'utilities';
    label: string;
    icon: typeof MessageSquare;
  }> = [
    { id: 'chat', label: 'AI Chat', icon: MessageSquare },
    { id: 'tools', label: 'Tool Hub', icon: LayoutDashboard },
    { id: 'planner', label: 'Planner', icon: ListChecks },
    { id: 'utilities', label: 'Utilities', icon: Calculator },
  ];

  const smartToolItems: Array<{
    id: 'study' | 'docs' | 'code' | 'career';
    label: string;
    icon: typeof BookOpen;
  }> = [
    { id: 'study', label: 'Study Mode', icon: BookOpen },
    { id: 'docs', label: 'PDF & Docs', icon: FileText },
    { id: 'code', label: 'Code Lab', icon: Code2 },
    { id: 'career', label: 'Career Prep', icon: Briefcase },
  ];

  const renderNavButton = (item: {
    id: 'chat' | 'tools' | 'study' | 'docs' | 'career' | 'planner' | 'code' | 'utilities';
    label: string;
    icon: typeof MessageSquare;
  }) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onSelectView(item.id);
          onCloseMobile();
        }}
        aria-current={isActive ? 'page' : undefined}
        className={`flex w-full min-h-[38px] items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] transition-colors ${
          isActive
            ? 'bg-hover font-medium text-ink'
            : 'text-ink-muted hover:bg-hover/70 hover:text-ink'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-ink' : 'text-ink-subtle'}`} />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const sidebarBody = (
    <div className="flex h-full flex-col bg-subtle border-r border-line text-ink">
      {/* Top: Brand + Collapse (desktop) / Close (mobile) */}
      <div className="flex h-[54px] shrink-0 items-center justify-between px-4 border-b border-line">
        <span className="flex items-center gap-2.5 min-w-0">
          <BrandMark className="h-5 w-5 shrink-0" />
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink whitespace-nowrap shrink-0">
            NEXORA AI
          </span>
        </span>
        <div className="flex items-center gap-1">
          {onToggleCollapseDesktop && (
            <button
              type="button"
              onClick={onToggleCollapseDesktop}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary Action: New Chat */}
      <div className="shrink-0 p-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onSelectView('chat');
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full min-h-[42px] items-center gap-2.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Scrollable Navigation & Chat History */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-4">
        {/* Main Navigation */}
        <nav aria-label="Main navigation" className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-ink-subtle">
            Main
          </div>
          {mainNavItems.map(renderNavButton)}
        </nav>

        {/* Smart Tools */}
        <nav aria-label="Smart tools" className="space-y-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-medium text-ink-subtle">
            Smart Tools
          </div>
          {smartToolItems.map(renderNavButton)}
        </nav>

        {/* Existing Chat Modes (collapsible so history stays immediately visible) */}
        <div className="border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setModesOpen((v) => !v)}
            aria-expanded={modesOpen}
            className="flex w-full min-h-[30px] items-center justify-between px-2.5 text-[11px] font-medium text-ink-subtle hover:text-ink transition-colors"
          >
            <span>Chat modes</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${modesOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {modesOpen && (
            <div className="mt-1 space-y-0.5">
              {modes.map((m) => {
                const isActive = activeView === 'chat' && activeMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectView('chat');
                      onSelectMode(m.id);
                      onCloseMobile();
                    }}
                    className={`flex w-full min-h-[34px] items-center rounded-lg px-2.5 text-left text-xs transition-colors ${
                      isActive
                        ? 'bg-elevated border border-line font-medium text-ink'
                        : 'border border-transparent text-ink-muted hover:bg-hover/70 hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Chat History Header + Search */}
        <div className="border-t border-line pt-3 space-y-2">
          <div className="flex items-center gap-1.5 px-2.5 text-[11px] font-medium text-ink-subtle">
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Chat history</span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats…"
              aria-label="Search previous chats"
              className="w-full min-h-[36px] rounded-lg border border-line bg-elevated pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
          </div>

          {/* Saved Projects & Bookmarks triggers */}
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onOpenProjects();
                onCloseMobile();
              }}
              className="flex w-full min-h-[34px] items-center justify-between rounded-lg px-2.5 text-[13px] text-ink-muted hover:bg-hover/70 hover:text-ink transition-colors"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Folder className="h-4 w-4 shrink-0 text-ink-subtle" />
                <span className="truncate">
                  {activeProject ? activeProject.name : 'Projects'}
                </span>
              </span>
              <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                {projects.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenBookmarks();
                onCloseMobile();
              }}
              className="flex w-full min-h-[34px] items-center justify-between rounded-lg px-2.5 text-[13px] text-ink-muted hover:bg-hover/70 hover:text-ink transition-colors"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Bookmark className="h-4 w-4 shrink-0 text-ink-subtle" />
                <span className="truncate">Bookmarks</span>
              </span>
              <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                {bookmarksCount}
              </span>
            </button>
          </div>
        </div>

        {/* Local Chat Folders */}
        <div>
          <div className="flex items-center justify-between px-2.5 pb-1.5 text-[11px] font-medium text-ink-subtle">
            <span>Folders</span>
            <button
              type="button"
              onClick={() => setAddingFolder((v) => !v)}
              aria-label="Create folder"
              className="flex h-5 w-5 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingFolder && (
            <form
              className="mb-2 flex items-center gap-1 px-1"
              onSubmit={(e) => {
                e.preventDefault();
                handleAddFolder();
              }}
            >
              <input
                type="text"
                value={folderDraft}
                onChange={(e) => setFolderDraft(e.target.value)}
                placeholder="Folder name…"
                maxLength={32}
                autoFocus
                className="min-w-0 flex-1 rounded-md border border-line-strong bg-elevated px-2 py-1 text-xs text-ink focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={!folderDraft.trim()}
                className="min-h-[26px] rounded-md bg-accent px-2 text-[11px] font-medium text-accent-ink disabled:opacity-40"
              >
                Add
              </button>
            </form>
          )}

          {(folders.length > 0 || selectedFolderId !== 'all') && (
            <div className="flex flex-wrap gap-1 px-1">
              <button
                type="button"
                onClick={() => setSelectedFolderId('all')}
                className={`min-h-[26px] rounded-md border px-2 text-[11px] transition-colors ${
                  selectedFolderId === 'all'
                    ? 'border-ink bg-elevated font-medium text-ink'
                    : 'border-line text-ink-muted hover:text-ink'
                }`}
              >
                All
              </button>
              {folders.map((f) => (
                <span key={f.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedFolderId((cur) => (cur === f.id ? 'all' : f.id))
                    }
                    className={`min-h-[26px] rounded-l-md border px-2 text-[11px] transition-colors max-w-[120px] truncate ${
                      selectedFolderId === f.id
                        ? 'border-ink bg-elevated font-medium text-ink'
                        : 'border-line text-ink-muted hover:text-ink'
                    }`}
                  >
                    {f.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedFolderId === f.id) setSelectedFolderId('all');
                      onDeleteFolder(f.id);
                    }}
                    aria-label={`Delete folder ${f.name}`}
                    className="flex h-[26px] w-5 items-center justify-center rounded-r-md border border-l-0 border-line text-ink-subtle hover:bg-hover hover:text-ink"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Chat History (Pinned + Recent) */}
        {(() => {
          const renderItem = (c: Conversation) => {
            const isActive = c.id === activeConversationId;
            const isPinned = pinnedSet.has(c.id);
            const confirming = confirmDeleteId === c.id;
            const isRenaming = renamingId === c.id;
            const menuOpen = menuOpenId === c.id;
            const assignedFolderId = folderMap[String(c.id)] ?? '';

            if (isRenaming) {
              return (
                <li key={c.id} className="px-1">
                  <form
                    className="flex items-center gap-1"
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
                      autoFocus
                      maxLength={120}
                      aria-label="Rename conversation"
                      className="min-w-0 flex-1 rounded-md border border-ink bg-elevated px-2 py-1.5 text-xs text-ink focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save chat title"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancel rename"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-subtle hover:bg-hover"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </li>
              );
            }

            return (
              <li key={c.id} className="space-y-1">
                <div className="group flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      setMenuOpenId(null);
                      onSelectView('chat');
                      onSelectConversation(c.id);
                      onCloseMobile();
                    }}
                    className={`flex min-w-0 flex-1 min-h-[36px] items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                      activeView === 'chat' && isActive
                        ? 'bg-hover font-medium text-ink'
                        : 'text-ink-muted hover:bg-hover/70 hover:text-ink'
                    }`}
                  >
                    {isPinned ? (
                      <Pin className="h-3.5 w-3.5 shrink-0 text-ink" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    )}
                    <span className="truncate">{c.title}</span>
                  </button>

                  {confirming ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDeleteConversation(c.id);
                      }}
                      onBlur={() => setConfirmDeleteId(null)}
                      aria-label={`Confirm delete chat ${c.title}`}
                      className="min-h-[28px] shrink-0 rounded-md bg-accent px-2 text-[11px] font-medium text-accent-ink hover:bg-accent-hover whitespace-nowrap"
                    >
                      Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMenuOpenId((cur) => (cur === c.id ? null : c.id))}
                      aria-label={`Manage chat ${c.title}`}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-opacity ${
                        menuOpen ? 'opacity-100 bg-hover text-ink' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'
                      }`}
                    >
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {menuOpen && (
                  <div className="ml-2 mr-1 flex flex-wrap items-center gap-1 rounded-lg border border-line bg-elevated p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePin(c.id);
                        setMenuOpenId(null);
                      }}
                      className="inline-flex min-h-[26px] items-center gap-1 rounded px-1.5 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Pin className="h-3 w-3" />
                      <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameDraft(c.title);
                        setRenamingId(c.id);
                        setMenuOpenId(null);
                      }}
                      className="inline-flex min-h-[26px] items-center gap-1 rounded px-1.5 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Rename</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(c.id);
                        setMenuOpenId(null);
                      }}
                      className="inline-flex min-h-[26px] items-center gap-1 rounded px-1.5 text-[11px] text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>

                    {folders.length > 0 && (
                      <select
                        value={assignedFolderId}
                        onChange={(e) => {
                          onAssignFolder(c.id, e.target.value || null);
                          setMenuOpenId(null);
                        }}
                        aria-label={`Move ${c.title} to folder`}
                        className="mt-0.5 w-full rounded border border-line bg-subtle px-1.5 py-1 text-[11px] text-ink focus:outline-none"
                      >
                        <option value="">No folder</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            Folder: {f.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </li>
            );
          };

          const groupOrder: Array<'Today' | 'Yesterday' | 'Previous 7 days' | 'Older'> = [
            'Today',
            'Yesterday',
            'Previous 7 days',
            'Older',
          ];
          const grouped: Record<string, Conversation[]> = {
            Today: [],
            Yesterday: [],
            'Previous 7 days': [],
            Older: [],
          };
          for (const conv of regularConversations) {
            const bucket = getDateBucket(conv.updatedAt || conv.createdAt);
            grouped[bucket].push(conv);
          }

          return (
            <div className="space-y-4">
              {pinnedConversations.length > 0 && (
                <div>
                  <div className="px-2.5 pb-1 text-[11px] font-medium text-ink-subtle">
                    Pinned
                  </div>
                  <ul className="space-y-0.5">{pinnedConversations.map(renderItem)}</ul>
                </div>
              )}

              {filteredConversations.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-ink-subtle">
                  {search.trim() || selectedFolderId !== 'all'
                    ? 'No matching chats.'
                    : 'Your conversations will appear here.'}
                </p>
              ) : regularConversations.length === 0 ? (
                <p className="px-2.5 py-1 text-[11px] text-ink-subtle">
                  All matching chats are pinned above.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {activeProject && (
                    <div className="px-2.5 text-[11px] font-medium text-ink-subtle truncate">
                      {activeProject.name}
                    </div>
                  )}
                  {groupOrder.map((label) => {
                    const items = grouped[label];
                    if (items.length === 0) return null;
                    return (
                      <div key={label}>
                        <div className="px-2.5 pb-1 text-[11px] font-medium text-ink-subtle">
                          {label}
                        </div>
                        <ul className="space-y-0.5">{items.map(renderItem)}</ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Bottom Controls */}
      <div className="border-t border-line p-3 space-y-2">
        {/* Language selector (English, Hinglish, Hindi, Marathi, etc.) */}
        <label className="flex items-center justify-between gap-2 px-1.5 py-0.5 text-[11px] text-ink-subtle">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Globe className="h-3.5 w-3.5" />
            <span>Language</span>
          </span>
          <select
            value={language}
            onChange={(e) => onSelectLanguage(e.target.value)}
            aria-label="Global reply and voice language"
            className="max-w-[140px] rounded-md border border-line bg-elevated px-2 py-1 text-[11px] font-medium text-ink focus:border-ink focus:outline-none"
          >
            {languages.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeLabel}
              </option>
            ))}
          </select>
        </label>

        {/* Curated Theme Selector */}
        <div className="px-1">
          <div className="mb-1.5 px-1 text-[11px] font-medium text-ink-subtle">
            Theme
          </div>
          <div className="grid grid-cols-3 gap-1">
            {themePresets.map((preset) => {
              const active = theme === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectTheme(preset.id)}
                  aria-pressed={active}
                  title={`Switch to ${preset.label} theme`}
                  className={`flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border px-1.5 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-ink bg-elevated font-medium text-ink'
                      : 'border-line bg-canvas/60 text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border"
                    style={{
                      backgroundColor: preset.swatch,
                      borderColor: preset.borderSwatch,
                    }}
                  />
                  <span className="truncate leading-none">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="flex w-full min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>Settings</span>
        </button>

        <PWAInstallButton />

        <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 pt-1.5">
          {editingName ? (
            <form
              className="flex min-w-0 flex-1 items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveName();
              }}
            >
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={60}
                autoFocus
                placeholder="Your name"
                aria-label="Edit your display name"
                className="min-w-0 flex-1 rounded-md border border-line-strong bg-elevated px-2 py-1 text-xs text-ink focus:border-ink focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingName || !nameDraft.trim()}
                aria-label="Save name"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setEditingName(false)}
                aria-label="Cancel edit"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-subtle hover:bg-hover"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="truncate text-xs font-medium text-ink">
                    {userName || userEmail}
                  </span>
                  {onUpdateName && (
                    <button
                      type="button"
                      onClick={() => {
                        setNameDraft(userName || '');
                        setEditingName(true);
                      }}
                      aria-label="Edit your name"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </div>
                {userName && (
                  <div className="truncate text-[11px] text-ink-subtle">{userEmail}</div>
                )}
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      {!collapsedDesktop && (
        <aside className="hidden md:block md:w-[264px] md:shrink-0 h-full">
          {sidebarBody}
        </aside>
      )}

      {/* Mobile slide-over drawer */}
      {openMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full w-[280px] max-w-[85vw]">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
