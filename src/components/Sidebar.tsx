import { useState } from 'react';
import {
  Check,
  Folder,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { AssistantMode, AssistantModeId, Conversation, Project, ThemeId } from '../types.ts';
import type { ThemePreset } from '../hooks/useTheme.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SidebarProps {
  openMobile: boolean;
  onCloseMobile: () => void;
  modes: AssistantMode[];
  activeMode: AssistantModeId;
  onSelectMode: (mode: AssistantModeId) => void;
  conversations: Conversation[];
  activeConversationId: number | null;
  onSelectConversation: (id: number) => void;
  onNewChat: () => void;
  onDeleteConversation: (id: number) => void;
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
  onSignOut: () => void;
}

export function Sidebar({
  openMobile,
  onCloseMobile,
  modes,
  activeMode,
  onSelectMode,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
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
  onSignOut,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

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

  const filteredConversations = conversations.filter((c) => {
    const matchesProject = activeProjectId === null || c.projectId === activeProjectId;
    const matchesSearch =
      !search.trim() || c.title.toLowerCase().includes(search.trim().toLowerCase());
    return matchesProject && matchesSearch;
  });

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const sidebarBody = (
    <div className="flex h-full flex-col bg-subtle border-r border-line text-ink">
      {/* Brand + New chat */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-line">
        <span className="text-[15px] font-semibold tracking-tight text-ink whitespace-nowrap shrink-0">
          NEXORA AI
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover md:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full min-h-[42px] items-center gap-2.5 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search previous chats"
            className="w-full min-h-[38px] rounded-lg border border-line bg-elevated pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Workspace Sections */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-5">
        {/* Assistants */}
        <div>
          <div className="px-2 pb-1.5 text-xs font-medium text-ink-subtle">
            Assistants
          </div>
          <div className="space-y-0.5">
            {modes.map((m) => {
              const isActive = activeMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMode(m.id);
                    onCloseMobile();
                  }}
                  className={`flex w-full min-h-[36px] items-center justify-between rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                    isActive
                      ? 'bg-hover font-medium text-ink'
                      : 'text-ink-muted hover:bg-hover/70 hover:text-ink'
                  }`}
                >
                  <span className="truncate">{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Saved Projects trigger */}
        <div>
          <button
            type="button"
            onClick={() => {
              onOpenProjects();
              onCloseMobile();
            }}
            className="flex w-full min-h-[38px] items-center justify-between rounded-lg px-2.5 text-[13px] text-ink-muted hover:bg-hover/70 hover:text-ink transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Folder className="h-4 w-4 shrink-0 text-ink-subtle" />
              <span className="truncate">
                {activeProject ? `Project: ${activeProject.name}` : 'Projects'}
              </span>
            </span>
            <span className="text-xs text-ink-subtle tabular-nums shrink-0">
              {projects.length}
            </span>
          </button>
        </div>

        {/* Chat History */}
        <div>
          <div className="flex items-center justify-between px-2 pb-1.5 text-xs font-medium text-ink-subtle">
            <span>Recent chats</span>
            {activeProject && <span className="truncate max-w-[110px]">{activeProject.name}</span>}
          </div>

          {filteredConversations.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-ink-subtle">
              {search.trim() ? 'No matching chats.' : 'Your conversations will appear here.'}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {filteredConversations.map((c) => {
                const isActive = c.id === activeConversationId;
                const confirming = confirmDeleteId === c.id;
                return (
                  <li key={c.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onSelectConversation(c.id);
                        onCloseMobile();
                      }}
                      className={`flex min-w-0 flex-1 min-h-[38px] items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                        isActive
                          ? 'bg-hover font-medium text-ink'
                          : 'text-ink-muted hover:bg-hover/70 hover:text-ink'
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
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
                        className="min-h-[30px] shrink-0 rounded-md bg-accent px-2 text-[11px] font-medium text-accent-ink hover:bg-accent-hover whitespace-nowrap"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        aria-label={`Delete chat ${c.title}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-subtle opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:bg-hover hover:text-ink transition-opacity"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="border-t border-line p-3 space-y-2">
        {/* Curated Theme Selector */}
        <div className="px-1">
          <div className="mb-1.5 px-1 text-[11px] font-medium text-ink-subtle">
            Theme
          </div>
          <div className="grid grid-cols-4 gap-1">
            {themePresets.map((preset) => {
              const active = theme === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectTheme(preset.id)}
                  aria-pressed={active}
                  title={`Switch to ${preset.label} theme`}
                  className={`flex min-h-[34px] flex-col items-center justify-center gap-1 rounded-md border px-1 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-ink bg-elevated font-medium text-ink'
                      : 'border-line bg-canvas/60 text-ink-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border"
                    style={{
                      backgroundColor: preset.swatch,
                      borderColor: preset.borderSwatch,
                    }}
                  />
                  <span className="truncate max-w-full leading-none">{preset.label}</span>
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
          className="flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 text-sm text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span>Models & preferences</span>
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
      <aside className="hidden md:block md:w-[264px] md:shrink-0 h-full">
        {sidebarBody}
      </aside>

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
