import { useState } from 'react';
import {
  Check,
  Folder,
  History,
  LayoutGrid,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { Conversation, Project } from '../types.ts';
import type { PrimaryArea } from './MobileNav.tsx';
import { BrandMark } from './BrandMark.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SidebarProps {
  collapsedDesktop?: boolean;
  onToggleCollapseDesktop?: () => void;
  activeArea: PrimaryArea;
  onSelectArea: (area: PrimaryArea) => void;
  onNewChat: () => void;
  conversations: Conversation[];
  activeConversationId: number | null;
  onSelectConversation: (id: number) => void;
  pinnedIds: number[];
  projects: Project[];
  activeProjectId: number | null;
  onOpenSettings: () => void;
  userEmail: string;
  userName?: string | null;
  onUpdateName?: (name: string) => Promise<void>;
  onSignOut: () => void;
}

export function Sidebar({
  collapsedDesktop = false,
  onToggleCollapseDesktop,
  activeArea,
  onSelectArea,
  onNewChat,
  conversations,
  activeConversationId,
  onSelectConversation,
  pinnedIds,
  projects,
  activeProjectId,
  onOpenSettings,
  userEmail,
  userName,
  onUpdateName,
  onSignOut,
}: SidebarProps) {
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
      // Keep open if update failed
    } finally {
      setSavingName(false);
    }
  };

  if (collapsedDesktop) return null;

  const pinnedSet = new Set(pinnedIds);
  const scopedConversations =
    activeProjectId === null
      ? conversations
      : conversations.filter((c) => c.projectId === activeProjectId);
  const orderedRecent = [
    ...scopedConversations.filter((c) => pinnedSet.has(c.id)),
    ...scopedConversations.filter((c) => !pinnedSet.has(c.id)),
  ].slice(0, 12);
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const primaryNav: Array<{
    id: PrimaryArea;
    label: string;
    icon: typeof MessageSquare;
  }> = [
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'workspace', label: 'Workspace', icon: Folder },
    { id: 'toolbox', label: 'Toolbox', icon: LayoutGrid },
    { id: 'history', label: 'History', icon: History },
  ];

  return (
    <aside className="hidden md:flex md:w-[252px] md:shrink-0 h-full flex-col border-r border-line bg-subtle text-ink">
      {/* Brand + Collapse */}
      <div className="flex h-[54px] shrink-0 items-center justify-between border-b border-line px-4">
        <span className="flex min-w-0 items-center gap-2.5">
          <BrandMark className="h-5 w-5 shrink-0" />
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-ink whitespace-nowrap">
            NEXORA AI
          </span>
        </span>
        {onToggleCollapseDesktop && (
          <button
            type="button"
            onClick={onToggleCollapseDesktop}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Primary CTA: New chat */}
      <div className="shrink-0 p-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onSelectArea('chat');
            onNewChat();
          }}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-medium text-accent-ink hover:bg-accent-hover transition-colors"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>
      </div>

      {/* Scrollable Area: 4 primary views + Recent chats */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        <nav aria-label="Primary navigation" className="space-y-0.5">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = activeArea === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectArea(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                  active
                    ? 'bg-accent-soft font-medium text-accent'
                    : 'text-ink-muted hover:bg-hover hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={active ? 2.1 : 1.75} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-line pt-3">
          <div className="mb-1.5 flex items-center justify-between px-2.5 text-xs font-medium text-ink-subtle">
            <span className="truncate">
              {activeProject ? activeProject.name : 'Recent'}
            </span>
            {conversations.length > 12 && (
              <button
                type="button"
                onClick={() => onSelectArea('history')}
                className="text-[11px] font-medium text-ink-muted hover:text-accent shrink-0"
              >
                All
              </button>
            )}
          </div>

          {orderedRecent.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-ink-subtle">
              Your recent chats will appear here.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {orderedRecent.map((c) => {
                const isActive = activeArea === 'chat' && c.id === activeConversationId;
                const isPinned = pinnedSet.has(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArea('chat');
                        onSelectConversation(c.id);
                      }}
                      className={`flex min-h-[34px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                        isActive
                          ? 'bg-hover font-medium text-ink'
                          : 'text-ink-muted hover:bg-hover/70 hover:text-ink'
                      }`}
                    >
                      {isPinned ? (
                        <Pin className="h-3.5 w-3.5 shrink-0 text-accent" />
                      ) : (
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                      )}
                      <span className="truncate">{c.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Footer: Settings, Install, Account */}
      <div className="shrink-0 border-t border-line p-3 space-y-1.5">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <Settings className="h-4 w-4 shrink-0 text-ink-subtle" />
          <span>Settings</span>
        </button>

        <PWAInstallButton />

        <div className="flex items-center justify-between gap-2 px-2.5 pt-1.5">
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
                className="min-w-0 flex-1 rounded-md border border-line-strong bg-elevated px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingName || !nameDraft.trim()}
                aria-label="Save name"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink disabled:opacity-50"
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
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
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
                title="Sign out"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
