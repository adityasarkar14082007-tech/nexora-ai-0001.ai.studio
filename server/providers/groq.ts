import {
  extractUrls,
  isRateLimitError,
  type ModelOption,
  type ModelQueryInput,
  type ProviderResponse,
} from './types.ts';

const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

let cachedModels: { expiresAt: number; items: ModelOption[] } | null = null;

export function isGroqConfigured(): boolean {
  return Boolean(process.env['GROQ_API_KEY']?.trim());
}

function isTextChatModel(id: string): boolean {
  const lower = id.toLowerCase();
  const excluded = [
    'whisper',
    'tts',
    'guard',
    'orpheus',
    'playai',
    'embed',
    'prompt-guard',
    'safeguard',
  ];
  return !excluded.some((token) => lower.includes(token));
}

export async function listGroqModels(): Promise<ModelOption[]> {
  const apiKey = process.env['GROQ_API_KEY']?.trim();
  const envModel = process.env['GROQ_MODEL']?.trim();

  if (!apiKey) {
    return envModel
      ? [{ id: envModel, label: envModel, provider: 'groq', isFree: true }]
      : [];
  }

  if (cachedModels && Date.now() < cachedModels.expiresAt) {
    return cachedModels.items;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const resp = await fetch(`${GROQ_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return envModel
        ? [{ id: envModel, label: envModel, provider: 'groq', isFree: true }]
        : [];
    }

    const payload = (await resp.json()) as {
      data?: Array<{ id: string; context_window?: number; active?: boolean }>;
    };

    const items = (payload.data ?? [])
      .filter((m) => m.id && m.active !== false && isTextChatModel(m.id))
      .map((m) => ({
        id: m.id,
        label: m.id,
        provider: 'groq' as const,
        isFree: true,
        contextLength: m.context_window,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));

    if (items.length > 0) {
      cachedModels = { expiresAt: Date.now() + 10 * 60 * 1000, items };
    }
    return items;
  } catch {
    return envModel
      ? [{ id: envModel, label: envModel, provider: 'groq', isFree: true }]
      : [];
  }
}

export async function resolveGroqModel(requested?: string | null): Promise<string> {
  const models = await listGroqModels();
  const envModel = process.env['GROQ_MODEL']?.trim();
  const requestedTrimmed = requested?.trim();

  if (requestedTrimmed && (models.length === 0 || models.some((m) => m.id === requestedTrimmed))) {
    return requestedTrimmed;
  }
  if (envModel && (models.length === 0 || models.some((m) => m.id === envModel))) {
    return envModel;
  }
  if (models.length > 0) {
    // Prefer general instruct/versatile models dynamically from the live catalog
    const preferred =
      models.find((m) => m.id.includes('versatile')) ??
      models.find((m) => m.id.includes('llama') && m.id.includes('70b')) ??
      models.find((m) => m.id.includes('llama')) ??
      models.find((m) => m.id.includes('qwen')) ??
      models[0];
    return preferred.id;
  }
  return envModel || '';
}

export async function queryGroq(
  input: ModelQueryInput,
  slotId = 'groq-1',
): Promise<ProviderResponse> {
  const start = Date.now();
  const apiKey = process.env['GROQ_API_KEY']?.trim();
  const modelId = await resolveGroqModel(input.modelId);

  if (!apiKey) {
    return {
      slotId,
      provider: 'groq',
      label: 'GroqCloud',
      modelId: modelId || 'not configured',
      status: 'unconfigured',
      error: 'GROQ_API_KEY is not configured on the server.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }

  if (!modelId) {
    return {
      slotId,
      provider: 'groq',
      label: 'GroqCloud',
      modelId: 'unavailable',
      status: 'error',
      error: 'No available Groq chat model was returned by the API.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }

  try {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: input.systemInstruction },
    ];

    for (const turn of input.history.slice(-8)) {
      messages.push({ role: turn.role, content: turn.content });
    }

    let userContent = input.prompt;
    if (input.attachment?.extractedText) {
      userContent = `Attached document "${input.attachment.name}":\n\n${input.attachment.extractedText.slice(0, 20000)}\n\n---\nQuestion: ${input.prompt}`;
    } else if (input.attachment?.mimeType.startsWith('image/')) {
      userContent = `[Note: User attached image "${input.attachment.name}". Answer based on the question text.]\n\n${input.prompt}`;
    }

    messages.push({ role: 'user', content: userContent });

    const resp = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        messages,
        max_tokens: 2048,
      }),
      signal: input.signal,
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      const rateLimited = isRateLimitError(resp.status, errBody);
      return {
        slotId,
        provider: 'groq',
        label: 'GroqCloud',
        modelId,
        status: rateLimited ? 'rate_limited' : 'error',
        error: rateLimited
          ? 'Groq free-tier rate limit or quota reached. Please wait briefly and retry.'
          : `Groq returned HTTP ${resp.status}. Verify model availability or try another model.`,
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
        provider: 'groq',
        label: 'GroqCloud',
        modelId,
        status: 'error',
        error: 'Groq returned an empty response.',
        latencyMs: Date.now() - start,
        sources: [],
      };
    }

    return {
      slotId,
      provider: 'groq',
      label: 'GroqCloud',
      modelId,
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
      provider: 'groq',
      label: 'GroqCloud',
      modelId,
      status: isAbort ? 'timeout' : 'error',
      error: isAbort
        ? 'Groq timed out while responding.'
        : 'Could not reach GroqCloud API.',
      latencyMs: Date.now() - start,
      sources: [],
    };
  }
}
