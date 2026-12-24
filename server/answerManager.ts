import { formatForHandwrittenNotes } from './formatNotes.ts';
import { queryGemini } from './providers/gemini.ts';
import {
  getFallbackModels,
  getResponseModeInstruction,
  getTaskInstruction,
  selectGeminiRoute,
} from './providers/geminiRouter.ts';
import {
  extractUrls,
  type AssistantModeId,
  type AttachmentPayload,
  type ConversationTurn,
  type GeminiRunResult,
  type ResponseMode,
  type RouteDecision,
} from './providers/types.ts';

const PRIMARY_TIMEOUT_MS = 28_000;
const HYDROGEN_TIMEOUT_MS = 10_000; // Fail fast on 503 spikes so fallback feels instant
const FALLBACK_TIMEOUT_MS = 22_000;

export interface RunGeminiOptions {
  prompt: string;
  mode: AssistantModeId;
  systemInstruction: string;
  history: ConversationTurn[];
  attachment?: AttachmentPayload | null;
  geminiModel?: string | null;
  responseMode?: ResponseMode | null;
  onRoute?: (route: RouteDecision) => void;
  onDelta?: (textDelta: string) => void;
  onResetStream?: () => void;
  signal?: AbortSignal;
}

function getModelDisplayName(modelId: string): string {
  if (modelId === 'gemini-3.5-flash-lite') return 'Gemini 3.5 Flash Lite';
  if (modelId === 'gemini-4-hydrogen') return 'Gemini 4 Hydrogen';
  return 'Gemini Helium';
}

export async function runGeminiAssistant(
  options: RunGeminiOptions,
): Promise<GeminiRunResult> {
  const route = selectGeminiRoute({
    prompt: options.prompt,
    mode: options.mode,
    attachment: options.attachment,
    requestedModel: options.geminiModel,
    responseMode: options.responseMode,
  });

  const adaptiveSystemInstruction = `${options.systemInstruction}${getTaskInstruction(route.taskType)}${getResponseModeInstruction(route.responseMode)}`;

  options.onRoute?.(route);

  const attemptModels: Array<{
    modelId: 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen';
    useUrlContext: boolean;
    timeoutMs: number;
    isFallback: boolean;
  }> = [
    {
      modelId: route.modelId,
      useUrlContext: route.useUrlContext,
      timeoutMs: route.modelId === 'gemini-4-hydrogen' ? HYDROGEN_TIMEOUT_MS : PRIMARY_TIMEOUT_MS,
      isFallback: false,
    },
  ];

  // If primary had url_context enabled and fails, allow retry without url_context first
  if (route.useUrlContext) {
    attemptModels.push({
      modelId: route.modelId,
      useUrlContext: false,
      timeoutMs: FALLBACK_TIMEOUT_MS,
      isFallback: true,
    });
  }

  for (const fallbackId of getFallbackModels(route.modelId)) {
    attemptModels.push({
      modelId: fallbackId,
      useUrlContext: false,
      timeoutMs: FALLBACK_TIMEOUT_MS,
      isFallback: true,
    });
  }

  let lastResponse = null;

  for (let i = 0; i < attemptModels.length; i++) {
    const attempt = attemptModels[i];
    if (options.signal?.aborted) break;

    let emittedAny = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attempt.timeoutMs);
    const onParentAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      const response = await queryGemini({
        prompt: options.prompt,
        systemInstruction: adaptiveSystemInstruction,
        history: options.history,
        attachment: options.attachment,
        modelId: attempt.modelId,
        thinkingLevel:
          attempt.modelId === route.modelId ? route.thinkingLevel : undefined,
        useUrlContext: attempt.useUrlContext,
        signal: controller.signal,
        onDelta: options.onDelta
          ? (chunk) => {
              emittedAny = true;
              options.onDelta?.(chunk);
            }
          : undefined,
      });

      lastResponse = response;

      if (response.status === 'ok' && response.text) {
        const cleaned = formatForHandwrittenNotes(response.text);
        const sources = Array.from(
          new Set([...response.sources, ...extractUrls(cleaned)]),
        ).slice(0, 12);

        const actualLabel = getModelDisplayName(attempt.modelId);
        const finalReason = attempt.isFallback
          ? `Switched automatically to ${actualLabel} for reliability`
          : route.reason;

        return {
          finalAnswer: cleaned,
          modelId: attempt.modelId,
          routeLabel: actualLabel,
          routeReason: finalReason,
          taskType: route.taskType,
          taskLabel: route.taskLabel,
          responseMode: route.responseMode,
          status: 'ok',
          sources,
          latencyMs: response.latencyMs,
          usedUrlContext: attempt.useUrlContext,
          fallbackUsed: attempt.isFallback,
          response: {
            ...response,
            text: cleaned,
            sources,
            routeReason: finalReason,
            fallbackUsed: attempt.isFallback,
          },
        };
      }

      // If client already received streamed tokens from a partial run, avoid wiping/repeating silently
      if (emittedAny && response.status !== 'ok' && !options.signal?.aborted) {
        options.onResetStream?.();
      }

      // Do not retry on unconfigured server key, aborted parent request, or non-transient hard errors
      const canRetryWithoutUrl = attempt.useUrlContext;
      if (
        response.status === 'unconfigured' ||
        options.signal?.aborted ||
        (response.status === 'error' && !response.transient && !canRetryWithoutUrl)
      ) {
        break;
      }

      // Notify UI when falling back to a different model
      if (i < attemptModels.length - 1 && (response.transient || canRetryWithoutUrl)) {
        const nextAttempt = attemptModels[i + 1];
        options.onRoute?.({
          modelId: nextAttempt.modelId,
          thinkingLevel: undefined,
          useUrlContext: nextAttempt.useUrlContext,
          reason: `Switching automatically to ${getModelDisplayName(nextAttempt.modelId)}`,
          label: getModelDisplayName(nextAttempt.modelId),
          taskType: route.taskType,
          taskLabel: route.taskLabel,
          responseMode: route.responseMode,
        });
      }
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onParentAbort);
    }
  }

  const finalStatus = lastResponse?.status ?? 'error';
  const fallbackMessage = options.signal?.aborted
    ? 'Request cancelled.'
    : finalStatus === 'unconfigured'
      ? 'Google Gemini is not configured on the server yet. Please check GEMINI_API_KEY in Settings > Secrets.'
      : finalStatus === 'rate_limited'
        ? 'Gemini free-tier quota or rate limit was reached. Please wait a moment and retry.'
        : finalStatus === 'timeout'
          ? 'Gemini took too long to respond. Try a shorter question and send again.'
          : lastResponse?.error || 'Gemini could not complete this request. Please retry in a moment.';

  return {
    finalAnswer: fallbackMessage,
    modelId: lastResponse?.modelId ?? route.modelId,
    routeLabel: getModelDisplayName(lastResponse?.modelId ?? route.modelId),
    routeReason: route.reason,
    taskType: route.taskType,
    taskLabel: route.taskLabel,
    responseMode: route.responseMode,
    status: finalStatus,
    sources: [],
    latencyMs: lastResponse?.latencyMs ?? 0,
    usedUrlContext: false,
    fallbackUsed: false,
    response: lastResponse ?? {
      slotId: 'gemini-1',
      provider: 'gemini',
      label: 'Google Gemini',
      modelId: route.modelId,
      status: 'error',
      error: fallbackMessage,
      latencyMs: 0,
      sources: [],
    },
  };
}
