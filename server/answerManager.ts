import { getGeminiClient, isGeminiConfigured, resolveGeminiModel } from './providers/gemini.ts';
import { isGroqConfigured, queryGroq, resolveGroqModel } from './providers/groq.ts';
import {
  queryOpenRouter,
  resolveTwoFreeOpenRouterModels,
} from './providers/openrouter.ts';
import { queryGemini } from './providers/gemini.ts';
import {
  extractUrls,
  type AttachmentPayload,
  type ConversationTurn,
  type ProviderResponse,
  type SynthesisResult,
} from './providers/types.ts';

interface OrchestrateOptions {
  prompt: string;
  systemInstruction: string;
  history: ConversationTurn[];
  attachment?: AttachmentPayload | null;
  geminiModel?: string | null;
  groqModel?: string | null;
  openrouterModelA?: string | null;
  openrouterModelB?: string | null;
  managerPreference?: string;
}

const MANAGER_SYSTEM_PROMPT = `You are the Answer Manager for NEXORA AI.
You receive one user question and independent answers from up to four AI models.
Your job is to produce ONE carefully improved, clear, well-organized final answer.

Rules you MUST follow:
1. Compare all provided answers critically. Do NOT assume majority agreement proves a claim is true.
2. Identify real factual disagreements, differing assumptions, or conflicting recommendations.
3. Remove repetition and combine the clearest explanations, steps, examples, and structure.
4. Highlight genuine uncertainty and flag any claim that appears unsupported, speculative, or unverifiable.
5. Preserve useful source URLs mentioned by the models. Never invent or fabricate new URLs.
6. Write the finalAnswer in clean Markdown suitable for college students and working professionals (clear headings, concise bullet points, fenced code blocks when helpful).
7. Return strictly valid JSON matching the requested schema.`;

const SYNTHESIS_SCHEMA = {
  type: 'object',
  properties: {
    finalAnswer: {
      type: 'string',
      description: 'The single improved, well-organized Markdown final answer.',
    },
    disagreements: {
      type: 'array',
      items: { type: 'string' },
      description: 'Key disagreements or differing recommendations across models (empty array if none).',
    },
    uncertainties: {
      type: 'array',
      items: { type: 'string' },
      description: 'Areas of genuine uncertainty where evidence is incomplete or context-dependent.',
    },
    unsupportedClaims: {
      type: 'array',
      items: { type: 'string' },
      description: 'Claims made by one or more models that seem unsupported, outdated, or need verification.',
    },
    sources: {
      type: 'array',
      items: { type: 'string' },
      description: 'Preserved http/https source URLs that actually appeared in the model responses.',
    },
  },
  required: [
    'finalAnswer',
    'disagreements',
    'uncertainties',
    'unsupportedClaims',
    'sources',
  ],
};

function withTimeout(ms: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function parseSynthesisJson(raw: string, fallbackSources: string[]): {
  finalAnswer: string;
  disagreements: string[];
  uncertainties: string[];
  unsupportedClaims: string[];
  sources: string[];
} | null {
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    const parsed = JSON.parse(trimmed) as Partial<{
      finalAnswer: string;
      disagreements: string[];
      uncertainties: string[];
      unsupportedClaims: string[];
      sources: string[];
    }>;
    if (!parsed.finalAnswer || typeof parsed.finalAnswer !== 'string') {
      return null;
    }
    const safeSources = Array.from(
      new Set([
        ...(Array.isArray(parsed.sources) ? parsed.sources : []).filter(
          (u) => typeof u === 'string' && fallbackSources.includes(u),
        ),
        ...extractUrls(parsed.finalAnswer).filter((u) => fallbackSources.includes(u)),
      ]),
    );
    return {
      finalAnswer: parsed.finalAnswer.trim(),
      disagreements: Array.isArray(parsed.disagreements)
        ? parsed.disagreements.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6)
        : [],
      uncertainties: Array.isArray(parsed.uncertainties)
        ? parsed.uncertainties.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6)
        : [],
      unsupportedClaims: Array.isArray(parsed.unsupportedClaims)
        ? parsed.unsupportedClaims.filter((x) => typeof x === 'string' && x.trim()).slice(0, 6)
        : [],
      sources: safeSources,
    };
  } catch {
    return null;
  }
}

