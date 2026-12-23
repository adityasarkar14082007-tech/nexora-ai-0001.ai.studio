export type ProviderName = 'gemini' | 'groq' | 'openrouter';

export type AssistantModeId =
  | 'general'
  | 'assignment'
  | 'project'
  | 'research'
  | 'coding'
  | 'pdf';

export interface AssistantMode {
  id: AssistantModeId;
  label: string;
  shortLabel: string;
  description: string;
  placeholder: string;
  starterPrompts: string[];
}

export interface ModelOption {
  id: string;
  label: string;
  provider: ProviderName;
  isFree: boolean;
  contextLength?: number;
}

export interface ModelsCatalog {
  modes: AssistantMode[];
  providers: {
    gemini: {
      configured: boolean;
      defaultModel: string;
      models: ModelOption[];
    };
    groq: {
      configured: boolean;
      defaultModel: string;
      models: ModelOption[];
    };
    openrouter: {
      configured: boolean;
      defaultModelA: string;
      defaultModelB: string;
      models: ModelOption[];
    };
  };
}

export interface ModelContribution {
  slotId: string;
  provider: ProviderName;
  label: string;
  modelId: string;
  status: 'ok' | 'error' | 'rate_limited' | 'unconfigured' | 'timeout';
  text?: string;
  error?: string;
  latencyMs: number;
  sources?: string[];
}

export interface SynthesisMeta {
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

export interface ChatMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  modelContributions?: ModelContribution[] | null;
  synthesisMeta?: SynthesisMeta | null;
  createdAt: string;
}

export interface Conversation {
  id: number;
  projectId: number | null;
  title: string;
  mode: AssistantModeId;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: number;
  name: string;
  description: string;
  mode: AssistantModeId;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  geminiModel: string | null;
  groqModel: string | null;
  openrouterModelA: string | null;
  openrouterModelB: string | null;
  managerPreference: 'auto' | 'gemini' | 'groq';
}

export interface PendingAttachment {
  name: string;
  mimeType: string;
  base64: string;
  size: number;
}

export type ThemeId = 'paper' | 'midnight' | 'matcha' | 'dusk';

export interface StudyStats {
  streakDays: number;
  questionsThisWeek: number;
  totalQuestions: number;
}
