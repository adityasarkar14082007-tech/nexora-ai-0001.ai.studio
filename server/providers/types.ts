export type ProviderName = 'gemini' | 'groq' | 'openrouter';

export type AssistantModeId =
  | 'general'
  | 'assignment'
  | 'project'
  | 'research'
  | 'coding'
  | 'pdf'
  | 'image';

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
  signal?: AbortSignal;
}

export interface ModelOption {
  id: string;
  label: string;
  provider: ProviderName;
  isFree: boolean;
  contextLength?: number;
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
}

export interface SynthesisResult {
  finalAnswer: string;
  managerProvider: 'gemini' | 'groq' | 'none';
  managerModel: string;
  disagreements: string[];
  uncertainties: string[];
  unsupportedClaims: string[];
  sources: string[];
  succeededCount: number;
  totalCount: number;
  note?: string;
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
