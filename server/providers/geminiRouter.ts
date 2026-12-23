import type {
  AssistantModeId,
  AttachmentPayload,
  GeminiSelection,
  RouteDecision,
} from './types.ts';
import { extractUrls } from './types.ts';

const DEEP_REASONING_RE =
  /\b(derive|derivation|proof|prove|theorem|eigenvalue|eigenvector|integral|derivative|differential|matrix|quadratic|polynomial|equation|solve|calculate|probability|variance|statistics|algorithm|complexity|big[- ]?o|debug|refactor|architecture|system design|schema|sql|regex|typescript|javascript|python|java|c\+\+|rust|react|node|express|api|docker|kubernetes|security|vulnerability|audit|trade-?off|compare\s+.+\s+vs|benchmark)\b/i;

const CODE_HINT_RE =
  /```|function\s+\w+|const\s+\w+\s*=|class\s+\w+|def\s+\w+|SELECT\s+.+FROM|Error:|TypeError|SyntaxError|ReferenceError|Exception:/i;

const WRITING_OR_STUDY_RE =
  /\b(essay|report|outline|literature review|research|thesis|capstone|project plan|roadmap|timeline|milestone|proposal|cover letter|resume|email|article|blog|publish|study plan|chapter|notes|revision|summarize|summary|analyze|analysis|critique|rubric|assignment)\b/i;

const QUICK_PROMPT_RE =
  /^(what is|what's|who is|who was|when did|when is|where is|define|meaning of|translate|synonym|antonym|eli5|hi|hello|hey|thanks|thank you|give me \d+ (quick|short)|list \d+)\b/i;

const MODEL_LABELS: Record<'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen', string> = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-helium': 'Gemini Helium',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
};

/**
 * Automatically chooses the fastest, most accurate free-tier Gemini model
 * and thinking depth for each request. Zero extra latency (pure rule router).
 */
export function selectGeminiRoute(params: {
  prompt: string;
  mode: AssistantModeId;
  attachment?: AttachmentPayload | null;
  requestedModel?: string | null;
}): RouteDecision {
  const prompt = params.prompt.trim();
  const useUrlContext = extractUrls(prompt).length > 0;
  const requested = (params.requestedModel?.trim() || 'auto') as GeminiSelection;

  // Respect explicit user overrides when chosen in Settings
  if (requested === 'gemini-3.5-flash-lite') {
    return {
      modelId: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
      useUrlContext: false, // keep Flash Lite ultra-fast without extra tool turns
      reason: 'Selected for fastest response',
      label: MODEL_LABELS['gemini-3.5-flash-lite'],
    };
  }

  if (requested === 'gemini-4-hydrogen') {
    return {
      modelId: 'gemini-4-hydrogen',
      thinkingLevel: 'medium',
      useUrlContext,
      reason: 'Selected Gemini 4 Hydrogen',
      label: MODEL_LABELS['gemini-4-hydrogen'],
    };
  }

  if (requested === 'gemini-helium') {
    const needsDeep =
      params.mode === 'coding' ||
      params.mode === 'research' ||
      DEEP_REASONING_RE.test(prompt) ||
      CODE_HINT_RE.test(prompt);
    return {
      modelId: 'gemini-helium',
      thinkingLevel: needsDeep ? 'high' : 'medium',
      useUrlContext,
      reason: needsDeep ? 'Deep reasoning mode' : 'Balanced quality & speed',
      label: MODEL_LABELS['gemini-helium'],
    };
  }

  // --- AUTOMATIC ROUTING ('auto') ---
  // 1. Attachments (PDFs, images, spreadsheets, docs) -> Helium (medium) for fidelity
  if (params.attachment) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'medium',
      useUrlContext,
      reason: 'Selected for document and visual analysis',
      label: MODEL_LABELS['gemini-helium'],
    };
  }

  // 2. URL links in the prompt -> Helium + url_context tool
  if (useUrlContext) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'medium',
      useUrlContext: true,
      reason: 'Selected to read linked webpage content',
      label: MODEL_LABELS['gemini-helium'],
    };
  }

  // 3. Math, proofs, coding, debugging, deep analysis -> Helium (high thinking)
  if (
    params.mode === 'coding' ||
    DEEP_REASONING_RE.test(prompt) ||
    CODE_HINT_RE.test(prompt)
  ) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'high',
      useUrlContext: false,
      reason: 'Deep reasoning for problem solving and code',
      label: MODEL_LABELS['gemini-helium'],
    };
  }

  // 4. Essays, structured research, project plans, assignments, long prompts -> Helium (medium)
  if (
    params.mode === 'research' ||
    params.mode === 'project' ||
    params.mode === 'assignment' ||
    params.mode === 'pdf' ||
    prompt.length > 260 ||
    WRITING_OR_STUDY_RE.test(prompt)
  ) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'medium',
      useUrlContext: false,
      reason: 'Balanced writing depth and structure',
      label: MODEL_LABELS['gemini-helium'],
    };
  }

  // 5. Short quick lookups, greetings, definitions, simple Q&A -> Flash Lite (sub-second!)
  if (prompt.length <= 180 || QUICK_PROMPT_RE.test(prompt)) {
    return {
      modelId: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
      useUrlContext: false,
      reason: 'Fastest model for quick answers',
      label: MODEL_LABELS['gemini-3.5-flash-lite'],
    };
  }

  // Default balanced path
  return {
    modelId: 'gemini-helium',
    thinkingLevel: 'medium',
    useUrlContext: false,
    reason: 'Balanced speed and clarity',
    label: MODEL_LABELS['gemini-helium'],
  };
}

/**
 * Returns an ordered fallback chain if the primary model experiences
 * high demand (503) or temporary quota/availability errors.
 */
export function getFallbackModels(
  primary: 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen',
): Array<'gemini-3.5-flash-lite' | 'gemini-helium'> {
  if (primary === 'gemini-4-hydrogen') {
    return ['gemini-helium', 'gemini-3.5-flash-lite'];
  }
  if (primary === 'gemini-helium') {
    return ['gemini-3.5-flash-lite'];
  }
  return ['gemini-helium'];
}
