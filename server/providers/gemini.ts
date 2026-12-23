import { GoogleGenAI } from '@google/genai';
import {
  extractUrls,
  isRateLimitError,
  isTransientError,
  type GeminiSelection,
  type GeminiThinkingLevel,
  type ModelOption,
  type ModelQueryInput,
  type ProviderResponse,
} from './types.ts';

export const GEMINI_MODELS: ModelOption[] = [
  {
    id: 'auto',
    label: 'Auto (Recommended)',
    description:
      'Automatically picks the fastest and smartest Gemini model for each question—Flash Lite for speed, Helium for deep math, code, writing, PDFs, and web links.',
    provider: 'gemini',
    isFree: true,
    badge: 'Smart routing',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    description: 'Sub-second responses for quick answers, definitions, summaries, and flashcards.',
    provider: 'gemini',
    isFree: true,
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    description: 'Balanced intelligence with adaptive thinking for math, coding, essays, PDFs, images, and linked URLs.',
    provider: 'gemini',
    isFree: true,
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Alternative Gemini 4 model. Automatically falls back to Helium during high-demand spikes.',
    provider: 'gemini',
    isFree: true,
  },
];

export const PAID_TIER_MODELS_INFO = [
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', note: 'Advanced reasoning, coding & STEM' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', note: 'Deepest architectural & scientific reasoning' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon', note: 'Specialized high-depth tasks' },
];

const ALLOWED_GEMINI_SELECTIONS = new Set<string>(GEMINI_MODELS.map((m) => m.id));

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env['GEMINI_API_KEY']?.trim());
}

export function resolveGeminiSelection(requested?: string | null): GeminiSelection {
  const candidate = requested?.trim();
  if (candidate && ALLOWED_GEMINI_SELECTIONS.has(candidate)) {
    return candidate as GeminiSelection;
  }
  return 'auto';
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey) return null;
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function getSafeThinkingLevel(
  modelId: string,
  requested?: GeminiThinkingLevel,
): GeminiThinkingLevel | undefined {
  if (!requested) return undefined;
  if (modelId === 'gemini-3.5-flash-lite') {
    return 'minimal';
  }
  if (modelId === 'gemini-4-hydrogen') {
    // gemini-4-* does NOT accept 'minimal' (returns 400)
    return requested === 'minimal' ? 'low' : requested;
  }
  return requested;
}