async function runGeminiManager(
  managerInput: string,
  modelId: string,
  allowedSources: string[],
): Promise<ReturnType<typeof parseSynthesisJson>> {
  const client = getGeminiClient();
  if (!client) return null;

  const interaction = await client.interactions.create({
    model: resolveGeminiModel(modelId),
    input: managerInput,
    system_instruction: MANAGER_SYSTEM_PROMPT,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: SYNTHESIS_SCHEMA,
    },
  });

  const raw = interaction.output_text?.trim() ?? '';
  if (!raw) return null;
  return parseSynthesisJson(raw, allowedSources);
}

async function runGroqManager(
  managerInput: string,
  preferredGroqModel: string | null | undefined,
  allowedSources: string[],
): Promise<{ parsed: ReturnType<typeof parseSynthesisJson>; modelUsed: string } | null> {
  const apiKey = process.env['GROQ_API_KEY']?.trim();
  if (!apiKey) return null;
  const modelId = await resolveGroqModel(preferredGroqModel);
  if (!modelId) return null;

  const { signal, cleanup } = withTimeout(30000);
  try {
    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: modelId,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: MANAGER_SYSTEM_PROMPT },
          {
            role: 'user',
            content: `${managerInput}\n\nReturn a JSON object with keys: finalAnswer (string), disagreements (string[]), uncertainties (string[]), unsupportedClaims (string[]), sources (string[]).`,
          },
        ],
        max_tokens: 3000,
      }),
      signal,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content?.trim() ?? '';
    if (!raw) return null;
    return {
      parsed: parseSynthesisJson(raw, allowedSources),
      modelUsed: modelId,
    };
  } finally {
    cleanup();
  }
}

