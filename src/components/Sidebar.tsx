import { useState } from 'react';
import {
  Folder,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { AssistantMode, AssistantModeId, Conversation, Project } from '../types.ts';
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
  onSignOut,
}: SidebarProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const filteredConversations = conversations.filter((c) => {
    const matchesProject = activeProjectId === null || c.projectId === activeProjectId;
    const matchesSearch =
      !search.trim() || c.title.toLowerCase().includes(search.trim().toLowerCase());
    return matchesProject && matchesSearch;
  });

  const activeProject = projects.find((p) => p.id === activeProjectId);

  const sidebarBody = (
    <div className="flex h-full flex-col bg-neutral-50 border-r border-neutral-200 text-neutral-900">
      {/* Brand + New chat */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-neutral-200">
        <span className="text-[15px] font-semibold tracking-tight text-neutral-950 whitespace-nowrap shrink-0">
          NEXORA AI
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200/60 md:hidden"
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
          className="flex w-full min-h-[42px] items-center gap-2.5 rounded-lg bg-neutral-900 px-3.5 text-sm font-medium text-white hover:bg-neutral-800 transition-colors"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search previous chats"
            className="w-full min-h-[38px] rounded-lg border border-neutral-200 bg-white pl-8 pr-3 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
          />
        </div>
      </div>

      {/* Scrollable Workspace Sections */}
      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-5">
        {/* Assistants */}
        <div>
          <div className="px-2 pb-1.5 text-xs font-medium text-neutral-500">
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
                      ? 'bg-neutral-200/80 font-medium text-neutral-950'
                      : 'text-neutral-700 hover:bg-neutral-200/50 hover:text-neutral-950'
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
            className="flex w-full min-h-[38px] items-center justify-between rounded-lg px-2.5 text-[13px] text-neutral-700 hover:bg-neutral-200/50 hover:text-neutral-950 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Folder className="h-4 w-4 shrink-0 text-neutral-500" />
              <span className="truncate">
                {activeProject ? `Project: ${activeProject.name}` : 'Projects'}
              </span>
            </span>
            <span className="text-xs text-neutral-400 tabular-nums shrink-0">
              {projects.length}
            </span>
          </button>
        </div>

        {/* Chat History */}
        <div>
          <div className="flex items-center justify-between px-2 pb-1.5 text-xs font-medium text-neutral-500">
            <span>Recent chats</span>
            {activeProject && <span className="truncate max-w-[110px]">{activeProject.name}</span>}
          </div>

          {filteredConversations.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-neutral-400">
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
                          ? 'bg-neutral-200/80 font-medium text-neutral-950'
                          : 'text-neutral-700 hover:bg-neutral-200/50'
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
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
                        className="min-h-[30px] shrink-0 rounded-md bg-neutral-900 px-2 text-[11px] font-medium text-white hover:bg-neutral-800 whitespace-nowrap"
                      >
                        Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        aria-label={`Delete chat ${c.title}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 hover:bg-neutral-200 hover:text-neutral-900 transition-opacity"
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
      <div className="border-t border-neutral-200 p-3 space-y-2">
        <button
          type="button"
          onClick={() => {
            onOpenSettings();
            onCloseMobile();
          }}
          className="flex w-full min-h-[40px] items-center gap-2.5 rounded-lg px-2.5 text-sm text-neutral-700 hover:bg-neutral-200/60 hover:text-neutral-950 transition-colors"
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" />
          <span>Models & preferences</span>
        </button>

        <PWAInstallButton />

        <div className="flex items-center justify-between gap-2 rounded-lg px-2.5 pt-1.5">
          <div className="min-w-0">
            <div className="truncate text-xs font-medium text-neutral-900">
              {userName || userEmail}
            </div>
            {userName && (
              <div className="truncate text-[11px] text-neutral-500">{userEmail}</div>
            )}
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-950 transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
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
