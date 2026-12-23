import {
  extractUrls,
  isRateLimitError,
  type ModelOption,
  type ModelQueryInput,
  type ProviderResponse,
} from './types.ts';

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

let cachedFreeModels: { expiresAt: number; items: ModelOption[] } | null = null;

export function isOpenRouterConfigured(): boolean {
  return Boolean(process.env['OPENROUTER_API_KEY']?.trim());
}

interface OpenRouterCatalogEntry {
  id: string;
  name?: string;
  context_length?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

function isStrictlyFree(entry: OpenRouterCatalogEntry): boolean {
  const promptPrice = Number(entry.pricing?.prompt ?? '1');
  const completionPrice = Number(entry.pricing?.completion ?? '1');
  return (
    entry.id.endsWith(':free') ||
    (Number.isFinite(promptPrice) &&
      Number.isFinite(completionPrice) &&
      promptPrice === 0 &&
      completionPrice === 0)
  );
}

function isTextChatModel(id: string): boolean {
  const lower = id.toLowerCase();
  const excluded = [
    'lyria',
    'whisper',
    'tts',
    'audio',
    'music',
    'image',
    'video',
    'veo',
    'embed',
    'moderation',
    'guard',
    'toolcall',
  ];
  return !excluded.some((token) => lower.includes(token)) && !id.startsWith('~');
}

export async function listFreeOpenRouterModels(): Promise<ModelOption[]> {
  if (cachedFreeModels && Date.now() < cachedFreeModels.expiresAt) {
    return cachedFreeModels.items;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(`${OPENROUTER_BASE_URL}/models`, {
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return cachedFreeModels?.items ?? [];
    }

    const payload = (await resp.json()) as { data?: OpenRouterCatalogEntry[] };
    const freeItems = (payload.data ?? [])
      .filter((m) => m.id && isStrictlyFree(m) && isTextChatModel(m.id))
      .map((m) => ({
        id: m.id,
        label: m.name ? `${m.name.replace(/\s*\(free\)\s*/i, '')} (Free)` : `${m.id} (Free)`,
        provider: 'openrouter' as const,
        isFree: true,
        contextLength: m.context_length,
      }))
      .sort((a, b) => (b.contextLength ?? 0) - (a.contextLength ?? 0))
      .slice(0, 60);

    if (freeItems.length > 0) {
      cachedFreeModels = {
        expiresAt: Date.now() + 15 * 60 * 1000,
        items: freeItems,
      };
    }
    return freeItems;
  } catch {
    return cachedFreeModels?.items ?? [];
  }
}

export async function resolveTwoFreeOpenRouterModels(
  requestedA?: string | null,
  requestedB?: string | null,
): Promise<[string, string]> {
  const freeModels = await listFreeOpenRouterModels();
  const freeSet = new Set(freeModels.map((m) => m.id));
  const isAllowed = (id?: string | null): id is string => {
    if (!id?.trim()) return false;
    const t = id.trim();
    return t.endsWith(':free') || freeSet.has(t);
  };

  const envA = process.env['OPENROUTER_MODEL_1']?.trim();
  const envB = process.env['OPENROUTER_MODEL_2']?.trim();

  let modelA = isAllowed(requestedA)
    ? requestedA.trim()
    : isAllowed(envA)
      ? envA
      : freeModels[0]?.id ?? '';

  let modelB = isAllowed(requestedB)
    ? requestedB.trim()
    : isAllowed(envB)
      ? envB
      : '';

  if (!modelB || modelB === modelA) {
    // Pick a different free model from a different vendor prefix if possible
    const vendorA = modelA.split('/')[0];
    const diffVendor = freeModels.find(
      (m) => m.id !== modelA && m.id.split('/')[0] !== vendorA,
    );
    const anyOther = freeModels.find((m) => m.id !== modelA);
    modelB = diffVendor?.id ?? anyOther?.id ?? '';
  }

  return [modelA, modelB];
}

export async function queryOpenRouter(
  input: ModelQueryInput,
  slotId: string,
  slotLabel: string,
): Promise<ProviderResponse> {
  const start = Date.now();
  const apiKey = process.env['OPENROUTER_API_KEY']?.trim();

  if (!apiKey) {
    return {
      slotId,
      provider: 'openrouter',
      label: slotLabel,
      modelId: input.modelId || 'not configured',
      status: 'unconfigured',
      error: 'OPENROUTER_API_KEY is not configured on the server.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }

  if (!input.modelId) {
    return {
      slotId,
      provider: 'openrouter',
      label: slotLabel,
      modelId: 'unavailable',
      status: 'error',
      error: 'No available free OpenRouter model could be resolved right now.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }

  // Hard guardrail: block paid OpenRouter models from running automatically
  if (!input.modelId.endsWith(':free')) {
    const freeCatalog = await listFreeOpenRouterModels();
    const allowedFree = freeCatalog.some((m) => m.id === input.modelId);
    if (!allowedFree) {
      return {
        slotId,
        provider: 'openrouter',
        label: slotLabel,
        modelId: input.modelId,
        status: 'error',
        error: 'Blocked non-free OpenRouter model to protect against paid charges.',
        latencyMs: Date.now() - start,
        sources: [],
      };
    }
  }

  try {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: input.systemInstruction },
    ];

    for (const turn of input.history.slice(-6)) {
      messages.push({ role: turn.role, content: turn.content });
    }

    let userContent = input.prompt;
    if (input.attachment?.extractedText) {
      userContent = `Attached document "${input.attachment.name}":\n\n${input.attachment.extractedText.slice(0, 20000)}\n\n---\nQuestion: ${input.prompt}`;
    } else if (input.attachment?.mimeType.startsWith('image/')) {
      userContent = `[Note: User attached image "${input.attachment.name}". Answer based on the question text.]\n\n${input.prompt}`;
    }

    messages.push({ role: 'user', content: userContent });

    const appUrl = process.env['APP_URL']?.trim() || 'https://nexora.local';
    const resp = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': appUrl,
        'X-Title': 'NEXORA AI',
      },
      body: JSON.stringify({
        model: input.modelId,
        messages,
        max_tokens: 1400,
      }),
      signal: input.signal,
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      const rateLimited = isRateLimitError(resp.status, errBody);
      return {
        slotId,
        provider: 'openrouter',
        label: slotLabel,
        modelId: input.modelId,
        status: rateLimited ? 'rate_limited' : 'error',
        error: rateLimited
          ? 'OpenRouter free-tier quota or rate limit was reached. Try again later or pick another free model.'
          : `OpenRouter returned HTTP ${resp.status} for ${input.modelId}.`,
        latencyMs: Date.now() - start,
        sources: [],
      };
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? '';

    if (!text) {
      return {
        slotId,
        provider: 'openrouter',
        label: slotLabel,
        modelId: input.modelId,
        status: 'error',
        error: 'OpenRouter returned an empty response.',
        latencyMs: Date.now() - start,
        sources: [],
      };
    }

    return {
      slotId,
      provider: 'openrouter',
      label: slotLabel,
      modelId: input.modelId,
      status: 'ok',
      text,
      latencyMs: Date.now() - start,
      sources: extractUrls(text),
    };
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const isAbort =
      rawMsg.toLowerCase().includes('abort') ||
      rawMsg.toLowerCase().includes('timeout');
    return {
      slotId,
      provider: 'openrouter',
      label: slotLabel,
      modelId: input.modelId,
      status: isAbort ? 'timeout' : 'error',
      error: isAbort
        ? 'OpenRouter timed out while responding.'
        : 'Could not reach OpenRouter API.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }
}
