import {
  FAST_GEMINI_MANAGER_MODEL,
  getGeminiClient,
  isGeminiConfigured,
  queryGemini,
  resolveGeminiModel,
} from './providers/gemini.ts';
import { isGroqConfigured, queryGroq, resolveGroqModel } from './providers/groq.ts';
import {
  queryOpenRouter,
  resolveTwoFreeOpenRouterModels,
} from './providers/openrouter.ts';
import { formatForHandwrittenNotes } from './formatNotes.ts';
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
6. Write the finalAnswer in proper, natural, publication-ready human language so anyone can understand it, write it in a book or notebook, or publish it online:
   - Use clear, smooth, well-structured sentences, readable paragraphs, and plain headings instead of robotic shorthand, raw markup, HTML/JSON blobs, or choppy computer-style text.
   - Do NOT wrap ordinary words, numbers, or math expressions in inline code backticks. Only use fenced code blocks when the user specifically asks for programming code, commands, or software syntax.
   - Explain any required technical terms briefly in everyday words.
   - For math, formulas, or derivations: never use raw LaTeX delimiters or commands (no $, $$, \\(, \\), \\[, \\], \\frac, \\sqrt, \\times, \\cdot, \\pm, \\leq, \\geq, \\neq, \\text, \\begin, or \\end). Write everyday symbols directly (-, =, ×, ÷, ±, ≤, ≥, ≠, ≈, →, √x, √(a + b), x², x³, and plain fractions like (a + b) / (c - d)), present every step on its own line with a brief plain-English explanation, and finish with a clear **Final Answer:** line.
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

const PROVIDER_TIMEOUT_MS = 14000;
const QUORUM_GRACE_MS = 2500;
const MANAGER_TIMEOUT_MS = 14000;
const MANAGER_DRAFT_MAX_CHARS = 4000;

