import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Check,
  Copy,
  Download,
  FileText,
  Menu,
  Palette,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AssistantModeId,
  ChatMessage,
  Conversation,
  ModelsCatalog,
  PendingAttachment,
  Project,
  StudyStats,
  UserPreferences,
} from './types.ts';
import { useTheme } from './hooks/useTheme.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { Composer } from './components/Composer.tsx';
import { MarkdownContent } from './components/MarkdownContent.tsx';
import { ContributionsDrawer } from './components/ContributionsDrawer.tsx';
import { ModelSettingsModal } from './components/ModelSettingsModal.tsx';
import { ProjectsModal } from './components/ProjectsModal.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
} from './utils/exportDocs.ts';
import { resolveDisplayName } from './utils/userName.ts';

const DEFAULT_PREFS: UserPreferences = {
  geminiModel: null,
  groqModel: null,
  openrouterModelA: null,
  openrouterModelB: null,
  managerPreference: 'auto',
};

const QUICK_STUDY_TOOLS: Array<{ label: string; prompt: string }> = [
  {
    label: 'ELI5',
    prompt: 'Explain this in very simple everyday words like I am a beginner: ',
  },
  {
    label: 'Quiz Me',
    prompt: 'Create 5 short exam-style practice questions with answers about: ',
  },
  {
    label: 'Flashcards',
    prompt: 'Make short question-and-answer study flashcards for: ',
  },
  {
    label: 'Short Notes',
    prompt: 'Write clean one-page revision notes I can copy into my notebook for: ',
  },
];