export async function runMultiAiPipeline(options: OrchestrateOptions): Promise<{
  contributions: ProviderResponse[];
  synthesis: SynthesisResult;
}> {
  const geminiModel = resolveGeminiModel(options.geminiModel);
  const groqModel = await resolveGroqModel(options.groqModel);
  const [orModelA, orModelB] = await resolveTwoFreeOpenRouterModels(
    options.openrouterModelA,
    options.openrouterModelB,
  );

  const t1 = withTimeout(35000);
  const t2 = withTimeout(35000);
  const t3 = withTimeout(35000);
  const t4 = withTimeout(35000);

  let settled: PromiseSettledResult<ProviderResponse>[];
  try {
    settled = await Promise.allSettled([
      queryGemini(
        {
          prompt: options.prompt,
          systemInstruction: options.systemInstruction,
          history: options.history,
          attachment: options.attachment,
          modelId: geminiModel,
          signal: t1.signal,
        },
        'gemini-1',
      ),
      queryGroq(
        {
          prompt: options.prompt,
          systemInstruction: options.systemInstruction,
          history: options.history,
          attachment: options.attachment,
          modelId: groqModel,
          signal: t2.signal,
        },
        'groq-1',
      ),
      queryOpenRouter(
        {
          prompt: options.prompt,
          systemInstruction: options.systemInstruction,
          history: options.history,
          attachment: options.attachment,
          modelId: orModelA,
          signal: t3.signal,
        },
        'openrouter-1',
        'OpenRouter Free A',
      ),
      queryOpenRouter(
        {
          prompt: options.prompt,
          systemInstruction: options.systemInstruction,
          history: options.history,
          attachment: options.attachment,
          modelId: orModelB,
          signal: t4.signal,
        },
        'openrouter-2',
        'OpenRouter Free B',
      ),
    ]);
  } finally {
    t1.cleanup();
    t2.cleanup();
    t3.cleanup();
    t4.cleanup();
  }

  const contributions: ProviderResponse[] = settled.map((result, idx) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    const meta = [
      { slotId: 'gemini-1', provider: 'gemini' as const, label: 'Google Gemini', modelId: geminiModel },
      { slotId: 'groq-1', provider: 'groq' as const, label: 'GroqCloud', modelId: groqModel || 'unavailable' },
      { slotId: 'openrouter-1', provider: 'openrouter' as const, label: 'OpenRouter Free A', modelId: orModelA || 'unavailable' },
      { slotId: 'openrouter-2', provider: 'openrouter' as const, label: 'OpenRouter Free B', modelId: orModelB || 'unavailable' },
    ][idx];
    return {
      ...meta,
      status: 'error',
      error: 'Unexpected provider error.',
      latencyMs: 0,
      sources: [],
    };
  });

  const successful = contributions.filter(
    (c) => c.status === 'ok' && Boolean(c.text?.trim()),
  );
  const allSources = Array.from(
    new Set(successful.flatMap((c) => c.sources)),
  ).slice(0, 20);

  if (successful.length === 0) {
    const anyRateLimited = contributions.some((c) => c.status === 'rate_limited');
    const summaryError = anyRateLimited
      ? 'Free-tier quotas or rate limits are currently exhausted across the configured providers. Please wait briefly before retrying, or open "View AI Contributions" below to see per-model status.'
      : 'None of the configured AI models could respond to this request. Open "View AI Contributions" below for details on each provider, or retry.';

    return {
      contributions,
      synthesis: {
        finalAnswer: summaryError,
        managerProvider: 'none',
        managerModel: 'none',
        disagreements: [],
        uncertainties: [],
        unsupportedClaims: [],
        sources: [],
        succeededCount: 0,
        totalCount: contributions.length,
        note: 'No model responses were available to synthesize.',
      },
    };
  }

  // If only 1 model responded, still run the Answer Manager for clarity check when available,
  // or return its response directly with an explicit transparency note.
  if (successful.length === 1) {
    const sole = successful[0];
    return {
      contributions,
      synthesis: {
        finalAnswer: sole.text ?? '',
        managerProvider: sole.provider === 'openrouter' ? 'none' : sole.provider,
        managerModel: sole.modelId,
        disagreements: [],
        uncertainties: [
          `Only 1 of ${contributions.length} models responded (${sole.label}). Cross-model comparison could not be completed for this answer.`,
        ],
        unsupportedClaims: [],
        sources: sole.sources,
        succeededCount: 1,
        totalCount: contributions.length,
        note: 'Single model response — verify critical facts independently.',
      },
    };
  }

  const managerInput = [
    `USER QUESTION:\n${options.prompt}`,
    options.attachment
      ? `\nATTACHED FILE: ${options.attachment.name} (${options.attachment.mimeType})`
      : '',
    `\nINDEPENDENT MODEL RESPONSES (${successful.length} of ${contributions.length} succeeded):`,
    ...successful.map(
      (c, idx) =>
        `\n--- Model ${idx + 1}: ${c.label} (${c.modelId}) ---\n${c.text}`,
    ),
    `\nAVAILABLE SOURCE URLS FOUND IN RESPONSES:\n${allSources.length > 0 ? allSources.join('\n') : 'None'}`,
  ].join('\n');

  const preferGroq = options.managerPreference === 'groq';
  const order: Array<'gemini' | 'groq'> = preferGroq
    ? ['groq', 'gemini']
    : ['gemini', 'groq'];

  for (const candidate of order) {
    if (candidate === 'gemini' && isGeminiConfigured()) {
      try {
        const parsed = await runGeminiManager(managerInput, geminiModel, allSources);
        if (parsed) {
          return {
            contributions,
            synthesis: {
              ...parsed,
              managerProvider: 'gemini',
              managerModel: geminiModel,
              succeededCount: successful.length,
              totalCount: contributions.length,
            },
          };
        }
      } catch (err) {
        console.error('Gemini Answer Manager failed, trying fallback:', err);
      }
    }

    if (candidate === 'groq' && isGroqConfigured()) {
      try {
        const res = await runGroqManager(managerInput, options.groqModel, allSources);
        if (res?.parsed) {
          return {
            contributions,
            synthesis: {
              ...res.parsed,
              managerProvider: 'groq',
              managerModel: res.modelUsed,
              succeededCount: successful.length,
              totalCount: contributions.length,
            },
          };
        }
      } catch (err) {
        console.error('Groq Answer Manager failed, trying fallback:', err);
      }
    }
  }

  // Honest fallback if manager synthesis fails while individual models succeeded
  const primary = successful[0];
  return {
    contributions,
    synthesis: {
      finalAnswer: primary.text ?? '',
      managerProvider: 'none',
      managerModel: primary.modelId,
      disagreements: [],
      uncertainties: [
        'The Answer Manager was temporarily unavailable, so the strongest available single response is shown above. Open "View AI Contributions" to compare all collected answers directly.',
      ],
      unsupportedClaims: [],
      sources: allSources,
      succeededCount: successful.length,
      totalCount: contributions.length,
      note: 'Fallback direct response (Answer Manager unavailable).',
    },
  };
}