function withTimeout(ms: number): {
  controller: AbortController;
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return {
    controller,
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

function raceWithTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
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
): Promise<{ parsed: ReturnType<typeof parseSynthesisJson>; modelUsed: string } | null> {
  const client = getGeminiClient();
  if (!client) return null;

  const fastModel = resolveGeminiModel(FAST_GEMINI_MANAGER_MODEL);
  const candidates =
    fastModel !== modelId ? [fastModel, resolveGeminiModel(modelId)] : [fastModel];

  for (const candidate of candidates) {
    try {
      const interaction = await raceWithTimeout(
        client.interactions.create({
          model: candidate,
          input: managerInput,
          system_instruction: MANAGER_SYSTEM_PROMPT,
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: SYNTHESIS_SCHEMA,
          },
        }),
        MANAGER_TIMEOUT_MS,
        'Gemini manager',
      );
      const raw = interaction.output_text?.trim() ?? '';
      if (!raw) continue;
      const parsed = parseSynthesisJson(raw, allowedSources);
      if (parsed) {
        return { parsed, modelUsed: candidate };
      }
    } catch {
      // Fall through to secondary Gemini model or Groq manager
    }
  }
  return null;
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

  const { signal, cleanup } = withTimeout(MANAGER_TIMEOUT_MS);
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
        max_tokens: 2200,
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

  const t1 = withTimeout(PROVIDER_TIMEOUT_MS);
  const t2 = withTimeout(PROVIDER_TIMEOUT_MS);
  const t3 = withTimeout(PROVIDER_TIMEOUT_MS);
  const t4 = withTimeout(PROVIDER_TIMEOUT_MS);
  const timers = [t1, t2, t3, t4];

  // Kick off Gemini immediately while resolving Groq & OpenRouter models in parallel
  const meta: Array<{
    slotId: string;
    provider: 'gemini' | 'groq' | 'openrouter';
    label: string;
    modelId: string;
  }> = [
    { slotId: 'gemini-1', provider: 'gemini', label: 'Google Gemini', modelId: geminiModel },
    { slotId: 'groq-1', provider: 'groq', label: 'GroqCloud', modelId: options.groqModel || 'resolving' },
    { slotId: 'openrouter-1', provider: 'openrouter', label: 'OpenRouter Free A', modelId: options.openrouterModelA || 'resolving' },
    { slotId: 'openrouter-2', provider: 'openrouter', label: 'OpenRouter Free B', modelId: options.openrouterModelB || 'resolving' },
  ];

  const groqPromise = resolveGroqModel(options.groqModel).then((modelId) => {
    meta[1].modelId = modelId || 'unavailable';
    return queryGroq(
      {
        prompt: options.prompt,
        systemInstruction: options.systemInstruction,
        history: options.history,
        attachment: options.attachment,
        modelId,
        signal: t2.signal,
      },
      'groq-1',
    );
  });

  const openRouterResolved = resolveTwoFreeOpenRouterModels(
    options.openrouterModelA,
    options.openrouterModelB,
  );

  const orAPromise = openRouterResolved.then(([orModelA]) => {
    meta[2].modelId = orModelA || 'unavailable';
    return queryOpenRouter(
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
    );
  });

  const orBPromise = openRouterResolved.then(([, orModelB]) => {
    meta[3].modelId = orModelB || 'unavailable';
    return queryOpenRouter(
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
    );
  });

  const geminiPromise = queryGemini(
    {
      prompt: options.prompt,
      systemInstruction: options.systemInstruction,
      history: options.history,
      attachment: options.attachment,
      modelId: geminiModel,
      signal: t1.signal,
    },
    'gemini-1',
  );

  const tasks = [geminiPromise, groqPromise, orAPromise, orBPromise];
  const results: Array<ProviderResponse | undefined> = new Array(tasks.length);

  // Smart quorum: once 2 models succeed, give stragglers only a short grace window
  // so slow free models never stall the entire answer.
  try {
    await new Promise<void>((resolve) => {
      let settledCount = 0;
      let okCount = 0;
      let done = false;
      let graceTimer: ReturnType<typeof setTimeout> | undefined;

      let safetyTimer: ReturnType<typeof setTimeout> | undefined;

      const finish = () => {
        if (done) return;
        done = true;
        if (graceTimer) clearTimeout(graceTimer);
        if (safetyTimer) clearTimeout(safetyTimer);
        for (let i = 0; i < timers.length; i++) {
          if (!results[i]) {
            timers[i].controller.abort();
          }
        }
        resolve();
      };

      tasks.forEach((task, idx) => {
        task
          .then((res) => {
            results[idx] = res;
            if (res.status === 'ok' && Boolean(res.text?.trim())) {
              okCount++;
            }
          })
          .catch(() => {
            results[idx] = {
              ...meta[idx],
              status: 'error',
              error: 'Unexpected provider error.',
              latencyMs: 0,
              sources: [],
            };
          })
          .finally(() => {
            settledCount++;
            if (settledCount === tasks.length) {
              finish();
            } else if (okCount >= 2 && !graceTimer && !done) {
              graceTimer = setTimeout(finish, QUORUM_GRACE_MS);
            }
          });
      });

      // Absolute safety cutoff slightly after per-provider timeout
      safetyTimer = setTimeout(finish, PROVIDER_TIMEOUT_MS + 500);
    });
  } finally {
    timers.forEach((t) => t.cleanup());
  }

  const contributions: ProviderResponse[] = meta.map((m, idx) => {
    return (
      results[idx] ?? {
        ...m,
        status: 'timeout',
        error: 'Skipped after faster models completed to keep responses snappy.',
        latencyMs: PROVIDER_TIMEOUT_MS,
        sources: [],
      }
    );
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
        finalAnswer: formatForHandwrittenNotes(sole.text ?? ''),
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
    ...successful.map((c, idx) => {
      const draft = (c.text ?? '').slice(0, MANAGER_DRAFT_MAX_CHARS);
      return `\n--- Model ${idx + 1}: ${c.label} (${c.modelId}) ---\n${draft}`;
    }),
    `\nAVAILABLE SOURCE URLS FOUND IN RESPONSES:\n${allSources.length > 0 ? allSources.join('\n') : 'None'}`,
  ].join('\n');

  const preferGroq = options.managerPreference === 'groq';
  const order: Array<'gemini' | 'groq'> = preferGroq
    ? ['groq', 'gemini']
    : ['gemini', 'groq'];

  for (const candidate of order) {
    if (candidate === 'gemini' && isGeminiConfigured()) {
      try {
        const res = await runGeminiManager(managerInput, geminiModel, allSources);
        if (res?.parsed) {
          return {
            contributions,
            synthesis: {
              ...res.parsed,
              finalAnswer: formatForHandwrittenNotes(res.parsed.finalAnswer),
              managerProvider: 'gemini',
              managerModel: res.modelUsed,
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
              finalAnswer: formatForHandwrittenNotes(res.parsed.finalAnswer),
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
      finalAnswer: formatForHandwrittenNotes(primary.text ?? ''),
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
