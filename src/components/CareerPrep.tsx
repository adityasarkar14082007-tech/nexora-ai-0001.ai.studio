import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { MarkdownContent } from './MarkdownContent.tsx';
import { parseDocumentFile } from '../utils/docParser.ts';
import {
  downloadMarkdown,
  exportAnswerToDocx,
  exportAnswerToPdf,
  exportResumeToPdf,
} from '../utils/exportDocs.ts';

type CareerTabId =
  | 'jd_match'
  | 'resume'
  | 'cover_letter'
  | 'email'
  | 'interview_qs'
  | 'mock_interview'
  | 'jd_summary'
  | 'skill_gap';

interface ResumeMatchResult {
  summary: string;
  matchLabel: 'Strong match' | 'Moderate match' | 'Early match';
  matchedSkills: string[];
  missingSkills: string[];
  keywordGaps: string[];
  honestImprovements: string[];
  nextSteps: string[];
}

interface MockMessage {
  id: number;
  role: 'interviewer' | 'candidate';
  content: string;
}

interface CareerPrepProps {
  defaultName?: string;
  defaultEmail?: string;
  onQuotaUpdate?: (note: string) => void;
}

const CAREER_TABS: Array<{ id: CareerTabId; label: string; subtitle: string }> = [
  {
    id: 'jd_match',
    label: 'Resume vs. JD',
    subtitle: 'Compare your resume against any job description to spot missing skills and keywords—without inventing qualifications.',
  },
  {
    id: 'resume',
    label: 'Resume Builder',
    subtitle: 'Build a clean, ATS-friendly resume and download it as a print-ready PDF.',
  },
  {
    id: 'cover_letter',
    label: 'Cover Letter',
    subtitle: 'Draft a sincere, role-specific cover letter grounded only in your real background.',
  },
  {
    id: 'email',
    label: 'Pro Email',
    subtitle: 'Write clear follow-ups, cold outreach, referrals, or application emails.',
  },
  {
    id: 'interview_qs',
    label: 'Interview Qs',
    subtitle: 'Generate role-specific interview questions with tips and answer outlines.',
  },
  {
    id: 'mock_interview',
    label: 'Mock Interview',
    subtitle: 'Practice one question at a time with instant honest feedback after every answer.',
  },
  {
    id: 'jd_summary',
    label: 'JD Summary',
    subtitle: 'Decode long job postings into must-haves, responsibilities, and keywords.',
  },
  {
    id: 'skill_gap',
    label: 'Skill Gaps',
    subtitle: 'Find what to learn next with a realistic preparation roadmap.',
  },
];

