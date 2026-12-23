export type PriorityLevel = 'high' | 'medium' | 'low';

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  priority: PriorityLevel;
  createdAt: string;
}

export interface PlanBlock {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  title: string;
  done: boolean;
}

export interface LocalNote {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface TimetableSlot {
  id: string;
  day: Weekday;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subject: string;
  note?: string;
}

export interface LocalReminder {
  id: string;
  title: string;
  dueAt: string; // ISO string
  dismissed: boolean;
}

export interface QuickLink {
  id: string;
  label: string;
  url: string;
}

export interface FocusStats {
  totalSessions: number;
  totalMinutes: number;
  dailyLog: Record<string, number>; // YYYY-MM-DD -> minutes
}

export interface ProductivityData {
  todos: TodoItem[];
  planBlocks: PlanBlock[];
  notes: LocalNote[];
  timetable: TimetableSlot[];
  reminders: LocalReminder[];
  quickLinks: QuickLink[];
  focusStats: FocusStats;
}

export const WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentWeekday(): Weekday {
  const jsDay = new Date().getDay(); // 0 = Sun
  const map: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[jsDay] ?? 'Mon';
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export const DEFAULT_PRODUCTIVITY_DATA: ProductivityData = {
  todos: [],
  planBlocks: [],
  notes: [],
  timetable: [],
  reminders: [],
  quickLinks: [
    { id: 'default-scholar', label: 'Google Scholar', url: 'https://scholar.google.com/' },
    { id: 'default-github', label: 'GitHub', url: 'https://github.com/' },
    { id: 'default-mdn', label: 'MDN Web Docs', url: 'https://developer.mozilla.org/' },
  ],
  focusStats: {
    totalSessions: 0,
    totalMinutes: 0,
    dailyLog: {},
  },
};

const DB_NAME = 'nexora_productivity_db';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const LS_FALLBACK_KEY = 'nexora_productivity_fallback_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readLocalFallback(): Partial<ProductivityData> {
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as Partial<ProductivityData>) : {};
  } catch {
    return {};
  }
}

function writeLocalFallback(key: keyof ProductivityData, value: unknown) {
  try {
    const current = readLocalFallback();
    const next = { ...current, [key]: value };
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota failures
  }
}

export async function loadProductivityData(): Promise<ProductivityData> {
  try {
    let db: IDBDatabase | null = null;
    db = await openDb();
    const entries = await new Promise<Partial<ProductivityData>>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const keys: Array<keyof ProductivityData> = [
        'todos',
        'planBlocks',
        'notes',
        'timetable',
        'reminders',
        'quickLinks',
        'focusStats',
      ];
      const result: Record<string, unknown> = {};
      let remaining = keys.length;

      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB read error'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB read aborted'));

      for (const k of keys) {
        const req = store.get(k);
        req.onsuccess = () => {
          if (req.result !== undefined) {
            result[k] = req.result;
          }
          remaining -= 1;
          if (remaining === 0) resolve(result as Partial<ProductivityData>);
        };
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read error'));
      }
    }).finally(() => {
      db?.close();
    });

    return {
      todos: Array.isArray(entries.todos) ? entries.todos : DEFAULT_PRODUCTIVITY_DATA.todos,
      planBlocks: Array.isArray(entries.planBlocks)
        ? entries.planBlocks
        : DEFAULT_PRODUCTIVITY_DATA.planBlocks,
      notes: Array.isArray(entries.notes) ? entries.notes : DEFAULT_PRODUCTIVITY_DATA.notes,
      timetable: Array.isArray(entries.timetable)
        ? entries.timetable
        : DEFAULT_PRODUCTIVITY_DATA.timetable,
      reminders: Array.isArray(entries.reminders)
        ? entries.reminders
        : DEFAULT_PRODUCTIVITY_DATA.reminders,
      quickLinks: Array.isArray(entries.quickLinks)
        ? entries.quickLinks
        : DEFAULT_PRODUCTIVITY_DATA.quickLinks,
      focusStats:
        entries.focusStats && typeof entries.focusStats.totalSessions === 'number'
          ? {
              totalSessions: entries.focusStats.totalSessions,
              totalMinutes: entries.focusStats.totalMinutes ?? 0,
              dailyLog: entries.focusStats.dailyLog ?? {},
            }
          : DEFAULT_PRODUCTIVITY_DATA.focusStats,
    };
  } catch {
    const fallback = readLocalFallback();
    return {
      todos: Array.isArray(fallback.todos) ? fallback.todos : DEFAULT_PRODUCTIVITY_DATA.todos,
      planBlocks: Array.isArray(fallback.planBlocks)
        ? fallback.planBlocks
        : DEFAULT_PRODUCTIVITY_DATA.planBlocks,
      notes: Array.isArray(fallback.notes) ? fallback.notes : DEFAULT_PRODUCTIVITY_DATA.notes,
      timetable: Array.isArray(fallback.timetable)
        ? fallback.timetable
        : DEFAULT_PRODUCTIVITY_DATA.timetable,
      reminders: Array.isArray(fallback.reminders)
        ? fallback.reminders
        : DEFAULT_PRODUCTIVITY_DATA.reminders,
      quickLinks: Array.isArray(fallback.quickLinks)
        ? fallback.quickLinks
        : DEFAULT_PRODUCTIVITY_DATA.quickLinks,
      focusStats:
        fallback.focusStats && typeof fallback.focusStats.totalSessions === 'number'
          ? fallback.focusStats
          : DEFAULT_PRODUCTIVITY_DATA.focusStats,
    };
  }
}

export async function saveProductivityKey<K extends keyof ProductivityData>(
  key: K,
  value: ProductivityData[K],
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB write error'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB write aborted'));
      };
    });
  } catch {
    writeLocalFallback(key, value);
  }
}
