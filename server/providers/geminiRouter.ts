import type {
  AssistantModeId,
  AttachmentPayload,
  GeminiSelection,
  ResponseMode,
  RouteDecision,
  TaskType,
} from './types.ts';
import { extractUrls } from './types.ts';

const DEEP_REASONING_RE =
  /\b(derive|derivation|proof|prove|theorem|eigenvalue|eigenvector|integral|derivative|differential|matrix|quadratic|polynomial|equation|solve|calculate|probability|variance|statistics|algorithm|complexity|big[- ]?o|debug|refactor|architecture|system design|schema|sql|regex|typescript|javascript|python|java|c\+\+|rust|react|node|express|api|docker|kubernetes|security|vulnerability|audit|trade-?off|benchmark)\b/i;

const CODE_HINT_RE =
  /```|function\s+\w+|const\s+\w+\s*=|class\s+\w+|def\s+\w+|SELECT\s+.+FROM|Error:|TypeError|SyntaxError|ReferenceError|Exception:/i;

const COMPARISON_RE =
  /\b(compare|comparison|vs\.?|versus|difference between|pros and cons|which is better|trade-?offs)\b/i;

const PLANNING_RE =
  /\b(plan|roadmap|timeline|schedule|timetable|milestone|itinerary|checklist|week[- ]by[- ]week|day[- ]by[- ]day|steps to|action plan|sprint)\b/i;

const BRAINSTORM_RE =
  /\b(brainstorm|ideas for|suggest\s+\d+|creative ways|concepts for|name ideas|title ideas|topics for|startup ideas|project ideas)\b/i;

const STUDY_RE =
  /\b(study|exam|quiz|mcq|flashcard|revision|revise|viva|homework|assignment|rubric|syllabus|chapter|notes|lecture|midterm|finals|practice questions)\b/i;

const RESEARCH_RE =
  /\b(research|literature review|thesis|citation|cite|sources|evidence|methodology|paper|survey|latest|recent|current|news|trend|statistics|studies show)\b/i;

const WRITING_RE =
  /\b(write|draft|essay|report|email|cover letter|resume|cv|article|blog|rewrite|proofread|grammar|polish|summarize|summary|paraphrase|translate|letter|caption|bio)\b/i;

const EXPLANATION_RE =
  /\b(explain|how does|how do|why does|why is|eli5|in simple words|plain language|break down|walk me through|what is the concept|help me understand)\b/i;

const QUICK_PROMPT_RE =
  /^(what is|what's|who is|who was|when did|when is|where is|define|meaning of|translate|synonym|antonym|eli5|hi|hello|hey|thanks|thank you|give me \d+ (quick|short)|list \d+)\b/i;

const TASK_LABELS: Record<TaskType, string> = {
  general: 'General answer',
  explanation: 'Explanation',
  study: 'Study help',
  research: 'Research',
  document: 'Document analysis',
  writing: 'Writing & draft',
  comparison: 'Comparison',
  planning: 'Planning',
  coding: 'Coding',
  brainstorming: 'Brainstorming',
};

const MODEL_LABELS: Record<'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen', string> = {
  'gemini-3.5-flash-lite': 'Gemini 3.5 Flash Lite',
  'gemini-helium': 'Gemini Helium',
  'gemini-4-hydrogen': 'Gemini 4 Hydrogen',
};

export function detectTaskType(params: {
  prompt: string;
  mode: AssistantModeId;
  attachment?: AttachmentPayload | null;
}): { taskType: TaskType; taskLabel: string } {
  const prompt = params.prompt.trim();

  if (params.attachment || params.mode === 'pdf') {
    return { taskType: 'document', taskLabel: TASK_LABELS.document };
  }
  if (params.mode === 'coding' || CODE_HINT_RE.test(prompt) || /\b(debug|refactor|typescript|javascript|python|java|c\+\+|sql|regex|api|algorithm|function)\b/i.test(prompt)) {
    return { taskType: 'coding', taskLabel: TASK_LABELS.coding };
  }
  if (COMPARISON_RE.test(prompt)) {
    return { taskType: 'comparison', taskLabel: TASK_LABELS.comparison };
  }
  if (PLANNING_RE.test(prompt) || params.mode === 'project') {
    return { taskType: 'planning', taskLabel: TASK_LABELS.planning };
  }
  if (BRAINSTORM_RE.test(prompt)) {
    return { taskType: 'brainstorming', taskLabel: TASK_LABELS.brainstorming };
  }
  if (params.mode === 'research' || extractUrls(prompt).length > 0 || RESEARCH_RE.test(prompt)) {
    return { taskType: 'research', taskLabel: TASK_LABELS.research };
  }
  if (params.mode === 'assignment' || STUDY_RE.test(prompt)) {
    return { taskType: 'study', taskLabel: TASK_LABELS.study };
  }
  if (WRITING_RE.test(prompt)) {
    return { taskType: 'writing', taskLabel: TASK_LABELS.writing };
  }
  if (EXPLANATION_RE.test(prompt)) {
    return { taskType: 'explanation', taskLabel: TASK_LABELS.explanation };
  }
  return { taskType: 'general', taskLabel: TASK_LABELS.general };
}

export function getResponseModeInstruction(responseMode: ResponseMode): string {
  if (responseMode === 'quick') {
    return '\n\nResponse length preference: QUICK. Give a direct, concise answer right away (short bullets or 1–2 tight paragraphs). Skip background filler.';
  }
  if (responseMode === 'detailed') {
    return '\n\nResponse length preference: DETAILED. Start with a crisp direct answer, then provide thorough structure, examples, edge cases, and clear takeaways.';
  }
  return '';
}

export function getTaskInstruction(taskType: TaskType): string {
  switch (taskType) {
    case 'comparison':
      return '\n\nTask formatting: Use a clean Markdown comparison table when comparing 2+ options, followed by a short recommendation based on trade-offs.';
    case 'planning':
      return '\n\nTask formatting: Organize the plan into clear stages or time blocks with concrete next steps.';
    case 'brainstorming':
      return '\n\nTask formatting: Group distinct, practical ideas concisely with a one-line rationale for each.';
    case 'study':
      return '\n\nTask formatting: Teach clearly with plain language, key definitions, and a brief worked example when helpful.';
    case 'research':
      return '\n\nTask formatting: Lead with a direct summary, highlight key findings, and separate established facts from uncertainty or gaps. Only cite URLs that actually exist in provided context.';
    case 'document':
      return '\n\nTask formatting: Base claims strictly on the attached file. Clearly separate quotes/facts extracted from the file from additional explanation.';
    case 'writing':
      return '\n\nTask formatting: Deliver a clean, ready-to-edit draft first with minimal meta-commentary.';
    default:
      return '';
  }
}

/**
 * Automatically chooses the fastest, most accurate free-tier Gemini model,
 * detected task capability, and thinking depth. Zero extra latency (pure rule router).
 */
export function selectGeminiRoute(params: {
  prompt: string;
  mode: AssistantModeId;
  attachment?: AttachmentPayload | null;
  requestedModel?: string | null;
  responseMode?: ResponseMode | null;
}): RouteDecision {
  const prompt = params.prompt.trim();
  const useUrlContext = extractUrls(prompt).length > 0;
  const requested = (params.requestedModel?.trim() || 'auto') as GeminiSelection;
  const responseMode: ResponseMode =
    params.responseMode === 'quick' || params.responseMode === 'detailed'
      ? params.responseMode
      : 'auto';
  const { taskType, taskLabel } = detectTaskType({
    prompt,
    mode: params.mode,
    attachment: params.attachment,
  });

  // Respect explicit user model overrides when chosen in Settings
  if (requested === 'gemini-3.5-flash-lite') {
    return {
      modelId: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
      useUrlContext: false,
      reason: 'Selected for fastest response',
      label: MODEL_LABELS['gemini-3.5-flash-lite'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  if (requested === 'gemini-4-hydrogen') {
    return {
      modelId: 'gemini-4-hydrogen',
      thinkingLevel: responseMode === 'detailed' ? 'high' : 'medium',
      useUrlContext,
      reason: 'Selected Gemini 4 Hydrogen',
      label: MODEL_LABELS['gemini-4-hydrogen'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  if (requested === 'gemini-helium') {
    const needsDeep =
      responseMode === 'detailed' ||
      taskType === 'coding' ||
      taskType === 'research' ||
      DEEP_REASONING_RE.test(prompt);
    return {
      modelId: 'gemini-helium',
      thinkingLevel: needsDeep ? 'high' : 'medium',
      useUrlContext,
      reason: needsDeep ? 'Deep reasoning mode' : 'Balanced quality & speed',
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // --- AUTOMATIC ROUTING ('auto') ---
  // 1. Attachments (PDFs, images, spreadsheets, docs) -> Helium (medium) for fidelity
  if (params.attachment) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: responseMode === 'detailed' ? 'high' : 'medium',
      useUrlContext,
      reason: 'Reading attached document or image',
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 2. URL links in the prompt -> Helium + url_context tool
  if (useUrlContext) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'medium',
      useUrlContext: true,
      reason: 'Reading linked webpage content',
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 3. Explicit Quick mode override -> Flash Lite for snappy answers
  if (responseMode === 'quick') {
    return {
      modelId: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
      useUrlContext: false,
      reason: 'Quick reply selected',
      label: MODEL_LABELS['gemini-3.5-flash-lite'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 4. Explicit Detailed mode override -> Helium with high reasoning depth
  if (responseMode === 'detailed') {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'high',
      useUrlContext: false,
      reason: 'Detailed depth selected',
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 5. Math, proofs, coding, debugging, deep analysis -> Helium (high thinking)
  if (
    taskType === 'coding' ||
    DEEP_REASONING_RE.test(prompt) ||
    CODE_HINT_RE.test(prompt)
  ) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'high',
      useUrlContext: false,
      reason: 'Deep reasoning for code and problem solving',
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 6. Structured comparisons, research, plans, writing, study, or longer prompts -> Helium (medium)
  if (
    taskType === 'research' ||
    taskType === 'comparison' ||
    taskType === 'planning' ||
    taskType === 'writing' ||
    taskType === 'study' ||
    prompt.length > 240
  ) {
    return {
      modelId: 'gemini-helium',
      thinkingLevel: 'medium',
      useUrlContext: false,
      reason: `${taskLabel} · balanced depth`,
      label: MODEL_LABELS['gemini-helium'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // 7. Short quick lookups, greetings, definitions, simple Q&A -> Flash Lite
  if (prompt.length <= 180 || QUICK_PROMPT_RE.test(prompt)) {
    return {
      modelId: 'gemini-3.5-flash-lite',
      thinkingLevel: 'minimal',
      useUrlContext: false,
      reason: 'Fast response for straightforward question',
      label: MODEL_LABELS['gemini-3.5-flash-lite'],
      taskType,
      taskLabel,
      responseMode,
    };
  }

  // Default balanced path
  return {
    modelId: 'gemini-helium',
    thinkingLevel: 'medium',
    useUrlContext: false,
    reason: 'Balanced speed and clarity',
    label: MODEL_LABELS['gemini-helium'],
    taskType,
    taskLabel,
    responseMode,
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
