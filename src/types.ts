export type ProviderName = 'gemini';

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
  description?: string;
  provider: ProviderName;
  isFree: boolean;
  badge?: string;
}

export interface PaidTierModelInfo {
  id: string;
  label: string;
  note: string;
}

export interface ModelsCatalog {
  modes: AssistantMode[];
  gemini: {
    configured: boolean;
    defaultModel: string;
    models: ModelOption[];
    paidTierInfo?: PaidTierModelInfo[];
  };
}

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

export interface AnswerMeta {
  managerProvider?: string;
  managerModel?: string;
  sources?: string[];
  note?: string;
  taskType?: TaskType;
  taskLabel?: string;
  responseMode?: ResponseMode;
  usedUrlContext?: boolean;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  synthesisMeta?: AnswerMeta | null;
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
}

export interface PendingAttachment {
  name: string;
  mimeType: string;
  base64: string;
  size: number;
}

export type ThemeId = 'paper' | 'midnight' | 'system' | 'matcha' | 'dusk';

export interface StudyStats {
  streakDays: number;
  questionsThisWeek: number;
  totalQuestions: number;
}

export type ToolId =
  | 'summarizer'
  | 'grammar'
  | 'email'
  | 'translator'
  | 'simplifier'
  | 'notes'
  | 'quiz'
  | 'resume';

export interface ToolFieldConfig {
  key: string;
  label: string;
  type: 'textarea' | 'text' | 'select';
  placeholder?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
  defaultValue?: string;
  rows?: number;
}

export interface ToolDefinition {
  id: ToolId;
  index: string;
  name: string;
  shortDesc: string;
  category: 'Writing' | 'Study' | 'Career';
  preferredModel: string;
  submitLabel: string;
  outputTitle: string;
  fields: ToolFieldConfig[];
}
