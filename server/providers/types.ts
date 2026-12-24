export type ProviderName = 'gemini';

export type GeminiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export type GeminiSelection =
  | 'auto'
  | 'gemini-3.5-flash-lite'
  | 'gemini-helium'
  | 'gemini-4-hydrogen';

export type ResponseMode = 'auto' | 'quick' | 'detailed';

export type TaskType =
  | 'general'
  | 'explanation'
  | 'study'
  | 'research'
  | 'document'
  | 'writing'
  | 'comparison'
  | 'planning'
  | 'coding'
  | 'brainstorming';

export type AssistantModeId =
  | 'general'
  | 'assignment'
  | 'project'
  | 'research'
  | 'coding'
  | 'pdf';

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  base64: string;
  size: number;
  extractedText?: string;
}

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ModelQueryInput {
  prompt: string;
  systemInstruction: string;
  history: ConversationTurn[];
  attachment?: AttachmentPayload | null;
  modelId: string;
  thinkingLevel?: GeminiThinkingLevel;
  useUrlContext?: boolean;
  signal?: AbortSignal;
  onDelta?: (textDelta: string) => void;
}

export interface ModelOption {
  id: GeminiSelection;
  label: string;
  description?: string;
  provider: ProviderName;
  isFree: boolean;
  badge?: string;
}

export interface RouteDecision {
  modelId: 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen';
  thinkingLevel?: GeminiThinkingLevel;
  useUrlContext: boolean;
  reason: string;
  label: string;
  taskType: TaskType;
  taskLabel: string;
  responseMode: ResponseMode;
}

export interface ProviderResponse {
  slotId: string;
  provider: ProviderName;
  label: string;
  modelId: string;
  status: 'ok' | 'error' | 'rate_limited' | 'unconfigured' | 'timeout';
  text?: string;
  error?: string;
  latencyMs: number;
  sources: string[];
  routeReason?: string;
  fallbackUsed?: boolean;
}

export interface GeminiRunResult {
  finalAnswer: string;
  modelId: string;
  routeLabel: string;
  routeReason: string;
  taskType: TaskType;
  taskLabel: string;
  responseMode: ResponseMode;
  status: ProviderResponse['status'];
  sources: string[];
  latencyMs: number;
  usedUrlContext: boolean;
  fallbackUsed: boolean;
  response: ProviderResponse;
}

export function extractUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s)>"'\]]+/g) ?? [];
  const cleaned = matches
    .map((u) => u.replace(/[.,;:!?]+$/, ''))
    .filter((u) => {
      try {
        const parsed = new URL(u);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    });
  return Array.from(new Set(cleaned)).slice(0, 12);
}

export function isRateLimitError(status?: number, message = ''): boolean {
  if (status === 429) return true;
  const lower = message.toLowerCase();
  return (
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('too many requests')
  );
}

export function isTransientError(status?: number, message = ''): boolean {
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const lower = message.toLowerCase();
  return (
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable') ||
    lower.includes('try again later')
  );
}