function AnswerActions({
  title,
  message,
  onRetry,
  showRetry,
}: {
  title: string;
  message: ChatMessage;
  onRetry?: () => void;
  showRetry: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>

      <button
        type="button"
        onClick={() => downloadMarkdown(title, message.content, message)}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Markdown</span>
      </button>

      <button
        type="button"
        onClick={() => exportAnswerToPdf(title, message.content, message)}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
      >
        <FileText className="h-3.5 w-3.5" />
        <span>PDF</span>
      </button>

      <button
        type="button"
        onClick={() => void exportAnswerToDocx(title, message.content, message)}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
      >
        <FileText className="h-3.5 w-3.5" />
        <span>DOCX</span>
      </button>

      {showRetry && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [catalog, setCatalog] = useState<ModelsCatalog | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [projects, setProjects] = useState<Project[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [activeMode, setActiveMode] = useState<AssistantModeId>('general');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const { theme, setTheme, cycleTheme, presets: themePresets } = useTheme();
  const [savedDisplayName, setSavedDisplayName] = useState<string | null>(null);
  const [studyStats, setStudyStats] = useState<StudyStats>({
    streakDays: 0,
    questionsThisWeek: 0,
    totalQuestions: 0,
  });
  const [prefillRequest, setPrefillRequest] = useState<{ text: string; seq: number } | null>(null);

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [quotaNote, setQuotaNote] = useState<string | null>(null);
  const [lastSubmission, setLastSubmission] = useState<{
    prompt: string;
    attachment: PendingAttachment | null;
  } | null>(null);

  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);

  // Load non-sensitive provider/mode catalog immediately
  useEffect(() => {
    fetch('/api/models')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ModelsCatalog | null) => {
        if (data) setCatalog(data);
      })
      .catch(() => {
        // Handled gracefully when user sends a request
      });
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const loadWorkspace = useCallback(async () => {
    try {
      const res = await authFetch('/api/workspace');
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Unable to load workspace.');
      }
      const data = (await res.json()) as {
        user?: { displayName?: string | null };
        preferences?: UserPreferences;
        conversations?: Conversation[];
        projects?: Project[];
        stats?: StudyStats;
      };

      if (data.user) {
        setSavedDisplayName(data.user.displayName ?? null);
      }
      if (data.preferences) {
        setPreferences({
          geminiModel: data.preferences.geminiModel ?? null,
          groqModel: data.preferences.groqModel ?? null,
          openrouterModelA: data.preferences.openrouterModelA ?? null,
          openrouterModelB: data.preferences.openrouterModelB ?? null,
          managerPreference: data.preferences.managerPreference ?? 'auto',
        });
      }
      setConversations(data.conversations ?? []);
      setProjects(data.projects ?? []);
      if (data.stats) {
        setStudyStats(data.stats);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to load workspace.');
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadWorkspace();
    } else {
      setConversations([]);
      setProjects([]);
      setMessages([]);
      setActiveConversationId(null);
      setPreferences(DEFAULT_PREFS);
      setSavedDisplayName(null);
      setStudyStats({ streakDays: 0, questionsThisWeek: 0, totalQuestions: 0 });
    }
  }, [user, loadWorkspace]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messages.length, sending]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch {
      setAuthError('Google sign-in was cancelled or blocked. Please try again.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setErrorBanner(null);
    setQuotaNote(null);
  };

  const handleUpdateName = async (nextName: string) => {
    const res = await authFetch('/api/me/profile', {
      method: 'PUT',
      body: JSON.stringify({ displayName: nextName }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorBanner(err.error || 'Could not update your name.');
      throw new Error(err.error || 'Could not update your name.');
    }
    const data = (await res.json()) as { user?: { displayName?: string | null } };
    setSavedDisplayName(data.user?.displayName ?? nextName);
    setErrorBanner(null);
  };

  const handleSelectConversation = async (id: number) => {
    setActiveConversationId(id);
    setErrorBanner(null);
    setLoadingMessages(true);
    try {
      const conv = conversations.find((c) => c.id === id);
      if (conv) setActiveMode(conv.mode);
      const res = await authFetch(`/api/conversations/${id}/messages`);
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not load conversation.');
      }
      const data = (await res.json()) as { messages: ChatMessage[] };
      setMessages(data.messages ?? []);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not load conversation.');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setErrorBanner(null);
    setLastSubmission(null);
  };

  const handleDeleteConversation = async (id: number) => {
    try {
      const res = await authFetch(`/api/conversations/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete chat.');
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete chat.');
    }
  };

  const handleSavePreferences = async (next: UserPreferences) => {
    const res = await authFetch('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Unable to save model preferences.');
    }
    setPreferences(next);
  };

  const handleCreateProject = async (input: {
    name: string;
    description: string;
    mode: AssistantModeId;
  }) => {
    const res = await authFetch('/api/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Unable to create project.');
    }
    const data = (await res.json()) as { project: Project };
    setProjects((prev) => [data.project, ...prev]);
    setActiveProjectId(data.project.id);
    setActiveMode(data.project.mode);
  };

  const handleDeleteProject = async (projectId: number) => {
    try {
      const res = await authFetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Unable to delete project.');
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProjectId === projectId) setActiveProjectId(null);
      setConversations((prev) =>
        prev.map((c) => (c.projectId === projectId ? { ...c, projectId: null } : c)),
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to delete project.');
    }
  };

  const handleSend = async (prompt: string, attachment: PendingAttachment | null) => {
    setErrorBanner(null);
    setSending(true);
    setLastSubmission({ prompt, attachment });

    const tempUserId = -Date.now();
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      conversationId: activeConversationId ?? 0,
      role: 'user',
      content: prompt,
      attachmentName: attachment?.name ?? null,
      attachmentType: attachment?.mimeType ?? null,
      attachmentSize: attachment?.size ?? null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await authFetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConversationId,
          projectId: activeProjectId,
          mode: activeMode,
          prompt,
          attachment,
          geminiModel: preferences.geminiModel,
          groqModel: preferences.groqModel,
          openrouterModelA: preferences.openrouterModelA,
          openrouterModelB: preferences.openrouterModelB,
          managerPreference: preferences.managerPreference,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        conversation?: Conversation;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        quota?: { remainingHour: number; limitHour: number };
      };

      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
        setErrorBanner(
          data.error || 'Request failed. Please wait a moment and try again.',
        );
        return;
      }

      if (data.conversation) {
        setActiveConversationId(data.conversation.id);
        setConversations((prev) => {
          const rest = prev.filter((c) => c.id !== data.conversation!.id);
          return [data.conversation!, ...rest];
        });
      }

      if (data.userMessage && data.assistantMessage) {
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserId),
          data.userMessage!,
          data.assistantMessage!,
        ]);
        setStudyStats((prev) => ({
          streakDays: Math.max(prev.streakDays, 1),
          questionsThisWeek: prev.questionsThisWeek + 1,
          totalQuestions: prev.totalQuestions + 1,
        }));
      }

      if (data.quota) {
        setQuotaNote(`${data.quota.remainingHour}/${data.quota.limitHour} hourly requests left`);
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Network error. Check your connection and retry.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleRetryLast = () => {
    if (!lastSubmission || sending) return;
    void handleSend(lastSubmission.prompt, lastSubmission.attachment);
  };

  const modes = catalog?.modes ?? [
    {
      id: 'general' as const,
      label: 'General Synthesis',
      shortLabel: 'General',
      description: 'Ask any question across four AI models for one balanced answer.',
      placeholder: 'Ask anything — NEXORA sends it to 4 models and combines the best answer…',
      starterPrompts: [
        'Compare SQL vs NoSQL databases for a campus event management app',
        'Explain how transformers differ from RNNs in plain language',
        'Outline a 4-week study plan for Operating Systems finals',
      ],
    },
  ];
  const currentMode = modes.find((m) => m.id === activeMode) ?? modes[0];
  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  const connectedCount = catalog
    ? [
        catalog.providers.gemini.configured,
        catalog.providers.groq.configured,
        catalog.providers.openrouter.configured,
      ].filter(Boolean).length
    : 0;

  const activeThemeLabel =
    themePresets.find((t) => t.id === theme)?.label ?? 'Paper';

  if (!authReady) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas">
        <span className="text-sm text-ink-subtle">Loading NEXORA AI…</span>
      </div>
    );
  }

  // Signed-out entry screen — respects active theme
  if (!user) {
    return (
      <div className="flex min-h-full flex-col bg-canvas text-ink">
        <header className="flex h-14 items-center justify-between border-b border-line px-5 sm:px-8">
          <span className="text-base font-semibold tracking-tight text-ink whitespace-nowrap shrink-0">
            NEXORA AI
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${activeThemeLabel}. Tap to change theme.`}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{activeThemeLabel}</span>
            </button>
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="min-h-[38px] rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Signing in…' : 'Sign in'}
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <img
            src="/icon.svg"
            alt="NEXORA AI mark"
            className="mb-8 h-14 w-14 rounded-xl"
          />
          <h1
            className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            One question. Four AI models. One better answer.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink-muted">
            NEXORA AI sends your prompt simultaneously to Google Gemini, GroqCloud, and two free
            OpenRouter models, compares disagreements, highlights uncertainty, and synthesizes one
            clear response for studying and work.
          </p>

          <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="min-h-[48px] w-full rounded-lg bg-accent px-6 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}
            </button>
            {authError && <p className="text-xs text-ink-muted">{authError}</p>}
          </div>

          <div className="mt-12 grid w-full grid-cols-1 gap-6 border-t border-line pt-8 text-left sm:grid-cols-3">
            <div>
              <div className="text-sm font-semibold text-ink">Multi-model synthesis</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Inspect disagreements, unsupported claims, and each model&apos;s raw contribution.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">Built for coursework</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                PDF uploads, study shortcuts, saved projects, and clean PDF or DOCX export.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">Free-tier safeguarded</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Private per-user history with rate limits and four calm reading themes.
              </p>
            </div>
          </div>
        </main>

        <footer className="border-t border-line px-6 py-4 text-center text-xs text-ink-subtle">
          NEXORA AI · Installable on Android, iOS, and desktop
        </footer>
        <OfflineIndicator />
      </div>
    );
  }

  const displayName = resolveDisplayName(savedDisplayName, user.displayName, user.email);

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas text-ink">
      <Sidebar
        openMobile={sidebarOpenMobile}
        onCloseMobile={() => setSidebarOpenMobile(false)}
        modes={modes}
        activeMode={activeMode}
        onSelectMode={(m) => {
          setActiveMode(m);
          setErrorBanner(null);
        }}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        onNewChat={handleNewChat}
        onDeleteConversation={(id) => void handleDeleteConversation(id)}
        projects={projects}
        activeProjectId={activeProjectId}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        userEmail={user.email ?? 'Signed-in user'}
        userName={displayName || null}
        onUpdateName={handleUpdateName}
        theme={theme}
        themePresets={themePresets}
        onSelectTheme={setTheme}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-canvas">
        {/* Compact sticky top header (52px — well within 15% mobile cap) */}
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-line bg-canvas px-3 pt-safe sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">
                {activeConversation?.title || currentMode.label}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {catalog && (
              <span className="hidden text-xs text-ink-subtle lg:inline tabular-nums">
                {connectedCount}/3 providers ready
              </span>
            )}
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${activeThemeLabel}. Tap to change theme.`}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{activeThemeLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Configure models"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Models</span>
            </button>
          </div>
        </header>

        {/* Scrollable Message Canvas */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-3xl">
            {errorBanner && (
              <div
                role="alert"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-strong bg-subtle px-4 py-3 text-sm text-ink"
              >
                <span className="min-w-0 flex-1">{errorBanner}</span>
                {lastSubmission && !sending && (
                  <button
                    type="button"
                    onClick={handleRetryLast}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-line-strong bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                )}
              </div>
            )}

            {loadingMessages ? (
              <div className="space-y-4 py-8">
                <div className="h-4 w-1/3 rounded bg-subtle" />
                <div className="h-20 w-full rounded-lg bg-subtle" />
                <div className="h-4 w-2/3 rounded bg-subtle" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[52vh] flex-col items-center justify-center py-8 text-center">
                <h1
                  className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  {displayName ? `Hello, ${displayName}` : currentMode.label}
                </h1>
                {displayName && (
                  <div className="mt-1.5 text-sm font-medium text-ink-muted">
                    {currentMode.label}
                  </div>
                )}
                <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-subtle">
                  {currentMode.description}
                </p>

                {studyStats.totalQuestions > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-ink-subtle tabular-nums">
                    {studyStats.streakDays > 0 && (
                      <>
                        <span>
                          {studyStats.streakDays}-day streak
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>
                      {studyStats.questionsThisWeek}{' '}
                      {studyStats.questionsThisWeek === 1 ? 'question' : 'questions'} this week
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {conversations.length}{' '}
                      {conversations.length === 1 ? 'chat' : 'chats'} saved
                    </span>
                  </div>
                )}

                {/* One-tap student study shortcuts */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                  {QUICK_STUDY_TOOLS.map((tool) => (
                    <button
                      key={tool.label}
                      type="button"
                      onClick={() =>
                        setPrefillRequest({ text: tool.prompt, seq: Date.now() })
                      }
                      className="min-h-[36px] rounded-lg border border-line bg-subtle px-3.5 text-xs font-medium text-ink hover:border-line-strong hover:bg-hover transition-colors whitespace-nowrap shrink-0"
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>

                <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-2.5 sm:grid-cols-3 text-left">
                  {currentMode.starterPrompts.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSend(starter, null)}
                      disabled={sending}
                      className="rounded-xl border border-line bg-elevated p-3.5 text-left text-xs leading-relaxed text-ink-muted hover:border-line-strong hover:bg-hover hover:text-ink transition-colors"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastAssistant =
                    !isUser && idx === messages.length - 1;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-user px-4 py-3 text-[15px] leading-relaxed text-ink sm:max-w-[75%]">
                          {msg.attachmentName && (
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-ink-subtle">
                              <FileText className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{msg.attachmentName}</span>
                            </div>
                          )}
                          <div className="whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <article key={msg.id} className="border-b border-line pb-6 last:border-b-0">
                      <div className="mb-2.5 flex items-center gap-2 text-xs text-ink-subtle">
                        <span className="font-semibold text-ink">NEXORA AI</span>
                        {msg.synthesisMeta && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {msg.synthesisMeta.succeededCount}/{msg.synthesisMeta.totalCount} models synthesized
                            </span>
                          </>
                        )}
                      </div>

                      <MarkdownContent content={msg.content} />

                      <AnswerActions
                        title={activeConversation?.title || 'NEXORA Answer'}
                        message={msg}
                        showRetry={isLastAssistant && Boolean(lastSubmission) && !sending}
                        onRetry={handleRetryLast}
                      />

                      <ContributionsDrawer
                        contributions={msg.modelContributions}
                        synthesisMeta={msg.synthesisMeta}
                      />
                    </article>
                  );
                })}

                {sending && (
                  <div className="rounded-xl border border-line bg-subtle p-4 text-sm text-ink-muted">
                    <div className="font-medium text-ink">
                      Getting answers from 4 AI models and combining the clearest one…
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-subtle">
                      <span>Google Gemini</span>
                      <span aria-hidden="true">·</span>
                      <span>GroqCloud</span>
                      <span aria-hidden="true">·</span>
                      <span>OpenRouter Free A</span>
                      <span aria-hidden="true">·</span>
                      <span>OpenRouter Free B</span>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>
        </main>

        <Composer
          placeholder={currentMode.placeholder}
          mode={activeMode}
          disabled={false}
          loading={sending}
          onSend={handleSend}
          quotaNote={quotaNote}
          prefillRequest={prefillRequest}
        />
      </div>

      <ModelSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        catalog={catalog}
        preferences={preferences}
        onSave={handleSavePreferences}
      />

      <ProjectsModal
        open={projectsOpen}
        onClose={() => setProjectsOpen(false)}
        projects={projects}
        modes={modes}
        activeProjectId={activeProjectId}
        onSelectProject={setActiveProjectId}
        onCreateProject={handleCreateProject}
        onDeleteProject={handleDeleteProject}
      />

      <OfflineIndicator />
    </div>
  );
}
