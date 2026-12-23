import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ExternalLink,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PRODUCTIVITY_DATA,
  WEEKDAYS,
  getCurrentWeekday,
  getTodayIso,
  loadProductivityData,
  makeId,
  normalizeSafeUrl,
  saveProductivityKey,
  type LocalNote,
  type LocalReminder,
  type PriorityLevel,
  type ProductivityData,
  type Weekday,
} from '../utils/productivityDb.ts';

type ProductivityTabId =
  | 'overview'
  | 'planner'
  | 'notes'
  | 'timetable'
  | 'reminders';

type TimerPreset = 'focus' | 'short' | 'long';

const TIMER_MINUTES: Record<TimerPreset, number> = {
  focus: 25,
  short: 5,
  long: 15,
};

const TABS: Array<{ id: ProductivityTabId; label: string }> = [
  { id: 'overview', label: 'Today' },
  { id: 'planner', label: 'Daily Planner' },
  { id: 'notes', label: 'Notes' },
  { id: 'timetable', label: 'Timetable' },
  { id: 'reminders', label: 'Reminders' },
];

interface ProductivityHubProps {
  onRemindersUpdated?: (reminders: LocalReminder[]) => void;
}

function formatTimer(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function shiftDateIso(dateIso: string, deltaDays: number): string {
  const d = new Date(`${dateIso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultDueInput(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function ProductivityHub({ onRemindersUpdated }: ProductivityHubProps) {
  const [tab, setTab] = useState<ProductivityTabId>('overview');
  const [data, setData] = useState<ProductivityData>(DEFAULT_PRODUCTIVITY_DATA);
  const [loaded, setLoaded] = useState(false);

  // Todo inputs
  const [todoText, setTodoText] = useState('');
  const [todoPriority, setTodoPriority] = useState<PriorityLevel>('medium');
  const [todoFilter, setTodoFilter] = useState<'all' | 'open' | 'done'>('all');

  // Quick links inputs
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  // Daily planner inputs
  const [planDate, setPlanDate] = useState<string>(getTodayIso);
  const [planTime, setPlanTime] = useState('09:00');
  const [planTitle, setPlanTitle] = useState('');

  // Notes state
  const [noteSearch, setNoteSearch] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const saveNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingNotesRef = useRef<LocalNote[] | null>(null);

  // Timetable state
  const [selectedDay, setSelectedDay] = useState<Weekday | 'All'>(getCurrentWeekday);
  const [slotDay, setSlotDay] = useState<Weekday>(getCurrentWeekday);
  const [slotStart, setSlotStart] = useState('10:00');
  const [slotEnd, setSlotEnd] = useState('11:00');
  const [slotSubject, setSlotSubject] = useState('');
  const [slotNote, setSlotNote] = useState('');

  // Reminders state
  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState<string>(defaultDueInput);

  // Pomodoro state (accurate end-timestamp countdown)
  const [timerPreset, setTimerPreset] = useState<TimerPreset>('focus');
  const [secondsLeft, setSecondsLeft] = useState(TIMER_MINUTES.focus * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerMessage, setTimerMessage] = useState<string | null>(null);
  const endAtRef = useRef<number | null>(null);
  const latestFocusRef = useRef(data.focusStats);

  useEffect(() => {
    latestFocusRef.current = data.focusStats;
  }, [data.focusStats]);

  useEffect(() => {
    let active = true;
    void loadProductivityData().then((loadedData) => {
      if (!active) return;
      setData(loadedData);
      if (loadedData.notes.length > 0) {
        setActiveNoteId(loadedData.notes[0]!.id);
      }
      onRemindersUpdated?.(loadedData.reminders);
      setLoaded(true);
    });
    return () => {
      active = false;
      if (saveNoteTimer.current) {
        clearTimeout(saveNoteTimer.current);
        saveNoteTimer.current = null;
      }
      if (pendingNotesRef.current) {
        void saveProductivityKey('notes', pendingNotesRef.current);
        pendingNotesRef.current = null;
      }
    };
  }, [onRemindersUpdated]);

  // Pomodoro interval
  useEffect(() => {
    if (!timerRunning) return;
    if (!endAtRef.current) {
      endAtRef.current = Date.now() + secondsLeft * 1000;
    }

    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil(((endAtRef.current ?? Date.now()) - Date.now()) / 1000));
      setSecondsLeft(remaining);

      if (remaining === 0) {
        clearInterval(id);
        endAtRef.current = null;
        setTimerRunning(false);

        if (timerPreset === 'focus') {
          const today = getTodayIso();
          const mins = TIMER_MINUTES.focus;
          const prev = latestFocusRef.current;
          const nextStats = {
            totalSessions: prev.totalSessions + 1,
            totalMinutes: prev.totalMinutes + mins,
            dailyLog: {
              ...prev.dailyLog,
              [today]: (prev.dailyLog[today] ?? 0) + mins,
            },
          };
          setData((d) => ({ ...d, focusStats: nextStats }));
          void saveProductivityKey('focusStats', nextStats);
          setTimerMessage('Focus session logged. Take a short break.');
        } else {
          setTimerMessage('Break complete. Ready for the next focus session.');
        }
        setSecondsLeft(TIMER_MINUTES[timerPreset] * 60);
      }
    }, 500);

    return () => clearInterval(id);
  }, [timerRunning, timerPreset]);

  const updateKey = <K extends keyof ProductivityData>(
    key: K,
    value: ProductivityData[K],
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
    void saveProductivityKey(key, value);
    if (key === 'reminders') {
      onRemindersUpdated?.(value as LocalReminder[]);
    }
  };

  // --- Computed Metrics (real IndexedDB data only) ---
  const todayIso = getTodayIso();
  const todosDone = data.todos.filter((t) => t.done).length;
  const todoPercent = data.todos.length > 0 ? Math.round((todosDone / data.todos.length) * 100) : 0;

  const todayBlocks = useMemo(
    () => data.planBlocks.filter((b) => b.date === todayIso),
    [data.planBlocks, todayIso],
  );
  const todayBlocksDone = todayBlocks.filter((b) => b.done).length;
  const todayFocusMins = data.focusStats.dailyLog[todayIso] ?? 0;

  const nowMs = Date.now();
  const dueRemindersCount = data.reminders.filter(
    (r) => !r.dismissed && new Date(r.dueAt).getTime() <= nowMs,
  ).length;

  // --- Todo handlers ---
  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = todoText.trim();
    if (!text) return;
    const next = [
      { id: makeId(), text, done: false, priority: todoPriority, createdAt: new Date().toISOString() },
      ...data.todos,
    ];
    updateKey('todos', next);
    setTodoText('');
  };

  const filteredTodos = data.todos.filter((t) => {
    if (todoFilter === 'open') return !t.done;
    if (todoFilter === 'done') return t.done;
    return true;
  });

  // --- Quick link handlers ---
  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    const label = linkLabel.trim();
    const safeUrl = normalizeSafeUrl(linkUrl);
    if (!label || !safeUrl) {
      setLinkError('Enter a name and a valid web address (e.g. https://example.com).');
      return;
    }
    setLinkError(null);
    updateKey('quickLinks', [...data.quickLinks, { id: makeId(), label, url: safeUrl }]);
    setLinkLabel('');
    setLinkUrl('');
  };

  // --- Planner handlers ---
  const blocksForDate = useMemo(
    () =>
      data.planBlocks
        .filter((b) => b.date === planDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    [data.planBlocks, planDate],
  );

  const handleAddPlanBlock = (e: React.FormEvent) => {
    e.preventDefault();
    const title = planTitle.trim();
    if (!title) return;
    const next = [
      ...data.planBlocks,
      { id: makeId(), date: planDate, time: planTime || '09:00', title, done: false },
    ];
    updateKey('planBlocks', next);
    setPlanTitle('');
  };

  // --- Notes handlers ---
  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return [...data.notes]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q),
      );
  }, [data.notes, noteSearch]);

  const activeNote = data.notes.find((n) => n.id === activeNoteId) ?? null;

  const handleCreateNote = () => {
    const note: LocalNote = {
      id: makeId(),
      title: 'Untitled note',
      body: '',
      updatedAt: new Date().toISOString(),
    };
    const next = [note, ...data.notes];
    updateKey('notes', next);
    setActiveNoteId(note.id);
  };

  const handleUpdateNote = (id: string, patch: Partial<Pick<LocalNote, 'title' | 'body'>>) => {
    setData((prev) => {
      const next = prev.notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n,
      );
      pendingNotesRef.current = next;
      if (saveNoteTimer.current) clearTimeout(saveNoteTimer.current);
      saveNoteTimer.current = setTimeout(() => {
        if (pendingNotesRef.current) {
          void saveProductivityKey('notes', pendingNotesRef.current);
          pendingNotesRef.current = null;
        }
      }, 250);
      return { ...prev, notes: next };
    });
  };

  const handleDeleteNote = (id: string) => {
    const next = data.notes.filter((n) => n.id !== id);
    updateKey('notes', next);
    if (activeNoteId === id) {
      setActiveNoteId(next[0]?.id ?? null);
    }
  };

  // --- Timetable handlers ---
  const visibleSlots = useMemo(() => {
    return data.timetable
      .filter((s) => selectedDay === 'All' || s.day === selectedDay)
      .sort((a, b) => {
        const dDiff = WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day);
        return dDiff !== 0 ? dDiff : a.startTime.localeCompare(b.startTime);
      });
  }, [data.timetable, selectedDay]);

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = slotSubject.trim();
    if (!subject) return;
    const next = [
      ...data.timetable,
      {
        id: makeId(),
        day: slotDay,
        startTime: slotStart,
        endTime: slotEnd,
        subject,
        note: slotNote.trim() || undefined,
      },
    ];
    updateKey('timetable', next);
    setSlotSubject('');
    setSlotNote('');
  };

  // --- Reminders handlers ---
  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const title = remTitle.trim();
    if (!title || !remDue) return;
    const dueDate = new Date(remDue);
    if (Number.isNaN(dueDate.getTime())) return;
    const next: LocalReminder[] = [
      ...data.reminders,
      { id: makeId(), title, dueAt: dueDate.toISOString(), dismissed: false },
    ].sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    updateKey('reminders', next);
    setRemTitle('');
    setRemDue(defaultDueInput());
  };

  const handleSnoozeReminder = (id: string) => {
    const next = data.reminders.map((r) =>
      r.id === id
        ? { ...r, dueAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(), dismissed: false }
        : r,
    );
    updateKey('reminders', next);
  };

  const handleSwitchPreset = (preset: TimerPreset) => {
    setTimerRunning(false);
    endAtRef.current = null;
    setTimerPreset(preset);
    setSecondsLeft(TIMER_MINUTES[preset] * 60);
    setTimerMessage(null);
  };

  if (!loaded) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-ink-subtle sm:px-6">
        Loading your local workspace…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6">
      <div className="mb-6 border-b border-line pb-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-subtle">
          Personal Workspace · Offline IndexedDB
        </p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          Productivity Dashboard
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Everything here is stored privately in your browser and works offline with zero AI usage.
        </p>

        {/* Underline tab bar */}
        <div className="mt-5 flex items-center gap-5 overflow-x-auto pb-0.5">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`border-b-2 pb-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-ink text-ink'
                    : 'border-transparent text-ink-subtle hover:text-ink'
                }`}
              >
                {t.label}
                {t.id === 'reminders' && dueRemindersCount > 0 ? ` (${dueRemindersCount})` : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* TODAY / OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Progress Tracker strip */}
          <section
            aria-label="Progress Tracker"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <div className="rounded-xl border border-line bg-elevated p-4">
              <div className="text-[11px] text-ink-subtle">Tasks Completed</div>
              <div className="mt-1 text-xl font-semibold text-ink tabular-nums">
                {todosDone} / {data.todos.length}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${todoPercent}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl border border-line bg-elevated p-4">
              <div className="text-[11px] text-ink-subtle">Today&apos;s Plan</div>
              <div className="mt-1 text-xl font-semibold text-ink tabular-nums">
                {todayBlocksDone} / {todayBlocks.length}
              </div>
              <div className="mt-1.5 text-[11px] text-ink-subtle">
                Scheduled time blocks
              </div>
            </div>

            <div className="rounded-xl border border-line bg-elevated p-4">
              <div className="text-[11px] text-ink-subtle">Focus Today</div>
              <div className="mt-1 text-xl font-semibold text-ink tabular-nums">
                {todayFocusMins} min
              </div>
              <div className="mt-1.5 text-[11px] text-ink-subtle tabular-nums">
                {data.focusStats.totalSessions} total session{data.focusStats.totalSessions === 1 ? '' : 's'}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-elevated p-4">
              <div className="text-[11px] text-ink-subtle">Saved Items</div>
              <div className="mt-1 text-xl font-semibold text-ink tabular-nums">
                {data.notes.length} note{data.notes.length === 1 ? '' : 's'}
              </div>
              <div className="mt-1.5 text-[11px] text-ink-subtle tabular-nums">
                {dueRemindersCount > 0
                  ? `${dueRemindersCount} reminder${dueRemindersCount === 1 ? '' : 's'} due`
                  : `${data.reminders.filter((r) => !r.dismissed).length} upcoming`}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* To-Do List */}
            <section className="rounded-xl border border-line bg-elevated p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
                <h2 className="text-sm font-semibold text-ink">To-Do List</h2>
                <div className="flex items-center gap-1">
                  {(['all', 'open', 'done'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTodoFilter(f)}
                      className={`min-h-[28px] rounded-md px-2.5 text-[11px] font-medium capitalize transition-colors ${
                        todoFilter === f
                          ? 'bg-subtle text-ink'
                          : 'text-ink-subtle hover:text-ink'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddTodo} className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={todoText}
                  onChange={(e) => setTodoText(e.target.value)}
                  placeholder="Add a task for today…"
                  aria-label="New task"
                  className="min-h-[40px] min-w-[180px] flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                />
                <select
                  value={todoPriority}
                  onChange={(e) => setTodoPriority(e.target.value as PriorityLevel)}
                  aria-label="Task priority"
                  className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink focus:border-ink focus:outline-none"
                >
                  <option value="high">High</option>
                  <option value="medium">Normal</option>
                  <option value="low">Low</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {filteredTodos.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-subtle">
                  {data.todos.length === 0
                    ? 'No tasks yet. Add one above to get started.'
                    : 'No tasks match this filter.'}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {filteredTodos.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = data.todos.map((t) =>
                            t.id === item.id ? { ...t, done: !t.done } : t,
                          );
                          updateKey('todos', next);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                            item.done
                              ? 'border-accent bg-accent text-accent-ink'
                              : 'border-line-strong bg-canvas'
                          }`}
                        >
                          {item.done && <Check className="h-3 w-3" />}
                        </span>
                        <span
                          className={`min-w-0 flex-1 text-sm ${
                            item.done ? 'line-through text-ink-subtle' : 'text-ink'
                          }`}
                        >
                          {item.text}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-ink-subtle">
                          {item.priority === 'high' ? 'High' : item.priority === 'low' ? 'Low' : ''}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateKey(
                            'todos',
                            data.todos.filter((t) => t.id !== item.id),
                          )
                        }
                        aria-label={`Delete task ${item.text}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-subtle hover:bg-hover hover:text-ink"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Right column: Pomodoro + Quick Links */}
            <div className="space-y-6 lg:col-span-5">
              {/* Pomodoro Timer */}
              <section className="rounded-xl border border-line bg-elevated p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-ink">Pomodoro Timer</h2>
                  <div className="flex items-center gap-1">
                    {([
                      ['focus', '25m'],
                      ['short', '5m'],
                      ['long', '15m'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSwitchPreset(key)}
                        className={`min-h-[28px] rounded-md px-2 text-[11px] font-medium tabular-nums transition-colors ${
                          timerPreset === key
                            ? 'bg-subtle text-ink'
                            : 'text-ink-subtle hover:text-ink'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="my-5 text-center font-mono text-4xl font-semibold tracking-tight text-ink tabular-nums sm:text-5xl">
                  {formatTimer(secondsLeft)}
                </div>

                {timerMessage && (
                  <p className="mb-3 text-center text-xs text-ink-muted">{timerMessage}</p>
                )}

                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTimerMessage(null);
                      if (timerRunning) {
                        endAtRef.current = null;
                        setTimerRunning(false);
                      } else {
                        endAtRef.current = Date.now() + secondsLeft * 1000;
                        setTimerRunning(true);
                      }
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-accent px-5 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors"
                  >
                    {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{timerRunning ? 'Pause' : 'Start'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      endAtRef.current = null;
                      setSecondsLeft(TIMER_MINUTES[timerPreset] * 60);
                      setTimerMessage(null);
                    }}
                    aria-label="Reset timer"
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-line bg-canvas px-4 text-xs font-medium text-ink hover:bg-hover transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </section>

              {/* Quick Links */}
              <section className="rounded-xl border border-line bg-elevated p-5">
                <h2 className="border-b border-line pb-2.5 text-sm font-semibold text-ink">
                  Quick Links
                </h2>
                <ul className="mt-2 divide-y divide-line">
                  {data.quickLinks.map((lnk) => (
                    <li key={lnk.id} className="flex items-center justify-between gap-2 py-2">
                      <a
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 flex-1 items-center gap-2 text-sm text-ink hover:underline underline-offset-2"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                        <span className="truncate">{lnk.label}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          updateKey(
                            'quickLinks',
                            data.quickLinks.filter((q) => q.id !== lnk.id),
                          )
                        }
                        aria-label={`Remove link ${lnk.label}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>

                <form onSubmit={handleAddLink} className="mt-3 space-y-2 border-t border-line pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={linkLabel}
                      onChange={(e) => setLinkLabel(e.target.value)}
                      placeholder="Label (e.g. LMS)"
                      aria-label="Quick link label"
                      className="min-h-[38px] rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                    />
                    <input
                      type="text"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://…"
                      aria-label="Quick link URL"
                      className="min-h-[38px] rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
                    />
                  </div>
                  {linkError && <p className="text-[11px] text-ink-muted">{linkError}</p>}
                  <button
                    type="submit"
                    className="min-h-[36px] w-full rounded-lg border border-line-strong bg-canvas text-xs font-medium text-ink hover:bg-hover transition-colors"
                  >
                    Add link
                  </button>
                </form>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* DAILY PLANNER */}
      {tab === 'planner' && (
        <section className="rounded-xl border border-line bg-elevated p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <h2 className="text-sm font-semibold text-ink">Daily Planner</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlanDate((d) => shiftDateIso(d, -1))}
                className="min-h-[34px] rounded-md border border-line bg-canvas px-2.5 text-xs text-ink hover:bg-hover"
              >
                Prev
              </button>
              <input
                type="date"
                value={planDate}
                onChange={(e) => setPlanDate(e.target.value)}
                aria-label="Select planner date"
                className="min-h-[34px] rounded-md border border-line-strong bg-canvas px-2 text-xs text-ink tabular-nums focus:border-ink focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPlanDate(getTodayIso())}
                className="min-h-[34px] rounded-md border border-line bg-canvas px-2.5 text-xs text-ink hover:bg-hover"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setPlanDate((d) => shiftDateIso(d, 1))}
                className="min-h-[34px] rounded-md border border-line bg-canvas px-2.5 text-xs text-ink hover:bg-hover"
              >
                Next
              </button>
            </div>
          </div>

          <form onSubmit={handleAddPlanBlock} className="flex flex-wrap gap-2">
            <input
              type="time"
              value={planTime}
              onChange={(e) => setPlanTime(e.target.value)}
              aria-label="Block time"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink tabular-nums focus:border-ink focus:outline-none"
            />
            <input
              type="text"
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="e.g. Revise Operating Systems Unit 2"
              aria-label="Plan block title"
              className="min-h-[40px] min-w-[200px] flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover transition-colors"
            >
              Add block
            </button>
          </form>

          {blocksForDate.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-subtle">
              Nothing scheduled for {planDate}. Add time blocks above.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {blocksForDate.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() =>
                      updateKey(
                        'planBlocks',
                        data.planBlocks.map((p) => (p.id === b.id ? { ...p, done: !p.done } : p)),
                      )
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="w-12 shrink-0 font-mono text-xs text-ink-subtle tabular-nums">
                      {b.time}
                    </span>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        b.done
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-line-strong bg-canvas'
                      }`}
                    >
                      {b.done && <Check className="h-3 w-3" />}
                    </span>
                    <span
                      className={`min-w-0 flex-1 text-sm ${
                        b.done ? 'line-through text-ink-subtle' : 'text-ink'
                      }`}
                    >
                      {b.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateKey(
                        'planBlocks',
                        data.planBlocks.filter((p) => p.id !== b.id),
                      )
                    }
                    aria-label={`Delete block ${b.title}`}
                    className="flex h-8 w-8 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* NOTES */}
      {tab === 'notes' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <aside className="rounded-xl border border-line bg-elevated p-4 lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Notes</h2>
              <button
                type="button"
                onClick={handleCreateNote}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-accent px-3 text-xs font-medium text-accent-ink hover:bg-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New</span>
              </button>
            </div>
            <input
              type="search"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              placeholder="Search notes…"
              aria-label="Search local notes"
              className="min-h-[36px] w-full rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            {filteredNotes.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-subtle">No notes yet.</p>
            ) : (
              <ul className="max-h-[420px] space-y-1 overflow-y-auto">
                {filteredNotes.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => setActiveNoteId(n.id)}
                      className={`block w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        activeNoteId === n.id
                          ? 'border-ink bg-subtle text-ink'
                          : 'border-transparent hover:bg-hover text-ink-muted'
                      }`}
                    >
                      <div className="truncate text-xs font-medium text-ink">
                        {n.title || 'Untitled note'}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-ink-subtle">
                        {n.body.trim().slice(0, 60) || 'Empty note'}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <section className="flex min-h-[380px] flex-col rounded-xl border border-line bg-elevated p-5 lg:col-span-8">
            {activeNote ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <input
                    type="text"
                    value={activeNote.title}
                    onChange={(e) =>
                      handleUpdateNote(activeNote.id, { title: e.target.value })
                    }
                    placeholder="Note title"
                    aria-label="Note title"
                    className="min-w-0 flex-1 bg-transparent text-base font-semibold text-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(activeNote.id)}
                    aria-label="Delete note"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-subtle hover:bg-hover hover:text-ink"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  value={activeNote.body}
                  onChange={(e) =>
                    handleUpdateNote(activeNote.id, { body: e.target.value })
                  }
                  placeholder="Write your ideas, lecture notes, or meeting takeaways. Auto-saved locally."
                  aria-label="Note body"
                  className="mt-3 min-h-[260px] flex-1 resize-none bg-transparent text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:outline-none"
                />
                <div className="mt-2 border-t border-line pt-2 text-[11px] text-ink-subtle tabular-nums">
                  Saved locally ·{' '}
                  {activeNote.body.trim()
                    ? `${activeNote.body.trim().split(/\s+/).length} words`
                    : '0 words'}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <p className="text-sm text-ink-subtle">Select a note or create a new one.</p>
                <button
                  type="button"
                  onClick={handleCreateNote}
                  className="mt-4 min-h-[40px] rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover"
                >
                  Create note
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* STUDY TIMETABLE */}
      {tab === 'timetable' && (
        <section className="rounded-xl border border-line bg-elevated p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <h2 className="text-sm font-semibold text-ink">Weekly Study Timetable</h2>
            <div className="flex items-center gap-1 overflow-x-auto">
              {(['All', ...WEEKDAYS] as const).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[30px] rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedDay === day
                      ? 'bg-subtle text-ink'
                      : 'text-ink-subtle hover:text-ink'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddSlot} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              value={slotDay}
              onChange={(e) => setSlotDay(e.target.value as Weekday)}
              aria-label="Weekday"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink sm:col-span-2"
            >
              {WEEKDAYS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="time"
              value={slotStart}
              onChange={(e) => setSlotStart(e.target.value)}
              aria-label="Start time"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-2 text-xs text-ink tabular-nums sm:col-span-2"
            />
            <input
              type="time"
              value={slotEnd}
              onChange={(e) => setSlotEnd(e.target.value)}
              aria-label="End time"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-2 text-xs text-ink tabular-nums sm:col-span-2"
            />
            <input
              type="text"
              value={slotSubject}
              onChange={(e) => setSlotSubject(e.target.value)}
              placeholder="Subject or session"
              aria-label="Subject"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle sm:col-span-3"
            />
            <input
              type="text"
              value={slotNote}
              onChange={(e) => setSlotNote(e.target.value)}
              placeholder="Room / note"
              aria-label="Optional note"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink placeholder:text-ink-subtle sm:col-span-2"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-accent px-3 text-xs font-medium text-accent-ink hover:bg-accent-hover sm:col-span-1"
            >
              Add
            </button>
          </form>

          {visibleSlots.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-subtle">
              No timetable slots added yet.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {visibleSlots.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="w-10 font-mono text-xs font-medium text-ink-subtle">
                      {s.day}
                    </span>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {s.startTime} – {s.endTime}
                    </span>
                    <span className="text-sm font-medium text-ink">{s.subject}</span>
                    {s.note && <span className="text-xs text-ink-subtle">{s.note}</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateKey(
                        'timetable',
                        data.timetable.filter((x) => x.id !== s.id),
                      )
                    }
                    aria-label={`Delete slot ${s.subject}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* IN-APP REMINDERS */}
      {tab === 'reminders' && (
        <section className="rounded-xl border border-line bg-elevated p-5 space-y-5">
          <div className="border-b border-line pb-4">
            <h2 className="text-sm font-semibold text-ink">In-App Reminders</h2>
            <p className="mt-1 text-xs text-ink-subtle">
              Reminders alert you with a quiet banner inside NEXORA AI whenever they are due.
            </p>
          </div>

          <form onSubmit={handleAddReminder} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="e.g. Submit assignment draft"
              aria-label="Reminder title"
              className="min-h-[40px] min-w-[200px] flex-1 rounded-lg border border-line-strong bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none"
            />
            <input
              type="datetime-local"
              value={remDue}
              onChange={(e) => setRemDue(e.target.value)}
              aria-label="Reminder date and time"
              className="min-h-[40px] rounded-lg border border-line-strong bg-canvas px-3 text-xs text-ink tabular-nums focus:border-ink focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent-hover whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Set Reminder</span>
            </button>
          </form>

          {data.reminders.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-subtle">No reminders set yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.reminders.map((r) => {
                const isDue = !r.dismissed && new Date(r.dueAt).getTime() <= nowMs;
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium ${
                          r.dismissed ? 'line-through text-ink-subtle' : 'text-ink'
                        }`}
                      >
                        {r.title}
                      </div>
                      <div className="mt-0.5 text-xs text-ink-subtle tabular-nums">
                        {new Date(r.dueAt).toLocaleString()}
                        {isDue && ' · Due now'}
                        {r.dismissed && ' · Done'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!r.dismissed && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSnoozeReminder(r.id)}
                            className="min-h-[32px] rounded-md border border-line bg-canvas px-2.5 text-xs text-ink-muted hover:text-ink"
                          >
                            +10 min
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateKey(
                                'reminders',
                                data.reminders.map((x) =>
                                  x.id === r.id ? { ...x, dismissed: true } : x,
                                ),
                              )
                            }
                            className="min-h-[32px] rounded-md border border-line-strong bg-canvas px-2.5 text-xs font-medium text-ink hover:bg-hover"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateKey(
                            'reminders',
                            data.reminders.filter((x) => x.id !== r.id),
                          )
                        }
                        aria-label={`Delete reminder ${r.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded text-ink-subtle hover:bg-hover hover:text-ink"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
