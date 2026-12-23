import type { ChatMessage, Conversation } from '../types.ts';

export interface ChatFolder {
  id: string;
  name: string;
  createdAt: string;
}

export interface BookmarkedAnswer {
  id: string;
  messageId: number;
  conversationId: number | null;
  conversationTitle: string;
  content: string;
  createdAt: string;
}

export interface ChatWorkspaceState {
  pinnedIds: number[];
  folders: ChatFolder[];
  folderMap: Record<string, string>; // conversationId -> folderId
  bookmarks: BookmarkedAnswer[];
  cachedConversations: Conversation[];
  cachedMessages: Record<string, ChatMessage[]>; // conversationId -> messages
}

export const DEFAULT_CHAT_WORKSPACE: ChatWorkspaceState = {
  pinnedIds: [],
  folders: [],
  folderMap: {},
  bookmarks: [],
  cachedConversations: [],
  cachedMessages: {},
};

const DB_NAME = 'nexora_chat_workspace_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const FALLBACK_KEY = 'nexora_chat_workspace_fallback_v1';

export function makeFolderId(): string {
  return `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function readFallback(): ChatWorkspaceState {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return DEFAULT_CHAT_WORKSPACE;
    const parsed = JSON.parse(raw) as Partial<ChatWorkspaceState>;
    return { ...DEFAULT_CHAT_WORKSPACE, ...parsed };
  } catch {
    return DEFAULT_CHAT_WORKSPACE;
  }
}

function writeFallback(key: keyof ChatWorkspaceState, value: unknown) {
  try {
    const current = readFallback();
    const next = { ...current, [key]: value };
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable
  }
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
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

export async function loadChatWorkspace(): Promise<ChatWorkspaceState> {
  try {
    const db = await openWorkspaceDb();
    return await new Promise<ChatWorkspaceState>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const keys = Object.keys(DEFAULT_CHAT_WORKSPACE) as Array<keyof ChatWorkspaceState>;
      const result: ChatWorkspaceState = { ...DEFAULT_CHAT_WORKSPACE };
      let remaining = keys.length;

      for (const k of keys) {
        const req = store.get(k);
        req.onsuccess = () => {
          if (req.result !== undefined && req.result !== null) {
            (result as unknown as Record<string, unknown>)[k] = req.result;
          }
          remaining -= 1;
          if (remaining === 0) {
            db.close();
            resolve(result);
          }
        };
        req.onerror = () => {
          remaining -= 1;
          if (remaining === 0) {
            db.close();
            resolve(result);
          }
        };
      }
      tx.onerror = () => {
        db.close();
        resolve(result);
      };
      tx.onabort = () => {
        db.close();
        resolve(result);
      };
    });
  } catch {
    return readFallback();
  }
}

export async function saveChatWorkspaceKey<K extends keyof ChatWorkspaceState>(
  key: K,
  value: ChatWorkspaceState[K],
): Promise<void> {
  try {
    const db = await openWorkspaceDb();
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
        reject(tx.error ?? new Error('IndexedDB write failed'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('IndexedDB write aborted'));
      };
    });
  } catch {
    writeFallback(key, value);
  }
}
