import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Bookmark,
  Calculator,
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Lightbulb,
  MoreHorizontal,
  Palette,
  PanelLeft,
  Plus,
  RotateCcw,
  Settings,
  Square,
  Volume2,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AssistantModeId,
  ChatMessage,
  Conversation,
  ModelsCatalog,
  PendingAttachment,
  Project,
  ResponseMode,
  StudyStats,
  TaskType,
  ToolDefinition,
  ToolId,
  UserPreferences,
} from './types.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useVoiceLanguage } from './hooks/useVoiceLanguage.ts';
import { Sidebar } from './components/Sidebar.tsx';
import { MobileNav, type PrimaryArea } from './components/MobileNav.tsx';
import { Composer } from './components/Composer.tsx';
import { MarkdownContent } from './components/MarkdownContent.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { ModelSettingsModal } from './components/ModelSettingsModal.tsx';
import { BrandMark } from './components/BrandMark.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';

const ToolHub = lazy(() =>
  import('./components/ToolHub.tsx').then((m) => ({ default: m.ToolHub })),
);
const ToolboxHub = lazy(() =>
  import('./components/ToolboxHub.tsx').then((m) => ({ default: m.ToolboxHub })),
);
const WorkspaceHub = lazy(() =>
  import('./components/WorkspaceHub.tsx').then((m) => ({ default: m.WorkspaceHub })),
);
const HistoryView = lazy(() =>
  import('./components/HistoryView.tsx').then((m) => ({ default: m.HistoryView })),
);
const StudyMode = lazy(() =>
  import('./components/StudyMode.tsx').then((m) => ({ default: m.StudyMode })),
);
const DocLab = lazy(() =>
  import('./components/DocLab.tsx').then((m) => ({ default: m.DocLab })),
);
const CareerPrep = lazy(() =>
  import('./components/CareerPrep.tsx').then((m) => ({ default: m.CareerPrep })),
);
const ProductivityHub = lazy(() =>
  import('./components/ProductivityHub.tsx').then((m) => ({ default: m.ProductivityHub })),
);
const CodeLab = lazy(() =>
  import('./components/CodeLab.tsx').then((m) => ({ default: m.CodeLab })),
);
const UtilitiesHub = lazy(() =>
  import('./components/UtilitiesHub.tsx').then((m) => ({ default: m.UtilitiesHub })),
);
const LogoPreviewPage = lazy(() =>
  import('./components/LogoPreviewPage.tsx').then((m) => ({ default: m.LogoPreviewPage })),
);

function WorkspaceFallback() {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center bg-canvas px-6 py-12">
      <span className="text-sm text-ink-subtle">Loading workspace…</span>
    </div>
  );
}
import {
  loadProductivityData,
  saveProductivityKey,
  type LocalReminder,
} from './utils/productivityDb.ts';
import {
  DEFAULT_CHAT_WORKSPACE,
  loadChatWorkspace,
  makeFolderId,
  saveChatWorkspaceKey,
  type BookmarkedAnswer,
  type ChatWorkspaceState,
} from './utils/chatWorkspaceDb.ts';
import {
  downloadMarkdown,
  downloadPlainText,
  exportAnswerToDocx,
  exportAnswerToPdf,
  exportConversationToMarkdown,
  exportConversationToTxt,
} from './utils/exportDocs.ts';
import { resolveDisplayName } from './utils/userName.ts';

const DEFAULT_PREFS: UserPreferences = {
  geminiModel: null,
};

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatModelName(modelId?: string | null): string {
  if (!modelId) return 'Gemini';
  if (modelId === 'gemini-3.5-flash-lite') return 'Gemini 3.5 Flash Lite';
  if (modelId === 'gemini-4-hydrogen') return 'Gemini 4 Hydrogen';
  if (modelId === 'gemini-helium') return 'Gemini Helium';
  if (modelId === 'auto') return 'Auto';
  return 'Gemini';
}

function getContextualActions(
  taskType?: TaskType,
): Array<{ label: string; prompt: string }> {
  switch (taskType) {
    case 'study':
    case 'explanation':
      return [
        { label: 'Explain simply', prompt: 'Explain your previous answer in simpler everyday words.' },
        { label: 'Give an example', prompt: 'Give one clear real-world example illustrating your previous answer.' },
        { label: 'Create quiz', prompt: 'Create 4 short exam-style practice questions with answers based on your previous answer.' },
      ];
    case 'document':
      return [
        { label: 'Create notes', prompt: 'Turn your previous answer into concise revision notes with key takeaways.' },
        { label: 'Shorten', prompt: 'Shorten your previous answer into 5 tight bullet points.' },
        { label: 'Create quiz', prompt: 'Create 4 practice questions based strictly on the document facts above.' },
      ];
    case 'coding':
      return [
        { label: 'Explain simply', prompt: 'Explain the key logic of the previous code simply, step by step.' },
        { label: 'Give an example', prompt: 'Show a clean sample input and expected output for the previous code.' },
        { label: 'Continue', prompt: 'Point out edge cases and suggest improvements for the previous solution.' },
      ];
    case 'research':
    case 'comparison':
      return [
        { label: 'Shorten', prompt: 'Summarize the key takeaway from your previous answer in 4 bullets.' },
        { label: 'Create notes', prompt: 'Convert the main points above into clean structured notes.' },
        { label: 'Continue', prompt: 'What important trade-offs or open questions should I check next?' },
      ];
    case 'writing':
      return [
        { label: 'Shorten', prompt: 'Make the previous draft more concise while keeping the core message.' },
        { label: 'Continue', prompt: 'Refine the tone to sound clearer and more natural.' },
      ];
    case 'planning':
    case 'brainstorming':
      return [
        { label: 'Shorten', prompt: 'Narrow this down to the top 3 highest-impact steps or ideas.' },
        { label: 'Continue', prompt: 'Turn the best option into a concrete step-by-step action checklist.' },
      ];
    default:
      return [
        { label: 'Explain simply', prompt: 'Explain your previous answer in simpler words.' },
        { label: 'Shorten', prompt: 'Summarize your previous answer briefly.' },
        { label: 'Give an example', prompt: 'Give one concrete example of your previous answer.' },
      ];
  }
}

function getDomainLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function SourcesList({ sources }: { sources: string[] }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? sources : sources.slice(0, 3);
  const hiddenCount = sources.length - visible.length;

  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-ink-subtle">
        <span>Sources ({sources.length})</span>
        {sources.length > 3 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-ink-muted hover:text-ink transition-colors"
          >
            {expanded ? 'Show fewer' : `Show ${hiddenCount} more`}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {visible.map((url) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 py-1.5 text-xs text-ink-muted hover:border-line-strong hover:text-ink transition-colors"
          >
            <ExternalLink className="h-3 w-3 shrink-0 text-ink-subtle" />
            <span className="truncate max-w-[200px]">{getDomainLabel(url)}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

function AnswerActions({
  title,
  message,
  isBookmarked,
  onToggleBookmark,
  onRetry,
  showRetry,
  speechSupported,
  speakingId,
  lastSpokenId,
  onSpeak,
  onStop,
}: {
  title: string;
  message: ChatMessage;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onRetry?: () => void;
  showRetry: boolean;
  speechSupported: boolean;
  speakingId: string | null;
  lastSpokenId: string | null;
  onSpeak: (id: string, text: string) => void;
  onStop: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const msgSpeechId = `chat-${message.id}`;
  const isSpeaking = speakingId === msgSpeechId;
  const canReplay = lastSpokenId === msgSpeechId && !isSpeaking;

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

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
    <div className="mt-3 flex flex-wrap items-center gap-0.5">
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>

      {showRetry && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Regenerate</span>
        </button>
      )}

      <button
        type="button"
        onClick={onToggleBookmark}
        aria-pressed={isBookmarked}
        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2 text-xs transition-colors ${
          isBookmarked
            ? 'font-medium text-accent bg-accent-soft'
            : 'text-ink-muted hover:bg-hover hover:text-ink'
        }`}
      >
        <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
        <span>{isBookmarked ? 'Saved' : 'Save'}</span>
      </button>

      {/* Secondary actions grouped cleanly inside overflow menu */}
      <div className="relative" ref={exportRef}>
        <button
          type="button"
          onClick={() => setExportOpen((v) => !v)}
          aria-expanded={exportOpen}
          aria-label="More actions"
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
          <span>More</span>
        </button>

        {exportOpen && (
          <div
            role="menu"
            className="nexora-enter absolute left-0 bottom-full z-20 mb-1.5 min-w-[164px] rounded-xl border border-line bg-elevated p-1 shadow-sm"
          >
            {speechSupported && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  if (isSpeaking) onStop();
                  else onSpeak(msgSpeechId, message.content);
                  setExportOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
              >
                {isSpeaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                <span>{isSpeaking ? 'Stop audio' : canReplay ? 'Replay audio' : 'Listen'}</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                downloadPlainText(title, message.content);
                setExportOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export TXT (.txt)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                downloadMarkdown(title, message.content, message);
                setExportOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Markdown (.md)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void exportAnswerToPdf(title, message.content, message);
                setExportOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Export PDF (.pdf)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void exportAnswerToDocx(title, message.content, message);
                setExportOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Export Word (.docx)</span>
            </button>
          </div>
        )}
      </div>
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
  const {
    language,
    setLanguage,
    currentLanguage,
    languages: voiceLanguages,
    autoSpeak,
    setAutoSpeak,
    speechSupported,
    speakingId,
    lastSpokenId,
    speakText,
    stopSpeech,
  } = useVoiceLanguage();
  const [savedDisplayName, setSavedDisplayName] = useState<string | null>(null);
  const [studyStats, setStudyStats] = useState<StudyStats>({
    streakDays: 0,
    questionsThisWeek: 0,
    totalQuestions: 0,
  });
  const [prefillRequest, setPrefillRequest] = useState<{ text: string; seq: number } | null>(null);

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState<{
    label: string;
    reason: string;
    taskLabel?: string;
  } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [quotaNote, setQuotaNote] = useState<string | null>(null);
  const [lastSubmission, setLastSubmission] = useState<{
    prompt: string;
    attachment: PendingAttachment | null;
  } | null>(null);

  const [responseMode, setResponseMode] = useState<ResponseMode>(() => {
    try {
      const saved = window.localStorage.getItem('nexora-response-mode');
      if (saved === 'quick' || saved === 'detailed' || saved === 'auto') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });
  const [initialToolId, setInitialToolId] = useState<ToolId | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('nexora-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatWorkspace, setChatWorkspace] = useState<ChatWorkspaceState>(DEFAULT_CHAT_WORKSPACE);
  const [activeView, setActiveView] = useState<
    | 'chat'
    | 'workspace'
    | 'toolbox'
    | 'history'
    | 'tools'
    | 'study'
    | 'docs'
    | 'career'
    | 'planner'
    | 'code'
    | 'utilities'
  >('chat');

  const handleChangeResponseMode = (next: ResponseMode) => {
    setResponseMode(next);
    try {
      window.localStorage.setItem('nexora-response-mode', next);
    } catch {
      // Ignore storage errors
    }
  };

  const activeArea: PrimaryArea =
    activeView === 'workspace' || activeView === 'planner'
      ? 'workspace'
      : activeView === 'history'
        ? 'history'
        : activeView === 'toolbox' ||
            activeView === 'tools' ||
            activeView === 'study' ||
            activeView === 'docs' ||
            activeView === 'career' ||
            activeView === 'code' ||
            activeView === 'utilities'
          ? 'toolbox'
          : 'chat';

  const handleSelectArea = (area: PrimaryArea) => {
    setErrorBanner(null);
    if (area === 'toolbox') {
      setInitialToolId(null);
    }
    setActiveView(area);
  };

  const toggleDesktopSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nexora-sidebar-collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleStopGeneration = () => {
    if (!chatAbortRef.current) return;
    chatAbortRef.current.abort();
    chatAbortRef.current = null;
    sendingRef.current = false;
    setSending(false);
    setStreamStatus(null);
  };
  const [guestUtilitiesOpen, setGuestUtilitiesOpen] = useState(false);
  const [logoPreviewOpen, setLogoPreviewOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('preview') === 'logos' || window.location.hash === '#logo-preview';
    } catch {
      return false;
    }
  });

  const openLogoPreview = () => {
    setLogoPreviewOpen(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('preview', 'logos');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors
    }
  };

  const closeLogoPreview = () => {
    setLogoPreviewOpen(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('preview');
      if (url.hash === '#logo-preview') url.hash = '';
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors
    }
  };
  const [toolsCatalog, setToolsCatalog] = useState<ToolDefinition[]>([]);
  const [loadingTools, setLoadingTools] = useState(true);
  const [localReminders, setLocalReminders] = useState<LocalReminder[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const endRef = useRef<HTMLDivElement>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const selectReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      chatAbortRef.current?.abort();
    };
  }, []);

  // Load non-sensitive provider/mode/tools catalog immediately
  useEffect(() => {
    fetch('/api/models')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ModelsCatalog | null) => {
        if (data) setCatalog(data);
      })
      .catch(() => {
        // Handled gracefully when user sends a request
      });

    fetch('/api/tools')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { tools?: ToolDefinition[] } | null) => {
        if (data?.tools) setToolsCatalog(data.tools);
      })
      .catch(() => {
        // Fail silently
      })
      .finally(() => setLoadingTools(false));

    void loadProductivityData().then((pdata) => {
      setLocalReminders(pdata.reminders);
    });

    void loadChatWorkspace().then((ws) => {
      setChatWorkspace(ws);
    });

    const tick = setInterval(() => {
      setNowTick(Date.now());
    }, 20_000);
    return () => clearInterval(tick);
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
        });
      }
      const loadedConvs = data.conversations ?? [];
      setConversations(loadedConvs);
      setChatWorkspace((prev) => {
        if (loadedConvs.length > 0) {
          void saveChatWorkspaceKey('cachedConversations', loadedConvs);
        }
        return { ...prev, cachedConversations: loadedConvs };
      });
      setProjects(data.projects ?? []);
      if (data.stats) {
        setStudyStats(data.stats);
      }
    } catch (err) {
      // Offline fallback: show locally cached conversations from IndexedDB if available
      const cached = await loadChatWorkspace();
      if (cached.cachedConversations.length > 0) {
        setConversations(cached.cachedConversations);
      }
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
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    sendingRef.current = false;
    setSending(false);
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
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    sendingRef.current = false;
    setSending(false);
    setStreamStatus(null);

    const reqId = selectReqIdRef.current + 1;
    selectReqIdRef.current = reqId;
    setActiveConversationId(id);
    setErrorBanner(null);
    setLoadingMessages(true);
    try {
      const conv = conversations.find((c) => c.id === id);
      if (conv) setActiveMode(conv.mode);
      const res = await authFetch(`/api/conversations/${id}/messages`);
      if (selectReqIdRef.current !== reqId) return;
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not load conversation.');
      }
      const data = (await res.json()) as { messages: ChatMessage[] };
      if (selectReqIdRef.current !== reqId) return;
      const msgs = data.messages ?? [];
      setMessages(msgs);
      setChatWorkspace((prev) => {
        const nextCached = { ...prev.cachedMessages, [String(id)]: msgs };
        void saveChatWorkspaceKey('cachedMessages', nextCached);
        return { ...prev, cachedMessages: nextCached };
      });
    } catch (err) {
      if (selectReqIdRef.current !== reqId) return;
      const local = chatWorkspace.cachedMessages[String(id)];
      if (local && local.length > 0) {
        setMessages(local);
      } else {
        setErrorBanner(err instanceof Error ? err.message : 'Could not load conversation.');
      }
    } finally {
      if (selectReqIdRef.current === reqId) {
        setLoadingMessages(false);
      }
    }
  };

  const handleNewChat = () => {
    chatAbortRef.current?.abort();
    chatAbortRef.current = null;
    selectReqIdRef.current += 1;
    sendingRef.current = false;
    setSending(false);
    setStreamStatus(null);
    setLoadingMessages(false);
    setActiveConversationId(null);
    setMessages([]);
    setErrorBanner(null);
    setLastSubmission(null);
  };

  const handleDeleteConversation = async (id: number) => {
    try {
      const res = await authFetch(`/api/conversations/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete chat.');
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        void saveChatWorkspaceKey('cachedConversations', next);
        return next;
      });
      setChatWorkspace((prev) => {
        const nextPins = prev.pinnedIds.filter((pid) => pid !== id);
        const nextFolderMap = { ...prev.folderMap };
        delete nextFolderMap[String(id)];
        const nextCachedMsgs = { ...prev.cachedMessages };
        delete nextCachedMsgs[String(id)];
        void saveChatWorkspaceKey('pinnedIds', nextPins);
        void saveChatWorkspaceKey('folderMap', nextFolderMap);
        void saveChatWorkspaceKey('cachedMessages', nextCachedMsgs);
        return {
          ...prev,
          pinnedIds: nextPins,
          folderMap: nextFolderMap,
          cachedMessages: nextCachedMsgs,
        };
      });
      if (activeConversationId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete chat.');
    }
  };

  const handleRenameConversation = async (id: number, title: string) => {
    setConversations((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, title } : c));
      void saveChatWorkspaceKey('cachedConversations', next);
      return next;
    });
    try {
      const res = await authFetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('Could not save chat title.');
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Renamed locally—sync will retry when online.',
      );
    }
  };

  const handleTogglePin = (id: number) => {
    setChatWorkspace((prev) => {
      const nextPins = prev.pinnedIds.includes(id)
        ? prev.pinnedIds.filter((x) => x !== id)
        : [id, ...prev.pinnedIds];
      void saveChatWorkspaceKey('pinnedIds', nextPins);
      return { ...prev, pinnedIds: nextPins };
    });
  };

  const handleCreateFolder = (name: string) => {
    setChatWorkspace((prev) => {
      const nextFolders = [
        ...prev.folders,
        { id: makeFolderId(), name, createdAt: new Date().toISOString() },
      ];
      void saveChatWorkspaceKey('folders', nextFolders);
      return { ...prev, folders: nextFolders };
    });
  };

  const handleDeleteFolder = (folderId: string) => {
    setChatWorkspace((prev) => {
      const nextFolders = prev.folders.filter((f) => f.id !== folderId);
      const nextMap = { ...prev.folderMap };
      for (const [k, v] of Object.entries(nextMap)) {
        if (v === folderId) delete nextMap[k];
      }
      void saveChatWorkspaceKey('folders', nextFolders);
      void saveChatWorkspaceKey('folderMap', nextMap);
      return { ...prev, folders: nextFolders, folderMap: nextMap };
    });
  };

  const handleAssignFolder = (conversationId: number, folderId: string | null) => {
    setChatWorkspace((prev) => {
      const nextMap = { ...prev.folderMap };
      if (folderId) nextMap[String(conversationId)] = folderId;
      else delete nextMap[String(conversationId)];
      void saveChatWorkspaceKey('folderMap', nextMap);
      return { ...prev, folderMap: nextMap };
    });
  };

  const handleToggleBookmark = (msg: ChatMessage, convTitle: string) => {
    setChatWorkspace((prev) => {
      const exists = prev.bookmarks.some((b) => b.messageId === msg.id);
      const nextBookmarks: BookmarkedAnswer[] = exists
        ? prev.bookmarks.filter((b) => b.messageId !== msg.id)
        : [
            {
              id: `bm_${msg.id}_${Date.now()}`,
              messageId: msg.id,
              conversationId: msg.conversationId > 0 ? msg.conversationId : activeConversationId,
              conversationTitle: convTitle,
              content: msg.content,
              createdAt: new Date().toISOString(),
            },
            ...prev.bookmarks,
          ];
      void saveChatWorkspaceKey('bookmarks', nextBookmarks);
      return { ...prev, bookmarks: nextBookmarks };
    });
  };

  const handleRemoveBookmark = (bookmarkId: string) => {
    setChatWorkspace((prev) => {
      const nextBookmarks = prev.bookmarks.filter((b) => b.id !== bookmarkId);
      void saveChatWorkspaceKey('bookmarks', nextBookmarks);
      return { ...prev, bookmarks: nextBookmarks };
    });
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

  const handleUpdateProject = async (
    projectId: number,
    input: { name: string; description: string; mode: AssistantModeId },
  ) => {
    const res = await authFetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Unable to update workspace.');
    }
    const data = (await res.json()) as { project: Project };
    setProjects((prev) => prev.map((p) => (p.id === projectId ? data.project : p)));
  };

  const handleMoveConversationToProject = async (
    conversationId: number,
    projectId: number | null,
  ) => {
    const res = await authFetch(`/api/conversations/${conversationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ projectId }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorBanner(err.error || 'Could not move conversation.');
      throw new Error(err.error || 'Could not move conversation.');
    }
    setConversations((prev) => {
      const next = prev.map((c) =>
        c.id === conversationId ? { ...c, projectId } : c,
      );
      void saveChatWorkspaceKey('cachedConversations', next);
      return next;
    });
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

  const handleSend = async (
    prompt: string,
    attachment: PendingAttachment | null,
  ): Promise<boolean> => {
    const trimmed = prompt.trim();
    if (!trimmed || sendingRef.current) return false;

    chatAbortRef.current?.abort();
    const controller = new AbortController();
    chatAbortRef.current = controller;
    sendingRef.current = true;

    setErrorBanner(null);
    setSending(true);
    setStreamStatus({ label: 'Auto', reason: 'Choosing the best Gemini model…' });
    setLastSubmission({ prompt: trimmed, attachment });

    const tempUserId = -Date.now();
    const tempAssistantId = tempUserId - 1;
    const targetConversationId = activeConversationId;
    const optimisticUser: ChatMessage = {
      id: tempUserId,
      conversationId: targetConversationId ?? 0,
      role: 'user',
      content: trimmed,
      attachmentName: attachment?.name ?? null,
      attachmentType: attachment?.mimeType ?? null,
      attachmentSize: attachment?.size ?? null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    const payload = JSON.stringify({
      conversationId: targetConversationId,
      projectId: activeProjectId,
      mode: activeMode,
      prompt: trimmed,
      attachment,
      geminiModel: preferences.geminiModel ?? 'auto',
      responseLanguage: language,
      responseMode,
    });

    try {
      const res = await authFetch('/api/chat/stream', {
        method: 'POST',
        body: payload,
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setMessages((prev) =>
          prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId),
        );
        setErrorBanner(
          errData.error || 'Request failed. Please wait a moment and try again.',
        );
        return false;
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let receivedDone = false;
        let failedInStream = false;

        let activeModelId = '';
        let activeTaskType: TaskType | undefined;
        let activeTaskLabel: string | undefined;
        let activeResponseMode: ResponseMode | undefined = responseMode;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventName = 'message';
            let dataRaw = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataRaw += line.slice(5).trim();
              }
            }
            if (!dataRaw) continue;

            let eventData: Record<string, unknown>;
            try {
              eventData = JSON.parse(dataRaw) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventName === 'route') {
              activeModelId = String(eventData['modelId'] ?? '');
              activeTaskType =
                typeof eventData['taskType'] === 'string'
                  ? (eventData['taskType'] as TaskType)
                  : activeTaskType;
              activeTaskLabel =
                typeof eventData['taskLabel'] === 'string'
                  ? eventData['taskLabel']
                  : activeTaskLabel;
              activeResponseMode =
                eventData['responseMode'] === 'auto' ||
                eventData['responseMode'] === 'quick' ||
                eventData['responseMode'] === 'detailed'
                  ? eventData['responseMode']
                  : activeResponseMode;
              setStreamStatus({
                label: String(eventData['label'] ?? 'Gemini'),
                reason: String(eventData['reason'] ?? ''),
                taskLabel: activeTaskLabel,
              });
            } else if (eventName === 'delta') {
              const text = typeof eventData['text'] === 'string' ? eventData['text'] : '';
              if (text) {
                streamedText += text;
                const snapshot = streamedText;
                const metaModel = activeModelId || undefined;
                const metaTaskType = activeTaskType;
                const metaTaskLabel = activeTaskLabel;
                const metaResponseMode = activeResponseMode;
                setMessages((prev) => {
                  const exists = prev.some((m) => m.id === tempAssistantId);
                  if (!exists) {
                    return [
                      ...prev,
                      {
                        id: tempAssistantId,
                        conversationId: targetConversationId ?? 0,
                        role: 'assistant',
                        content: snapshot,
                        synthesisMeta: {
                          managerProvider: 'gemini',
                          managerModel: metaModel,
                          taskType: metaTaskType,
                          taskLabel: metaTaskLabel,
                          responseMode: metaResponseMode,
                        },
                        createdAt: new Date().toISOString(),
                      },
                    ];
                  }
                  return prev.map((m) =>
                    m.id === tempAssistantId
                      ? {
                          ...m,
                          content: snapshot,
                          synthesisMeta: {
                            managerProvider: 'gemini',
                            managerModel: metaModel,
                            taskType: metaTaskType,
                            taskLabel: metaTaskLabel,
                            responseMode: metaResponseMode,
                          },
                        }
                      : m,
                  );
                });
              }
            } else if (eventName === 'reset') {
              streamedText = '';
              setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
            } else if (eventName === 'done') {
              receivedDone = true;
              const conv = eventData['conversation'] as Conversation | undefined;
              const userMsg = eventData['userMessage'] as ChatMessage | undefined;
              const assistantMsg = eventData['assistantMessage'] as ChatMessage | undefined;
              const quota = eventData['quota'] as
                | { remainingHour: number; limitHour: number }
                | undefined;

              if (conv) {
                setActiveConversationId(conv.id);
                setConversations((prev) => {
                  const rest = prev.filter((c) => c.id !== conv.id);
                  const nextConvs = [conv, ...rest];
                  void saveChatWorkspaceKey('cachedConversations', nextConvs);
                  return nextConvs;
                });
              }
              if (userMsg && assistantMsg) {
                const resolvedConvId = conv?.id ?? targetConversationId;
                setMessages((prev) => [
                  ...prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId),
                  userMsg,
                  assistantMsg,
                ]);
                if (resolvedConvId) {
                  setChatWorkspace((wsPrev) => {
                    const prevCached = wsPrev.cachedMessages[String(resolvedConvId)] ?? [];
                    const merged = [
                      ...prevCached.filter((m) => m.id !== userMsg.id && m.id !== assistantMsg.id),
                      userMsg,
                      assistantMsg,
                    ];
                    const nextCached = {
                      ...wsPrev.cachedMessages,
                      [String(resolvedConvId)]: merged,
                    };
                    void saveChatWorkspaceKey('cachedMessages', nextCached);
                    return { ...wsPrev, cachedMessages: nextCached };
                  });
                }
                setStudyStats((prev) => ({
                  streakDays: Math.max(prev.streakDays, 1),
                  questionsThisWeek: prev.questionsThisWeek + 1,
                  totalQuestions: prev.totalQuestions + 1,
                }));
                if (autoSpeak && speechSupported) {
                  speakText(`chat-${assistantMsg.id}`, assistantMsg.content, language);
                }
              }
              if (quota) {
                setQuotaNote(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
              }
            } else if (eventName === 'error') {
              failedInStream = true;
              const errMsg =
                typeof eventData['error'] === 'string'
                  ? eventData['error']
                  : 'Request failed. Please retry.';
              setMessages((prev) =>
                prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId),
              );
              setErrorBanner(errMsg);
            }
          }
        }

        if (!receivedDone && streamedText && !failedInStream) {
          // Stream ended unexpectedly without done event — keep visible text
          setErrorBanner('Connection ended early. Tap Retry if the answer looks incomplete.');
        }
        return !failedInStream;
      }

      // Fallback non-streaming response handling
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        conversation?: Conversation;
        userMessage?: ChatMessage;
        assistantMessage?: ChatMessage;
        quota?: { remainingHour: number; limitHour: number };
      };

      if (data.conversation) {
        setActiveConversationId(data.conversation.id);
        setConversations((prev) => {
          const rest = prev.filter((c) => c.id !== data.conversation!.id);
          return [data.conversation!, ...rest];
        });
      }

      if (data.userMessage && data.assistantMessage) {
        const resolvedConvId = data.conversation?.id ?? targetConversationId;
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId),
          data.userMessage!,
          data.assistantMessage!,
        ]);
        if (resolvedConvId) {
          setChatWorkspace((wsPrev) => {
            const prevCached = wsPrev.cachedMessages[String(resolvedConvId)] ?? [];
            const merged = [
              ...prevCached.filter(
                (m) => m.id !== data.userMessage!.id && m.id !== data.assistantMessage!.id,
              ),
              data.userMessage!,
              data.assistantMessage!,
            ];
            const nextCached = {
              ...wsPrev.cachedMessages,
              [String(resolvedConvId)]: merged,
            };
            void saveChatWorkspaceKey('cachedMessages', nextCached);
            return { ...wsPrev, cachedMessages: nextCached };
          });
        }
        setStudyStats((prev) => ({
          streakDays: Math.max(prev.streakDays, 1),
          questionsThisWeek: prev.questionsThisWeek + 1,
          totalQuestions: prev.totalQuestions + 1,
        }));
      }

      if (data.quota) {
        setQuotaNote(`${data.quota.remainingHour}/${data.quota.limitHour} hourly requests left`);
      }
      return true;
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return true;
      setMessages((prev) =>
        prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId),
      );
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Network error. Check your connection and retry.',
      );
      return false;
    } finally {
      if (chatAbortRef.current === controller) {
        chatAbortRef.current = null;
        sendingRef.current = false;
        setSending(false);
        setStreamStatus(null);
      }
    }
  };

  const handleRetryLast = () => {
    if (!lastSubmission || sending) return;
    void handleSend(lastSubmission.prompt, lastSubmission.attachment);
  };

  const modes = catalog?.modes ?? [
    {
      id: 'general' as const,
      label: 'General Workspace',
      shortLabel: 'General',
      description: 'Clear, structured answers for study, writing, and everyday work.',
      placeholder: 'Ask anything, draft a note, or attach a file…',
      starterPrompts: [
        'Compare SQL vs NoSQL databases for a campus event management app',
        'Explain how transformers differ from RNNs in plain language',
        'Outline a 4-week study plan for Operating Systems finals',
      ],
    },
  ];
  const currentMode = modes.find((m) => m.id === activeMode) ?? modes[0];
  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  const activeModelId = preferences.geminiModel ?? catalog?.gemini.defaultModel ?? 'auto';
  const activeModelLabel =
    activeModelId === 'auto'
      ? 'Auto · Gemini'
      : catalog?.gemini.models.find((m) => m.id === activeModelId)?.label ??
        formatModelName(activeModelId);

  const activeThemeLabel =
    themePresets.find((t) => t.id === theme)?.label ?? 'Paper';

  if (logoPreviewOpen) {
    return (
      <Suspense fallback={<WorkspaceFallback />}>
        <LogoPreviewPage onBack={closeLogoPreview} />
      </Suspense>
    );
  }

  if (!authReady) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-canvas">
        <BrandMark className="h-9 w-9" />
        <span className="text-sm text-ink-subtle">Loading NEXORA AI…</span>
      </div>
    );
  }

  // Signed-out entry screen — respects active theme (with direct access to free offline Utilities)
  if (!user) {
    if (guestUtilitiesOpen) {
      return (
        <div className="flex h-full flex-col bg-canvas text-ink">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setGuestUtilitiesOpen(false)}
                className="text-sm font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 hover:opacity-80"
              >
                NEXORA AI
              </button>
              <span className="hidden text-xs text-ink-subtle sm:inline">
                Free Offline Utilities
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGuestUtilitiesOpen(false)}
                className="hidden sm:flex h-9 items-center rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap"
              >
                Home
              </button>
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
                onClick={() => void handleSignIn()}
                disabled={signingIn}
                className="min-h-[36px] rounded-lg bg-accent px-3.5 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                {signingIn ? 'Signing in…' : 'Sign in'}
              </button>
            </div>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="guest-utilities" label="Utilities">
              <Suspense fallback={<WorkspaceFallback />}>
                <UtilitiesHub />
              </Suspense>
            </ErrorBoundary>
          </main>
          <OfflineIndicator />
        </div>
      );
    }

    return (
      <div className="flex min-h-full flex-col bg-canvas text-ink">
        <header className="flex h-14 items-center justify-between border-b border-line px-5 sm:px-8">
          <span className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <BrandMark className="h-6 w-6 shrink-0" />
            <span className="text-[15px] font-semibold tracking-tight text-ink">
              NEXORA AI
            </span>
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={openLogoPreview}
              className="flex h-9 items-center rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Logo preview
            </button>
            <button
              type="button"
              onClick={() => setGuestUtilitiesOpen(true)}
              className="hidden sm:flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-3 text-xs font-medium text-ink hover:bg-hover transition-colors whitespace-nowrap shrink-0"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Utilities</span>
            </button>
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

        <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-6 py-14 text-center">
          <BrandMark className="mb-7 h-12 w-12" />
          <h1
            className="text-3xl font-semibold tracking-tight text-ink sm:text-[2.4rem] sm:leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            What can I help you with?
          </h1>
          <p className="mt-3.5 max-w-md text-[15px] leading-relaxed text-ink-muted">
            Ask anything, explore tools, or start a new conversation. A calm, focused workspace
            for study and everyday work.
          </p>

          <div className="mt-8 flex w-full max-w-xs flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="min-h-[46px] w-full rounded-lg bg-accent px-6 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {signingIn ? 'Opening Google Sign-In…' : 'Continue with Google'}
            </button>
            <button
              type="button"
              onClick={() => setGuestUtilitiesOpen(true)}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-line bg-elevated px-5 text-xs font-medium text-ink hover:bg-hover transition-colors"
            >
              <Calculator className="h-3.5 w-3.5 text-ink-muted" />
              <span>Use free everyday utilities (no sign-in)</span>
            </button>
            {authError && <p className="text-xs text-ink-muted">{authError}</p>}
          </div>

          <div className="mt-14 grid w-full grid-cols-1 gap-6 border-t border-line pt-8 text-left sm:grid-cols-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                01
              </div>
              <div className="mt-1.5 text-sm font-semibold text-ink">Direct Gemini</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Fast, focused responses with document, image, and text understanding built in.
              </p>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                02
              </div>
              <div className="mt-1.5 text-sm font-semibold text-ink">Notebook-ready prose</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Clean, human-readable writing and step-by-step math ready to copy or publish.
              </p>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-subtle">
                03
              </div>
              <div className="mt-1.5 text-sm font-semibold text-ink">Built for discipline</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                Saved projects, Markdown/PDF/DOCX export, and four calm reading themes.
              </p>
            </div>
          </div>
        </main>

        <footer className="border-t border-line px-6 py-4 text-center text-xs text-ink-subtle">
          NEXORA AI · Focused workspace for study and work
        </footer>
        <OfflineIndicator />
      </div>
    );
  }

  const displayName = resolveDisplayName(savedDisplayName, user.displayName, user.email);

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas text-ink pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
      <Sidebar
        collapsedDesktop={sidebarCollapsed}
        onToggleCollapseDesktop={toggleDesktopSidebar}
        activeArea={activeArea}
        onSelectArea={handleSelectArea}
        onNewChat={handleNewChat}
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        pinnedIds={chatWorkspace.pinnedIds}
        projects={projects}
        activeProjectId={activeProjectId}
        onOpenSettings={() => setSettingsOpen(true)}
        userEmail={user.email ?? 'Signed-in user'}
        userName={displayName || null}
        onUpdateName={handleUpdateName}
        onSignOut={() => void handleSignOut()}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-canvas">
        {/* Compact sticky top header */}
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas px-3 pt-safe sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="hidden md:flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-hover hover:text-ink transition-colors"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            )}
            {(activeView === 'tools' ||
              activeView === 'study' ||
              activeView === 'docs' ||
              activeView === 'career' ||
              activeView === 'code' ||
              activeView === 'utilities') && (
              <button
                type="button"
                onClick={() => {
                  setInitialToolId(null);
                  setActiveView('toolbox');
                }}
                aria-label="Back to Toolbox"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Toolbox</span>
              </button>
            )}
            {activeView === 'planner' && (
              <button
                type="button"
                onClick={() => setActiveView('workspace')}
                aria-label="Back to Workspace"
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Workspace</span>
              </button>
            )}
            <span className="md:hidden shrink-0">
              <BrandMark className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">
                {activeView === 'workspace'
                  ? 'Workspace'
                  : activeView === 'toolbox'
                    ? 'Toolbox'
                    : activeView === 'history'
                      ? 'History'
                      : activeView === 'tools'
                        ? 'AI Tools'
                        : activeView === 'study'
                          ? 'Study Mode'
                          : activeView === 'docs'
                            ? 'PDF & Docs'
                            : activeView === 'career'
                              ? 'Career Prep'
                              : activeView === 'planner'
                                ? 'Planner & Notes'
                                : activeView === 'code'
                                  ? 'Code Lab'
                                  : activeView === 'utilities'
                                    ? 'Everyday Utilities'
                                    : activeConversation?.title || 'NEXORA AI'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {activeView === 'chat' && (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="New chat"
                title="New chat"
                className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted hover:bg-hover hover:text-ink transition-colors"
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
            {activeView === 'chat' && messages.length > 0 && (
              <div className="hidden sm:flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    exportConversationToTxt(
                      activeConversation?.title || currentMode.label,
                      messages,
                    )
                  }
                  title="Export conversation as TXT"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportConversationToMarkdown(
                      activeConversation?.title || currentMode.label,
                      messages,
                    )
                  }
                  title="Export conversation as Markdown"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>MD</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={openLogoPreview}
              className="flex h-9 items-center rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              Logo preview
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${activeThemeLabel}. Tap to change theme.`}
              className="hidden sm:flex h-9 items-center gap-1.5 rounded-lg border border-line bg-elevated px-2.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              <Palette className="h-3.5 w-3.5" />
              <span>{activeThemeLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              className="flex h-9 w-9 sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-line bg-elevated sm:px-2.5 text-xs font-medium text-ink-muted hover:bg-hover hover:text-ink transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </header>

        {/* Quiet global in-app reminder banner when any local reminder is due */}
        {(() => {
          const due = localReminders.filter(
            (r) => !r.dismissed && new Date(r.dueAt).getTime() <= nowTick,
          );
          if (due.length === 0) return null;
          const first = due[0]!;
          return (
            <div
              role="status"
              className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line-strong bg-subtle px-4 py-2 text-xs text-ink sm:px-6"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Bell className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span className="truncate font-medium">
                  Reminder: {first.title}
                  {due.length > 1 ? ` (+${due.length - 1} more)` : ''}
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveView('planner')}
                  className="text-ink-muted underline underline-offset-2 hover:text-ink whitespace-nowrap"
                >
                  Open Planner
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = localReminders.map((r) =>
                      r.id === first.id ? { ...r, dismissed: true } : r,
                    );
                    setLocalReminders(next);
                    void saveProductivityKey('reminders', next);
                  }}
                  className="min-h-[26px] rounded border border-line-strong bg-elevated px-2 font-medium text-ink hover:bg-hover whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            </div>
          );
        })()}

        {activeView === 'workspace' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="workspace" label="Workspace">
              <Suspense fallback={<WorkspaceFallback />}>
                <WorkspaceHub
                  projects={projects}
                  conversations={conversations}
                  modes={modes}
                  activeProjectId={activeProjectId}
                  onSelectProjectFilter={setActiveProjectId}
                  onStartChatInProject={(projectId, mode) => {
                    setActiveProjectId(projectId);
                    setActiveMode(mode);
                    handleNewChat();
                    setActiveView('chat');
                  }}
                  onOpenConversation={(id) => {
                    setActiveView('chat');
                    void handleSelectConversation(id);
                  }}
                  onCreateProject={handleCreateProject}
                  onUpdateProject={handleUpdateProject}
                  onDeleteProject={handleDeleteProject}
                  onMoveConversationToProject={handleMoveConversationToProject}
                  onOpenPlanner={() => setActiveView('planner')}
                />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'toolbox' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="toolbox" label="Toolbox">
              <Suspense fallback={<WorkspaceFallback />}>
                <ToolboxHub
                  tools={toolsCatalog}
                  onOpenTool={(toolId) => {
                    setInitialToolId(toolId);
                    setActiveView('tools');
                  }}
                  onOpenView={(view) => setActiveView(view)}
                  onStartResearchChat={() => {
                    setActiveMode('research');
                    handleChangeResponseMode('detailed');
                    handleNewChat();
                    setActiveView('chat');
                  }}
                />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'history' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="history" label="History">
              <Suspense fallback={<WorkspaceFallback />}>
                <HistoryView
                  conversations={conversations}
                  projects={projects}
                  cachedMessages={chatWorkspace.cachedMessages}
                  pinnedIds={chatWorkspace.pinnedIds}
                  folders={chatWorkspace.folders}
                  folderMap={chatWorkspace.folderMap}
                  bookmarks={chatWorkspace.bookmarks}
                  onOpenConversation={(id) => {
                    setActiveView('chat');
                    void handleSelectConversation(id);
                  }}
                  onRenameConversation={handleRenameConversation}
                  onDeleteConversation={handleDeleteConversation}
                  onTogglePin={handleTogglePin}
                  onCreateFolder={handleCreateFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onAssignFolder={handleAssignFolder}
                  onMoveConversationToProject={handleMoveConversationToProject}
                  onRemoveBookmark={handleRemoveBookmark}
                />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'tools' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="tools" label="AI Tools">
              <Suspense fallback={<WorkspaceFallback />}>
                <ToolHub
                  tools={toolsCatalog}
                  loadingTools={loadingTools}
                  initialToolId={initialToolId}
                  onBackToToolbox={() => {
                    setInitialToolId(null);
                    setActiveView('toolbox');
                  }}
                  onQuotaUpdate={setQuotaNote}
                />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'study' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="study" label="Study Mode">
              <Suspense fallback={<WorkspaceFallback />}>
                <StudyMode responseLanguage={language} onQuotaUpdate={setQuotaNote} />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'docs' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="docs" label="PDF & Docs">
              <Suspense fallback={<WorkspaceFallback />}>
                <DocLab responseLanguage={language} onQuotaUpdate={setQuotaNote} />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'career' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="career" label="Career Prep">
              <Suspense fallback={<WorkspaceFallback />}>
                <CareerPrep
                  defaultName={displayName}
                  defaultEmail={user.email ?? ''}
                  onQuotaUpdate={setQuotaNote}
                />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'planner' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="planner" label="Planner">
              <Suspense fallback={<WorkspaceFallback />}>
                <ProductivityHub onRemindersUpdated={setLocalReminders} />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'code' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="code" label="Code Lab">
              <Suspense fallback={<WorkspaceFallback />}>
                <CodeLab responseLanguage={language} onQuotaUpdate={setQuotaNote} />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : activeView === 'utilities' ? (
          <main className="min-h-0 flex-1 overflow-y-auto">
            <ErrorBoundary resetKey="utilities" label="Utilities">
              <Suspense fallback={<WorkspaceFallback />}>
                <UtilitiesHub />
              </Suspense>
            </ErrorBoundary>
          </main>
        ) : (
        <>
        {/* Scrollable Message Canvas */}
        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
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
              <div className="nexora-enter mx-auto flex min-h-[52vh] max-w-xl flex-col items-center justify-center py-8 text-center">
                <BrandMark className="mb-5 h-10 w-10" />
                <h1
                  className="text-2xl font-semibold tracking-tight text-ink sm:text-[2rem] sm:leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  What would you like to work on?
                </h1>
                <p className="mt-2 text-xs text-ink-subtle">
                  {activeModelId === 'auto'
                    ? 'Auto · adapts depth and routing to each question'
                    : `${activeModelLabel} · ${responseMode === 'quick' ? 'Quick' : responseMode === 'detailed' ? 'Detailed' : 'Auto'} mode`}
                </p>

                {/* 4 starting shortcuts (no starter prompt cards) */}
                <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                  {[
                    {
                      id: 'study',
                      label: 'Study',
                      icon: BookOpen,
                      active: activeMode === 'assignment',
                      onClick: () => {
                        setActiveMode('assignment');
                        handleChangeResponseMode('auto');
                      },
                    },
                    {
                      id: 'research',
                      label: 'Research',
                      icon: Compass,
                      active: activeMode === 'research',
                      onClick: () => {
                        setActiveMode('research');
                        handleChangeResponseMode('detailed');
                      },
                    },
                    {
                      id: 'documents',
                      label: 'Documents',
                      icon: FileText,
                      active: false,
                      onClick: () => setActiveView('docs'),
                    },
                    {
                      id: 'brainstorm',
                      label: 'Brainstorm',
                      icon: Lightbulb,
                      active: false,
                      onClick: () => {
                        setActiveMode('general');
                        handleChangeResponseMode('auto');
                      },
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.onClick}
                        className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          item.active
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-line bg-elevated text-ink-muted hover:border-line-strong hover:text-ink'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {conversations.length > 0 && (
                  <div className="mt-10 w-full max-w-md border-t border-line pt-5 text-left">
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-ink-subtle">
                      <span>Recent conversations</span>
                      <button
                        type="button"
                        onClick={() => setActiveView('history')}
                        className="text-ink-muted hover:text-accent transition-colors"
                      >
                        View all
                      </button>
                    </div>
                    <ul className="divide-y divide-line">
                      {conversations.slice(0, 4).map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => void handleSelectConversation(c.id)}
                            className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm text-ink-muted hover:text-ink transition-colors"
                          >
                            <span className="truncate">{c.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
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

                  const safeSources = (msg.synthesisMeta?.sources ?? []).filter(isSafeUrl);
                  const modelDisplay = formatModelName(msg.synthesisMeta?.managerModel);
                  const taskLabel = msg.synthesisMeta?.taskLabel;
                  const taskType = msg.synthesisMeta?.taskType;
                  const isStreamingMsg = msg.id < 0;

                  return (
                    <article key={msg.id} className="border-b border-line pb-7 last:border-b-0">
                      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-subtle">
                        <span className="font-semibold tracking-tight text-ink">NEXORA AI</span>
                        {taskLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-accent font-medium">{taskLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{modelDisplay}</span>
                        {msg.synthesisMeta?.note && !isStreamingMsg && (
                          <>
                            <span aria-hidden="true" className="hidden sm:inline">·</span>
                            <span className="hidden sm:inline">{msg.synthesisMeta.note}</span>
                          </>
                        )}
                      </div>

                      <MarkdownContent content={msg.content} />

                      {safeSources.length > 0 && <SourcesList sources={safeSources} />}

                      {taskType === 'research' && safeSources.length === 0 && !isStreamingMsg && (
                        <p className="mt-3 text-xs text-ink-subtle">
                          Based on model knowledge — paste a source URL to ground against a webpage.
                        </p>
                      )}

                      {!isStreamingMsg && (
                        <>
                          <AnswerActions
                            title={activeConversation?.title || 'NEXORA Note'}
                            message={msg}
                            isBookmarked={chatWorkspace.bookmarks.some(
                              (b) => b.messageId === msg.id,
                            )}
                            onToggleBookmark={() =>
                              handleToggleBookmark(
                                msg,
                                activeConversation?.title || currentMode.label,
                              )
                            }
                            showRetry={isLastAssistant && Boolean(lastSubmission) && !sending}
                            onRetry={handleRetryLast}
                            speechSupported={speechSupported}
                            speakingId={speakingId}
                            lastSpokenId={lastSpokenId}
                            onSpeak={(id, text) => speakText(id, text, language)}
                            onStop={stopSpeech}
                          />

                          {isLastAssistant && !sending && (
                            <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-1">
                              {getContextualActions(taskType).map((action) => (
                                <button
                                  key={action.label}
                                  type="button"
                                  onClick={() => void handleSend(action.prompt, null)}
                                  className="min-h-[32px] rounded-lg border border-line bg-elevated px-2.5 text-xs text-ink-muted hover:border-line-strong hover:text-ink transition-colors whitespace-nowrap"
                                >
                                  {action.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  );
                })}

                {sending && !messages.some((m) => m.id < 0 && m.role === 'assistant') && (
                  <div className="pt-2 text-sm text-ink-muted nexora-enter" role="status" aria-live="polite">
                    <span className="font-medium text-ink">
                      {streamStatus?.taskLabel || streamStatus?.label || 'Preparing response'}
                    </span>
                    <span className="mx-2 text-ink-subtle" aria-hidden="true">·</span>
                    <span>{streamStatus?.reason || 'Generating answer…'}</span>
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
          responseMode={responseMode}
          onChangeResponseMode={handleChangeResponseMode}
          disabled={false}
          loading={sending}
          onSend={handleSend}
          onStop={handleStopGeneration}
          quotaNote={quotaNote}
          prefillRequest={prefillRequest}
          language={language}
          languages={voiceLanguages}
          speechLang={currentLanguage.speechLang}
          onChangeLanguage={setLanguage}
          autoSpeak={autoSpeak}
          onToggleAutoSpeak={() => setAutoSpeak(!autoSpeak)}
          speechSupported={speechSupported}
        />
        </>
        )}
      </div>

      <ModelSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        catalog={catalog}
        preferences={preferences}
        theme={theme}
        themePresets={themePresets}
        onSelectTheme={setTheme}
        language={language}
        languages={voiceLanguages}
        onSelectLanguage={setLanguage}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={() => setAutoSpeak(!autoSpeak)}
        speechSupported={speechSupported}
        onSave={handleSavePreferences}
      />

      <MobileNav activeArea={activeArea} onSelectArea={handleSelectArea} />

      <OfflineIndicator />
    </div>
  );
}