export function CareerPrep({ defaultName = '', defaultEmail = '', onQuotaUpdate }: CareerPrepProps) {
  const [activeTab, setActiveTab] = useState<CareerTabId>('jd_match');

  // Shared streaming state
  const [outputs, setOutputs] = useState<
    Record<string, { content: string; modelLabel?: string; error?: string }>
  >({});
  const [runningTab, setRunningTab] = useState<CareerTabId | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [editingResume, setEditingResume] = useState(false);

  // Form states
  const [matchResume, setMatchResume] = useState('');
  const [matchJd, setMatchJd] = useState('');
  const [matchResult, setMatchResult] = useState<ResumeMatchResult | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);
  const matchFileRef = useRef<HTMLInputElement>(null);

  const [resumeName, setResumeName] = useState(defaultName);
  const [resumeContact, setResumeContact] = useState(defaultEmail);
  const [resumeRole, setResumeRole] = useState('');
  const [resumeBackground, setResumeBackground] = useState('');
  const [resumeSkills, setResumeSkills] = useState('');
  const [resumeFormat, setResumeFormat] = useState('full');

  const [coverRole, setCoverRole] = useState('');
  const [coverCompany, setCoverCompany] = useState('');
  const [coverTone, setCoverTone] = useState('confident and sincere');
  const [coverBackground, setCoverBackground] = useState('');
  const [coverJd, setCoverJd] = useState('');

  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailPurpose, setEmailPurpose] = useState('');
  const [emailTone, setEmailTone] = useState('professional');
  const [emailLength, setEmailLength] = useState('medium');

  const [iqRole, setIqRole] = useState('');
  const [iqLevel, setIqLevel] = useState('entry-level');
  const [iqType, setIqType] = useState('mixed');
  const [iqJd, setIqJd] = useState('');

  const [jdText, setJdText] = useState('');

  const [gapRole, setGapRole] = useState('');
  const [gapSkills, setGapSkills] = useState('');
  const [gapTimeframe, setGapTimeframe] = useState('4 weeks');

  // Mock Interview state
  const [mockRole, setMockRole] = useState('');
  const [mockLevel, setMockLevel] = useState<'student' | 'entry' | 'mid' | 'senior'>('entry');
  const [mockFocus, setMockFocus] = useState<'mixed' | 'behavioral' | 'technical'>('mixed');
  const [mockMessages, setMockMessages] = useState<MockMessage[]>([]);
  const [mockAnswer, setMockAnswer] = useState('');
  const [mockLoading, setMockLoading] = useState(false);
  const [mockError, setMockError] = useState<string | null>(null);
  const mockEndRef = useRef<HTMLDivElement>(null);

  const abortRef = useRef<AbortController | null>(null);
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!resumeName && defaultName) setResumeName(defaultName);
  }, [defaultName, resumeName]);

  useEffect(() => {
    if (!resumeContact && defaultEmail) setResumeContact(defaultEmail);
  }, [defaultEmail, resumeContact]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'mock_interview') {
      mockEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [mockMessages.length, mockLoading, activeTab]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (key: string, text: string) => {
    if (!speechSupported) return;
    if (speakingKey === key) {
      window.speechSynthesis.cancel();
      setSpeakingKey(null);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const plain = text
        .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
        .replace(/[#*_`>~]/g, '');
      const u = new SpeechSynthesisUtterance(plain);
      u.onend = () => setSpeakingKey(null);
      u.onerror = () => setSpeakingKey(null);
      setSpeakingKey(key);
      window.speechSynthesis.speak(u);
    } catch {
      setSpeakingKey(null);
    }
  };

  const runStreamEndpoint = async (
    tabKey: CareerTabId,
    endpoint: string,
    body: Record<string, unknown>,
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunningTab(tabKey);
    if (tabKey === 'resume') setEditingResume(false);
    setOutputs((prev) => ({
      ...prev,
      [tabKey]: { content: '', modelLabel: 'Choosing best model…' },
    }));

    try {
      const res = await authFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setOutputs((prev) => ({
          ...prev,
          [tabKey]: { content: '', error: err.error || 'Request failed.' },
        }));
        return;
      }
      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let label = 'Gemini';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let eventName = 'message';
          let dataRaw = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'route') {
            label = String(payload['label'] ?? 'Gemini');
            setOutputs((prev) => ({ ...prev, [tabKey]: { content: text, modelLabel: label } }));
          } else if (eventName === 'delta') {
            const delta = typeof payload['text'] === 'string' ? payload['text'] : '';
            if (delta) {
              text += delta;
              const snap = text;
              setOutputs((prev) => ({ ...prev, [tabKey]: { content: snap, modelLabel: label } }));
            }
          } else if (eventName === 'reset') {
            text = '';
            setOutputs((prev) => ({ ...prev, [tabKey]: { content: '', modelLabel: label } }));
          } else if (eventName === 'done') {
            const finalContent = typeof payload['content'] === 'string' ? payload['content'] : text;
            const modelLabel = typeof payload['modelLabel'] === 'string' ? payload['modelLabel'] : label;
            const quota = payload['quota'] as { remainingHour: number; limitHour: number } | undefined;
            setOutputs((prev) => ({ ...prev, [tabKey]: { content: finalContent, modelLabel } }));
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
            }
          } else if (eventName === 'error') {
            setOutputs((prev) => ({
              ...prev,
              [tabKey]: { content: text, error: String(payload['error'] ?? 'Generation failed.') },
            }));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setOutputs((prev) => ({
        ...prev,
        [tabKey]: { content: '', error: err instanceof Error ? err.message : 'Network error.' },
      }));
    } finally {
      if (abortRef.current === controller) {
        setRunningTab(null);
      }
    }
  };

  const handleUploadResumeForMatch = async (file: File) => {
    setUploadingResume(true);
    setMatchError(null);
    try {
      const parsed = await parseDocumentFile(file);
      const combined = parsed.pages.map((p) => p.text).join('\n\n').trim();
      setMatchResume(combined.slice(0, 22000));
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Could not read resume file.');
    } finally {
      setUploadingResume(false);
    }
  };

  const handleCompareMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (matchResume.trim().length < 20 || matchJd.trim().length < 20) {
      setMatchError('Please paste (or upload) your resume and paste the job description.');
      return;
    }
    setMatchLoading(true);
    setMatchError(null);
    setMatchResult(null);
    try {
      const res = await authFetch('/api/career/match', {
        method: 'POST',
        body: JSON.stringify({
          resumeText: matchResume.trim(),
          jobDescription: matchJd.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        result?: ResumeMatchResult;
        quota?: { remainingHour: number; limitHour: number };
      };
      if (!res.ok || !data.result) {
        setMatchError(data.error || 'Could not compare resume with job description.');
        return;
      }
      setMatchResult(data.result);
      if (data.quota && onQuotaUpdate) {
        onQuotaUpdate(`${data.quota.remainingHour}/${data.quota.limitHour} hourly requests left`);
      }
    } catch {
      setMatchError('Network error while analyzing match.');
    } finally {
      setMatchLoading(false);
    }
  };

  const sendMockTurn = async (candidateAnswer?: string) => {
    if (!mockRole.trim()) {
      setMockError('Please enter a target job role first.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setMockError(null);
    setMockLoading(true);

    const nextHistory = candidateAnswer
      ? [
          ...mockMessages,
          { id: Date.now(), role: 'candidate' as const, content: candidateAnswer.trim() },
        ]
      : [];

    if (candidateAnswer) {
      setMockMessages(nextHistory);
      setMockAnswer('');
    } else {
      setMockMessages([]);
    }

    const tempId = Date.now() + 1;

    try {
      const res = await authFetch('/api/career/mock', {
        method: 'POST',
        body: JSON.stringify({
          role: mockRole.trim(),
          level: mockLevel,
          focus: mockFocus,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setMockError(err.error || 'Could not reach the mock interviewer.');
        return;
      }
      if (!res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          let eventName = 'message';
          let dataRaw = '';
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataRaw) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'delta') {
            const delta = typeof payload['text'] === 'string' ? payload['text'] : '';
            if (delta) {
              text += delta;
              const snap = text;
              setMockMessages((prev) => {
                const exists = prev.some((m) => m.id === tempId);
                if (!exists) {
                  return [...prev, { id: tempId, role: 'interviewer', content: snap }];
                }
                return prev.map((m) => (m.id === tempId ? { ...m, content: snap } : m));
              });
            }
          } else if (eventName === 'reset') {
            text = '';
            setMockMessages((prev) => prev.filter((m) => m.id !== tempId));
          } else if (eventName === 'done') {
            const finalContent = typeof payload['content'] === 'string' ? payload['content'] : text;
            const quota = payload['quota'] as { remainingHour: number; limitHour: number } | undefined;
            setMockMessages((prev) => {
              const exists = prev.some((m) => m.id === tempId);
              if (!exists) {
                return [...prev, { id: tempId, role: 'interviewer', content: finalContent }];
              }
              return prev.map((m) => (m.id === tempId ? { ...m, content: finalContent } : m));
            });
            if (quota && onQuotaUpdate) {
              onQuotaUpdate(`${quota.remainingHour}/${quota.limitHour} hourly requests left`);
            }
          } else if (eventName === 'error') {
            setMockError(String(payload['error'] ?? 'Mock interview error.'));
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setMockError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      if (abortRef.current === controller) {
        setMockLoading(false);
      }
    }
  };

  const currentTabInfo = CAREER_TABS.find((t) => t.id === activeTab)!;
  const activeOutput = outputs[activeTab];
  const isTabRunning = runningTab === activeTab;

  const renderOutputPanel = (title: string, opts?: { isResume?: boolean }) => (
    <section className="flex min-h-[320px] flex-col rounded-xl border border-line bg-elevated">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {opts?.isResume && activeOutput?.content && !isTabRunning && (
            <button
              type="button"
              onClick={() => setEditingResume((e) => !e)}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-line bg-canvas px-2 text-[11px] font-medium text-ink-muted hover:text-ink transition-colors"
            >
              <Pencil className="h-3 w-3" />
              <span>{editingResume ? 'Preview' : 'Edit'}</span>
            </button>
          )}
          {activeOutput?.modelLabel && (
            <span className="truncate text-xs text-ink-subtle">{activeOutput.modelLabel}</span>
          )}
        </div>
      </div>

      <div className="flex-1 p-5">
        {activeOutput?.error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-line-strong bg-subtle px-3.5 py-2.5 text-xs text-ink"
          >
            {activeOutput.error}
          </div>
        )}

        {opts?.isResume && editingResume && activeOutput?.content ? (
          <textarea
            value={activeOutput.content}
            onChange={(e) =>
              setOutputs((prev) => ({
                ...prev,
                resume: { ...prev.resume, content: e.target.value },
              }))
            }
            rows={18}
            aria-label="Edit resume content before downloading PDF"
            className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 font-mono text-xs leading-relaxed text-ink focus:border-ink focus:outline-none"
          />
        ) : activeOutput?.content ? (
          <MarkdownContent content={activeOutput.content} />
        ) : isTabRunning ? (
          <p className="text-sm text-ink-muted">Drafting your response…</p>
        ) : (
          <p className="text-sm leading-relaxed text-ink-subtle">
            Fill in your real details and generate honest, job-ready material here.
          </p>
        )}
      </div>

      {activeOutput?.content && !isTabRunning && (
        <div className="flex flex-wrap items-center gap-1 border-t border-line px-4 py-2.5">
          {opts?.isResume && (
            <button
              type="button"
              onClick={() =>
                void exportResumeToPdf(resumeName, resumeContact, activeOutput.content)
              }
              className="mr-1 inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download Resume PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy(activeTab, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            {copiedKey === activeTab ? (
              <Check className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copiedKey === activeTab ? 'Copied' : 'Copy'}</span>
          </button>
          {speechSupported && (
            <button
              type="button"
              onClick={() => handleSpeak(activeTab, activeOutput.content)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              {speakingKey === activeTab ? (
                <Square className="h-3 w-3" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>{speakingKey === activeTab ? 'Stop' : 'Listen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => downloadMarkdown(title, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Markdown</span>
          </button>
          {!opts?.isResume && (
            <button
              type="button"
              onClick={() => void exportAnswerToPdf(title, activeOutput.content)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void exportAnswerToDocx(title, activeOutput.content)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2 text-xs text-ink-muted hover:bg-hover hover:text-ink transition-colors"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>DOCX</span>
          </button>
        </div>
      )}
    </section>
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6">
      <div className="mb-6 border-b border-line pb-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
          Career &amp; Job Assistant
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {currentTabInfo.label}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-muted">{currentTabInfo.subtitle}</p>

        {/* Scrollable underline tabs */}
        <div className="mt-5 flex items-center gap-5 overflow-x-auto pb-0.5">
          {CAREER_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (speechSupported) {
                    window.speechSynthesis.cancel();
                    setSpeakingKey(null);
                  }
                }}
                className={`border-b-2 pb-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-ink text-ink'
                    : 'border-transparent text-ink-subtle hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* RESUME VS JD MATCH (Unique Feature) */}
      {activeTab === 'jd_match' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleCompareMatch(e)}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="match-resume" className="text-xs font-medium text-ink">
                    Your Resume *
                  </label>
                  <input
                    ref={matchFileRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleUploadResumeForMatch(f);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingResume}
                    onClick={() => matchFileRef.current?.click()}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-line bg-canvas px-2.5 text-[11px] font-medium text-ink-muted hover:border-line-strong hover:text-ink whitespace-nowrap"
                  >
                    <FileUp className="h-3 w-3" />
                    <span>{uploadingResume ? 'Reading…' : 'Upload PDF / DOCX'}</span>
                  </button>
                </div>
                <textarea
                  id="match-resume"
                  value={matchResume}
                  onChange={(e) => setMatchResume(e.target.value)}
                  rows={8}
                  placeholder="Paste your resume text here, or upload a PDF, DOCX, TXT, or Markdown file…"
                  className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="match-jd" className="block pt-1 text-xs font-medium text-ink">
                  Target Job Description *
                </label>
                <textarea
                  id="match-jd"
                  value={matchJd}
                  onChange={(e) => setMatchJd(e.target.value)}
                  rows={8}
                  placeholder="Paste the full job posting (responsibilities, required skills, nice-to-haves)…"
                  className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </div>
            </div>

            {matchError && (
              <p role="alert" className="text-xs text-ink-muted">
                {matchError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-ink-subtle">
                Compares honestly—never suggests adding fake experience or skills.
              </span>
              <button
                type="submit"
                disabled={matchLoading}
                className="min-h-[42px] rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {matchLoading ? 'Comparing honestly…' : 'Compare Resume & JD'}
              </button>
            </div>
          </form>

          {matchResult && (
            <div className="space-y-5">
              <section className="rounded-xl border border-line bg-elevated p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">Honest Fit Overview</h2>
                  <span className="font-mono text-xs text-ink-muted">
                    {matchResult.matchLabel}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                  {matchResult.summary}
                </p>
              </section>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <section className="rounded-xl border border-line bg-elevated p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                    Matched Skills ({matchResult.matchedSkills.length})
                  </h3>
                  {matchResult.matchedSkills.length === 0 ? (
                    <p className="mt-3 text-xs text-ink-subtle">No direct overlaps detected.</p>
                  ) : (
                    <ul className="mt-3 space-y-1.5 text-sm text-ink">
                      {matchResult.matchedSkills.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-xl border border-line bg-elevated p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                    Missing Skills ({matchResult.missingSkills.length})
                  </h3>
                  {matchResult.missingSkills.length === 0 ? (
                    <p className="mt-3 text-xs text-ink-subtle">No major missing skills found.</p>
                  ) : (
                    <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm text-ink-muted">
                      {matchResult.missingSkills.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {matchResult.keywordGaps.length > 0 && (
                <section className="rounded-xl border border-line bg-elevated p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                    Missing Keywords to Consider (Only If True for You)
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink">
                    {matchResult.keywordGaps.join(' · ')}
                  </p>
                </section>
              )}

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <section className="rounded-xl border border-line bg-elevated p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                    Honest Phrasing Improvements
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-ink-muted">
                    {matchResult.honestImprovements.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl border border-line bg-elevated p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-subtle">
                    Practical Next Steps
                  </h3>
                  <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-ink-muted">
                    {matchResult.nextSteps.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* RESUME BUILDER (with clean ATS PDF export) */}
      {activeTab === 'resume' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('resume', '/api/tools/run', {
                toolId: 'resume',
                inputs: {
                  name: resumeName,
                  role: resumeRole,
                  background: resumeBackground,
                  skills: resumeSkills,
                  outputMode: resumeFormat,
                },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Full name *</span>
                <input
                  type="text"
                  required
                  value={resumeName}
                  onChange={(e) => setResumeName(e.target.value)}
                  placeholder="e.g. Aditya Sarkar"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Target role *</span>
                <input
                  type="text"
                  required
                  value={resumeRole}
                  onChange={(e) => setResumeRole(e.target.value)}
                  placeholder="e.g. Software Engineer Intern"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Contact line (shown at top of PDF)
              </span>
              <input
                type="text"
                value={resumeContact}
                onChange={(e) => setResumeContact(e.target.value)}
                placeholder="email@example.com · +91-XXXXX · City · github.com/you"
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Education, projects &amp; experience *
              </span>
              <textarea
                required
                value={resumeBackground}
                onChange={(e) => setResumeBackground(e.target.value)}
                rows={6}
                placeholder="List your degree, college, year, internships, projects, and achievements…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Key skills</span>
                <input
                  type="text"
                  value={resumeSkills}
                  onChange={(e) => setResumeSkills(e.target.value)}
                  placeholder="Python, React, SQL, Git"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Format</span>
                <select
                  value={resumeFormat}
                  onChange={(e) => setResumeFormat(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="full">Complete ATS resume</option>
                  <option value="bullets">Strong action bullet points</option>
                  <option value="summary">Professional summary only</option>
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Building resume…' : 'Build Resume'}
            </button>
          </form>

          {renderOutputPanel(`${resumeName || 'Your'} Resume`, { isResume: true })}
        </div>
      )}

      {/* COVER LETTER */}
      {activeTab === 'cover_letter' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('cover_letter', '/api/career/run', {
                toolId: 'cover_letter',
                inputs: {
                  role: coverRole,
                  company: coverCompany,
                  tone: coverTone,
                  background: coverBackground,
                  jd: coverJd,
                },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Target role *</span>
                <input
                  type="text"
                  required
                  value={coverRole}
                  onChange={(e) => setCoverRole(e.target.value)}
                  placeholder="e.g. Frontend Developer Intern"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Company</span>
                <input
                  type="text"
                  value={coverCompany}
                  onChange={(e) => setCoverCompany(e.target.value)}
                  placeholder="e.g. Acme Labs"
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Your real background &amp; projects *
              </span>
              <textarea
                required
                value={coverBackground}
                onChange={(e) => setCoverBackground(e.target.value)}
                rows={5}
                placeholder="Share 2–3 real achievements, courses, or projects you want highlighted…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Job description (optional)
              </span>
              <textarea
                value={coverJd}
                onChange={(e) => setCoverJd(e.target.value)}
                rows={3}
                placeholder="Paste key lines from the job post to tailor the letter…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Tone</span>
              <select
                value={coverTone}
                onChange={(e) => setCoverTone(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="confident and sincere">Confident &amp; sincere</option>
                <option value="formal and concise">Formal &amp; concise</option>
                <option value="warm and enthusiastic">Warm &amp; enthusiastic</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Writing cover letter…' : 'Generate Cover Letter'}
            </button>
          </form>
          {renderOutputPanel('Cover Letter')}
        </div>
      )}

      {/* PROFESSIONAL EMAIL (reuses /api/tools/run email tool) */}
      {activeTab === 'email' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('email', '/api/tools/run', {
                toolId: 'email',
                inputs: {
                  recipient: emailRecipient,
                  purpose: emailPurpose,
                  tone: emailTone,
                  length: emailLength,
                },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Recipient *</span>
              <input
                type="text"
                required
                value={emailRecipient}
                onChange={(e) => setEmailRecipient(e.target.value)}
                placeholder="e.g. Hiring Manager, Recruiter, Professor"
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Purpose &amp; key points *</span>
              <textarea
                required
                value={emailPurpose}
                onChange={(e) => setEmailPurpose(e.target.value)}
                rows={6}
                placeholder="e.g. Follow up after Tuesday's technical interview for the Data Analyst internship…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Tone</span>
                <select
                  value={emailTone}
                  onChange={(e) => setEmailTone(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="professional">Professional</option>
                  <option value="friendly">Warm &amp; friendly</option>
                  <option value="direct">Short &amp; direct</option>
                  <option value="apology">Polite apology</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Length</span>
                <select
                  value={emailLength}
                  onChange={(e) => setEmailLength(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Drafting email…' : 'Draft Email'}
            </button>
          </form>
          {renderOutputPanel('Professional Email')}
        </div>
      )}

      {/* INTERVIEW QUESTIONS */}
      {activeTab === 'interview_qs' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('interview_qs', '/api/career/run', {
                toolId: 'interview_qs',
                inputs: {
                  role: iqRole,
                  level: iqLevel,
                  type: iqType,
                  jd: iqJd,
                },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Target role *</span>
              <input
                type="text"
                required
                value={iqRole}
                onChange={(e) => setIqRole(e.target.value)}
                placeholder="e.g. Junior Backend Developer, Product Analyst"
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Level</span>
                <select
                  value={iqLevel}
                  onChange={(e) => setIqLevel(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="student / internship">Student / Intern</option>
                  <option value="entry-level">Entry-level</option>
                  <option value="mid-level">Mid-level</option>
                  <option value="senior">Senior</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink">Focus</span>
                <select
                  value={iqType}
                  onChange={(e) => setIqType(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
                >
                  <option value="mixed">Mixed</option>
                  <option value="behavioral">Behavioral</option>
                  <option value="technical">Technical</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Job description (optional)
              </span>
              <textarea
                value={iqJd}
                onChange={(e) => setIqJd(e.target.value)}
                rows={4}
                placeholder="Paste the job posting to get tailored questions…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Preparing questions…' : 'Generate Interview Questions'}
            </button>
          </form>
          {renderOutputPanel('Interview Preparation')}
        </div>
      )}

      {/* INTERACTIVE MOCK INTERVIEW MODE */}
      {activeTab === 'mock_interview' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-elevated p-4">
            <label className="min-w-[200px] flex-1">
              <span className="mb-1 block text-xs font-medium text-ink">Target role *</span>
              <input
                type="text"
                value={mockRole}
                onChange={(e) => setMockRole(e.target.value)}
                placeholder="e.g. Software Engineer Intern"
                className="min-h-[40px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="min-w-[130px]">
              <span className="mb-1 block text-xs font-medium text-ink">Level</span>
              <select
                value={mockLevel}
                onChange={(e) =>
                  setMockLevel(e.target.value as 'student' | 'entry' | 'mid' | 'senior')
                }
                className="min-h-[40px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="student">Student / Intern</option>
                <option value="entry">Entry-level</option>
                <option value="mid">Mid-level</option>
                <option value="senior">Senior</option>
              </select>
            </label>
            <label className="min-w-[130px]">
              <span className="mb-1 block text-xs font-medium text-ink">Focus</span>
              <select
                value={mockFocus}
                onChange={(e) =>
                  setMockFocus(e.target.value as 'mixed' | 'behavioral' | 'technical')
                }
                className="min-h-[40px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="mixed">Mixed</option>
                <option value="behavioral">Behavioral</option>
                <option value="technical">Technical</option>
              </select>
            </label>
            <button
              type="button"
              disabled={mockLoading || !mockRole.trim()}
              onClick={() => void sendMockTurn()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap"
            >
              {mockMessages.length > 0 && <RotateCcw className="h-3.5 w-3.5" />}
              <span>{mockMessages.length > 0 ? 'Restart' : 'Start Interview'}</span>
            </button>
          </div>

          <div className="flex min-h-[380px] flex-col rounded-xl border border-line bg-elevated">
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {mockMessages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <p className="text-sm font-medium text-ink">Ready when you are</p>
                  <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-subtle">
                    Enter your target role and tap Start Interview. You will answer one question at a time and get honest feedback right away.
                  </p>
                </div>
              ) : (
                mockMessages.map((m) =>
                  m.role === 'candidate' ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl bg-user px-4 py-2.5 text-sm leading-relaxed text-ink">
                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="border-b border-line pb-4 last:border-b-0">
                      <div className="mb-1.5 text-[11px] font-semibold text-ink">Interviewer</div>
                      <MarkdownContent content={m.content} />
                    </div>
                  ),
                )
              )}
              {mockLoading && (
                <p className="text-xs text-ink-subtle">Interviewer is thinking…</p>
              )}
              {mockError && (
                <p role="alert" className="text-xs text-ink-muted">
                  {mockError}
                </p>
              )}
              <div ref={mockEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (mockAnswer.trim()) void sendMockTurn(mockAnswer);
              }}
              className="flex items-end gap-2 border-t border-line p-3"
            >
              <textarea
                value={mockAnswer}
                onChange={(e) => setMockAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && mockAnswer.trim() && mockMessages.length > 0) {
                    e.preventDefault();
                    void sendMockTurn(mockAnswer);
                  }
                }}
                rows={2}
                disabled={mockLoading || mockMessages.length === 0}
                placeholder={
                  mockMessages.length === 0
                    ? 'Click Start Interview to receive Question 1…'
                    : 'Type your spoken answer here…'
                }
                aria-label="Your interview answer"
                className="max-h-36 min-h-[44px] flex-1 resize-none rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={mockLoading || !mockAnswer.trim() || mockMessages.length === 0}
                aria-label="Submit interview answer"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-ink hover:bg-accent-hover disabled:bg-subtle disabled:text-ink-subtle transition-colors"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* JOB DESCRIPTION SUMMARIZER */}
      {activeTab === 'jd_summary' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('jd_summary', '/api/career/run', {
                toolId: 'jd_summary',
                inputs: { jd: jdText },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Paste job description *
              </span>
              <textarea
                required
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                rows={10}
                placeholder="Paste a long job post here to see must-haves, nice-to-haves, keywords, and smart questions to ask…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Summarizing…' : 'Summarize Job Description'}
            </button>
          </form>
          {renderOutputPanel('Job Description Breakdown')}
        </div>
      )}

      {/* SKILL-GAP SUGGESTIONS */}
      {activeTab === 'skill_gap' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runStreamEndpoint('skill_gap', '/api/career/run', {
                toolId: 'skill_gap',
                inputs: {
                  role: gapRole,
                  currentSkills: gapSkills,
                  timeframe: gapTimeframe,
                },
              });
            }}
            className="space-y-4 rounded-xl border border-line bg-elevated p-5"
          >
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Target role *</span>
              <input
                type="text"
                required
                value={gapRole}
                onChange={(e) => setGapRole(e.target.value)}
                placeholder="e.g. Full-Stack Developer, Data Analyst"
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">
                Your current skills &amp; experience *
              </span>
              <textarea
                required
                value={gapSkills}
                onChange={(e) => setGapSkills(e.target.value)}
                rows={6}
                placeholder="List the languages, tools, courses, and projects you genuinely know today…"
                className="w-full resize-y rounded-lg border border-line-strong bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink">Preparation timeframe</span>
              <select
                value={gapTimeframe}
                onChange={(e) => setGapTimeframe(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="2 weeks">2 weeks (focused sprint)</option>
                <option value="4 weeks">4 weeks</option>
                <option value="8 weeks">8 weeks</option>
                <option value="12 weeks">12 weeks (semester plan)</option>
              </select>
            </label>
            <button
              type="submit"
              disabled={isTabRunning}
              className="min-h-[42px] w-full rounded-lg bg-accent px-5 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50 transition-colors"
            >
              {isTabRunning ? 'Analyzing gaps…' : 'Get Skill-Gap Plan'}
            </button>
          </form>
          {renderOutputPanel('Skill-Gap Roadmap')}
        </div>
      )}
    </div>
  );
}
