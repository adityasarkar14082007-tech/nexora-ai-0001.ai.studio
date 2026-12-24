import { useState } from 'react';
import {
  ArrowRight,
  Check,
  FolderPlus,
  ListChecks,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { AssistantMode, AssistantModeId, Conversation, Project } from '../types.ts';

interface WorkspaceHubProps {
  projects: Project[];
  conversations: Conversation[];
  modes: AssistantMode[];
  activeProjectId: number | null;
  onSelectProjectFilter: (projectId: number | null) => void;
  onStartChatInProject: (projectId: number, mode: AssistantModeId) => void;
  onOpenConversation: (conversationId: number) => void;
  onCreateProject: (input: { name: string; description: string; mode: AssistantModeId }) => Promise<void>;
  onUpdateProject: (
    projectId: number,
    input: { name: string; description: string; mode: AssistantModeId },
  ) => Promise<void>;
  onDeleteProject: (projectId: number) => Promise<void>;
  onMoveConversationToProject: (conversationId: number, projectId: number | null) => Promise<void>;
  onOpenPlanner: () => void;
}

export function WorkspaceHub({
  projects,
  conversations,
  modes,
  activeProjectId,
  onSelectProjectFilter,
  onStartChatInProject,
  onOpenConversation,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onMoveConversationToProject,
  onOpenPlanner,
}: WorkspaceHubProps) {
  const [selectedId, setSelectedId] = useState<number | null>(activeProjectId);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<AssistantModeId>('project');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editMode, setEditMode] = useState<AssistantModeId>('project');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const activeWorkspace = projects.find((p) => p.id === selectedId) ?? null;
  const workspaceConversations = activeWorkspace
    ? conversations.filter((c) => c.projectId === activeWorkspace.id)
    : [];
  const otherConversations = activeWorkspace
    ? conversations.filter((c) => c.projectId !== activeWorkspace.id)
    : [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await onCreateProject({ name: trimmed, description: description.trim(), mode });
      setName('');
      setDescription('');
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId === null || !editName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onUpdateProject(editingId, {
        name: editName.trim(),
        description: editDesc.trim(),
        mode: editMode,
      });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update workspace.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Workspace
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Organize related conversations, study tracks, and projects separately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenPlanner}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-line bg-elevated px-3.5 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap"
          >
            <ListChecks className="h-4 w-4 text-ink-muted" />
            <span>Planner &amp; Notes</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating((v) => !v);
              setError(null);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" />
            <span>New workspace</span>
          </button>
        </div>
      </div>

      {creating && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mb-6 space-y-3 rounded-2xl border border-line bg-elevated p-5 nexora-enter"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Create workspace</h2>
            <button
              type="button"
              onClick={() => setCreating(false)}
              aria-label="Cancel creating workspace"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Workspace name (e.g., Operating Systems)"
              maxLength={80}
              required
              autoFocus
              className="min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as AssistantModeId)}
              aria-label="Default focus"
              className="min-h-[42px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {modes.map((m) => (
                <option key={m.id} value={m.id}>
                  Default focus: {m.shortLabel}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description or goal (optional)"
            maxLength={400}
            className="w-full min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
          />
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="min-h-[38px] rounded-lg border border-line px-3.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="min-h-[38px] rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {saving ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      )}

      {activeWorkspace ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-line bg-elevated p-5">
            {editingId === activeWorkspace.id ? (
              <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={80}
                    required
                    aria-label="Workspace name"
                    className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                  <select
                    value={editMode}
                    onChange={(e) => setEditMode(e.target.value as AssistantModeId)}
                    aria-label="Default focus"
                    className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    {modes.map((m) => (
                      <option key={m.id} value={m.id}>
                        Default focus: {m.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  maxLength={400}
                  placeholder="Short description (optional)"
                  aria-label="Workspace description"
                  className="w-full min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
                />
                {error && (
                  <p role="alert" className="text-xs text-danger">
                    {error}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="min-h-[36px] rounded-lg border border-line px-3 text-xs font-medium text-ink-muted hover:bg-hover"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !editName.trim()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{saving ? 'Saving…' : 'Save'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="mb-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors"
                  >
                    ← All workspaces
                  </button>
                  <h2 className="text-lg font-semibold text-ink">{activeWorkspace.name}</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {activeWorkspace.description || 'No description added yet.'}
                  </p>
                  <div className="mt-2 text-xs text-ink-subtle tabular-nums">
                    {workspaceConversations.length}{' '}
                    {workspaceConversations.length === 1 ? 'conversation' : 'conversations'}
                    {' · '}
                    Default focus:{' '}
                    {modes.find((m) => m.id === activeWorkspace.mode)?.shortLabel ?? 'General'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectProjectFilter(activeWorkspace.id);
                      onStartChatInProject(activeWorkspace.id, activeWorkspace.mode);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>New chat here</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditName(activeWorkspace.name);
                      setEditDesc(activeWorkspace.description);
                      setEditMode(activeWorkspace.mode);
                      setEditingId(activeWorkspace.id);
                      setError(null);
                    }}
                    aria-label="Rename workspace"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                  {confirmDeleteId === activeWorkspace.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setSelectedId(null);
                        void onDeleteProject(activeWorkspace.id);
                      }}
                      className="min-h-[38px] rounded-lg bg-danger px-3 text-xs font-medium text-white hover:opacity-90"
                    >
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeWorkspace.id)}
                      aria-label="Delete workspace"
                      className="flex h-[38px] w-[38px] items-center justify-center rounded-lg border border-line bg-canvas text-ink-subtle hover:bg-hover hover:text-danger transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">Conversations in this workspace</h3>
            {workspaceConversations.length === 0 ? (
              <p className="rounded-xl border border-line bg-elevated px-4 py-8 text-center text-sm text-ink-subtle">
                No conversations yet. Start a new chat or move an existing one below.
              </p>
            ) : (
              <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated">
                {workspaceConversations.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onOpenConversation(c.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 text-ink-subtle" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink hover:underline">
                          {c.title}
                        </div>
                        <div className="text-xs text-ink-subtle tabular-nums">
                          {new Date(c.updatedAt || c.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onMoveConversationToProject(c.id, null)}
                      className="min-h-[32px] shrink-0 rounded-lg border border-line px-2.5 text-xs text-ink-muted hover:bg-hover hover:text-ink"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {otherConversations.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-ink">Move a conversation here</h3>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-elevated">
                {otherConversations.slice(0, 8).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="truncate text-sm text-ink-muted">{c.title}</span>
                    <button
                      type="button"
                      onClick={() => void onMoveConversationToProject(c.id, activeWorkspace.id)}
                      className="min-h-[32px] shrink-0 rounded-lg border border-line bg-canvas px-2.5 text-xs font-medium text-ink hover:bg-hover"
                    >
                      Add
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {projects.length === 0 ? (
            <div className="rounded-2xl border border-line bg-elevated px-6 py-12 text-center">
              <p className="text-sm font-medium text-ink">No workspaces yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
                Group conversations for a course, project, or research topic so related work stays easy to find.
              </p>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors"
              >
                <FolderPlus className="h-4 w-4" />
                <span>Create first workspace</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => {
                const count = conversations.filter((c) => c.projectId === p.id).length;
                const isFiltered = activeProjectId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                      isFiltered
                        ? 'border-accent bg-accent-soft/50'
                        : 'border-line bg-elevated hover:border-line-strong'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-sm font-semibold text-ink">{p.name}</h2>
                        <span className="text-xs text-ink-subtle tabular-nums shrink-0">
                          {count} {count === 1 ? 'chat' : 'chats'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted line-clamp-2">
                        {p.description || 'No description added.'}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs text-ink-subtle">
                      <span>{modes.find((m) => m.id === p.mode)?.shortLabel ?? 'General'}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-ink-muted group-hover:text-accent transition-colors">
                        <span>Open</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