function extractCitationsFromSteps(steps: unknown): string[] {
  const urls: string[] = [];
  if (!Array.isArray(steps)) return urls;
  for (const step of steps) {
    if (step && typeof step === 'object' && (step as { type?: string }).type === 'model_output') {
      const content = (step as { content?: unknown }).content;
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block && typeof block === 'object' && (block as { type?: string }).type === 'text') {
            const annotations = (block as { annotations?: unknown }).annotations;
            if (Array.isArray(annotations)) {
              for (const ann of annotations) {
                if (
                  ann &&
                  typeof ann === 'object' &&
                  (ann as { type?: string }).type === 'url_citation' &&
                  typeof (ann as { url?: unknown }).url === 'string'
                ) {
                  const candidate = (ann as { url: string }).url;
                  try {
                    const parsed = new URL(candidate);
                    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
                      urls.push(candidate);
                    }
                  } catch {
                    // Skip invalid citation URL
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  return Array.from(new Set(urls)).slice(0, 12);
}

function buildContentBlocks(input: ModelQueryInput): Array<Record<string, unknown>> {
  const contentBlocks: Array<Record<string, unknown>> = [];

  if (input.history.length > 0) {
    const recent = input.history.slice(-6);
    const transcript = recent
      .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.content}`)
      .join('\n\n');
    contentBlocks.push({
      type: 'text',
      text: `Recent conversation context:\n${transcript}\n\n---\nCurrent question:`,
    });
  }

  if (input.attachment) {
    if (input.attachment.mimeType === 'application/pdf') {
      contentBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: input.attachment.base64,
      });
    } else if (input.attachment.mimeType.startsWith('image/')) {
      contentBlocks.push({
        type: 'image',
        mime_type: input.attachment.mimeType,
        data: input.attachment.base64,
      });
    } else if (input.attachment.extractedText) {
      contentBlocks.push({
        type: 'text',
        text: `Attached file "${input.attachment.name}":\n\n${input.attachment.extractedText.slice(0, 24000)}`,
      });
    }
  }

  contentBlocks.push({
    type: 'text',
    text: input.prompt,
  });

  return contentBlocks;
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new Error('Request aborted'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new Error('Request aborted'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (res) => {
        signal.removeEventListener('abort', onAbort);
        resolve(res);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

export async function queryGemini(
  input: ModelQueryInput,
  slotId = 'gemini-1',
): Promise<ProviderResponse & { transient?: boolean }> {
  const start = Date.now();
  const modelId = input.modelId;
  const client = getGeminiClient();

  if (!client) {
    return {
      slotId,
      provider: 'gemini',
      label: 'Google Gemini',
      modelId,
      status: 'unconfigured',
      error: 'GEMINI_API_KEY is not configured on the server.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }

  try {
    const contentBlocks = buildContentBlocks(input);
    const thinkingLevel = getSafeThinkingLevel(modelId, input.thinkingLevel);

    const basePayload: Record<string, unknown> = {
      model: modelId,
      input: contentBlocks as unknown as string,
      system_instruction: input.systemInstruction,
      store: false,
    };

    if (thinkingLevel) {
      basePayload['generation_config'] = { thinking_level: thinkingLevel };
    }

    if (input.useUrlContext) {
      basePayload['tools'] = [{ type: 'url_context' }];
    }

    if (input.signal?.aborted) {
      throw new Error('Request aborted');
    }

    // Streaming path (real-time tokens to the UI)
    if (input.onDelta) {
      const stream = await raceWithAbort(
        client.interactions.create({
          ...(basePayload as Parameters<typeof client.interactions.create>[0]),
          stream: true,
        }),
        input.signal,
      );

      let fullText = '';
      const stepSources: string[] = [];

      for await (const event of stream as AsyncIterable<Record<string, unknown>>) {
        if (input.signal?.aborted) {
          throw new Error('Request aborted');
        }
        const eventType = event['event_type'];
        if (eventType === 'step.delta') {
          const delta = event['delta'] as { type?: string; text?: string } | undefined;
          if (delta?.type === 'text' && delta.text) {
            fullText += delta.text;
            input.onDelta(delta.text);
          }
        } else if (eventType === 'interaction.completed') {
          const interaction = event['interaction'] as { steps?: unknown } | undefined;
          if (interaction?.steps) {
            stepSources.push(...extractCitationsFromSteps(interaction.steps));
          }
        }
      }

      const text = fullText.trim();
      if (!text) {
        return {
          slotId,
          provider: 'gemini',
          label: 'Google Gemini',
          modelId,
          status: 'error',
          error: 'Gemini returned an empty response.',
          latencyMs: Date.now() - start,
          sources: [],
          transient: true,
        };
      }

      return {
        slotId,
        provider: 'gemini',
        label: 'Google Gemini',
        modelId,
        status: 'ok',
        text,
        latencyMs: Date.now() - start,
        sources: Array.from(new Set([...stepSources, ...extractUrls(text)])).slice(0, 12),
      };
    }

    // Non-streaming path (used by /api/chat and fallback checks)
    const interaction = (await raceWithAbort(
      client.interactions.create({
        ...(basePayload as Parameters<typeof client.interactions.create>[0]),
        stream: false,
      }),
      input.signal,
    )) as { output_text?: string; steps?: unknown };

    const text = interaction.output_text?.trim() ?? '';
    if (!text) {
      return {
        slotId,
        provider: 'gemini',
        label: 'Google Gemini',
        modelId,
        status: 'error',
        error: 'Gemini returned an empty response.',
        latencyMs: Date.now() - start,
        sources: [],
        transient: true,
      };
    }

    const citationSources = extractCitationsFromSteps(interaction.steps);
    const mergedSources = Array.from(new Set([...citationSources, ...extractUrls(text)])).slice(0, 12);

    return {
      slotId,
      provider: 'gemini',
      label: 'Google Gemini',
      modelId,
      status: 'ok',
      text,
      latencyMs: Date.now() - start,
      sources: mergedSources,
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const statusCode =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : undefined;
    const isAbort =
      rawMsg.toLowerCase().includes('abort') ||
      rawMsg.toLowerCase().includes('timeout');
    const rateLimited = isRateLimitError(statusCode, rawMsg);
    const transient = isTransientError(statusCode, rawMsg);

    return {
      slotId,
      provider: 'gemini',
      label: 'Google Gemini',
      modelId,
      status: isAbort ? 'timeout' : rateLimited ? 'rate_limited' : 'error',
      error: rateLimited
        ? 'Gemini free-tier quota or rate limit was reached. Please wait a moment and retry.'
        : isAbort
          ? 'Gemini took too long to respond. Please retry.'
          : transient
            ? 'This Gemini model is briefly busy. Trying another model automatically.'
            : 'Gemini could not complete this request. Please retry in a moment.',
      latencyMs: Date.now() - start,
      sources: [],
      transient: transient || rateLimited || isAbort,
    };
  }
}
