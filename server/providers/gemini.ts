import { GoogleGenAI } from '@google/genai';
import {
  extractUrls,
  isRateLimitError,
  type ModelOption,
  type ModelQueryInput,
  type ProviderResponse,
} from './types.ts';

export const GEMINI_MODELS: ModelOption[] = [
  {
    id: 'gemini-helium',
    label: 'Gemini Helium (Fast, Free Tier)',
    provider: 'gemini',
    isFree: true,
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite (Low Latency)',
    provider: 'gemini',
    isFree: true,
  },
];

export const FAST_GEMINI_MANAGER_MODEL = 'gemini-3.5-flash-lite';

const ALLOWED_GEMINI_MODELS = new Set(GEMINI_MODELS.map((m) => m.id));

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

export function isGeminiConfigured(): boolean {
  return Boolean(process.env['GEMINI_API_KEY']?.trim());
}

export function resolveGeminiModel(requested?: string | null): string {
  const envDefault = process.env['GEMINI_MODEL']?.trim();
  const candidate = requested?.trim() || envDefault || 'gemini-helium';
  // Enforce free-tier allowed Gemini models so paid models are never auto-activated.
  if (ALLOWED_GEMINI_MODELS.has(candidate)) {
    return candidate;
  }
  return 'gemini-helium';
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

export async function queryGemini(
  input: ModelQueryInput,
  slotId = 'gemini-1',
): Promise<ProviderResponse> {
  const start = Date.now();
  const modelId = resolveGeminiModel(input.modelId);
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

    if (input.signal?.aborted) {
      throw new Error('Request aborted');
    }

    const requestPromise = client.interactions.create({
      model: modelId,
      input: contentBlocks as unknown as string,
      system_instruction: input.systemInstruction,
      store: false,
    });

    const interaction = input.signal
      ? await new Promise<Awaited<typeof requestPromise>>((resolve, reject) => {
          const onAbort = () => reject(new Error('Request aborted'));
          input.signal!.addEventListener('abort', onAbort, { once: true });
          requestPromise.then(
            (res) => {
              input.signal?.removeEventListener('abort', onAbort);
              resolve(res);
            },
            (err) => {
              input.signal?.removeEventListener('abort', onAbort);
              reject(err);
            },
          );
        })
      : await requestPromise;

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
      sources: extractUrls(text),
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

    return {
      slotId,
      provider: 'gemini',
      label: 'Google Gemini',
      modelId,
      status: isAbort ? 'timeout' : rateLimited ? 'rate_limited' : 'error',
      error: rateLimited
        ? 'Gemini free-tier quota or rate limit was reached. Please wait a moment and retry.'
        : isAbort
          ? 'Gemini timed out while responding.'
          : 'Gemini could not complete this request. Check server configuration or retry.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }
}
