import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addMessage,
  createConversationForUser,
  createProjectForUser,
  deleteConversationForUser,
  deleteProjectForUser,
  getConversationForUser,
  getMessagesForConversation,
  getOrCreateUser,
  getPreferencesForUser,
  listConversationsForUser,
  listProjectsForUser,
  updateConversationForUser,
  upsertPreferencesForUser,
} from './src/db/repository.ts';
import {
  GEMINI_MODELS,
  isGeminiConfigured,
  resolveGeminiModel,
} from './server/providers/gemini.ts';
import {
  isGroqConfigured,
  listGroqModels,
  resolveGroqModel,
} from './server/providers/groq.ts';
import {
  isOpenRouterConfigured,
  listFreeOpenRouterModels,
  resolveTwoFreeOpenRouterModels,
} from './server/providers/openrouter.ts';
import { ASSISTANT_MODES, getModeConfig } from './server/modes.ts';
import { runMultiAiPipeline } from './server/answerManager.ts';
import { checkRateLimit } from './server/rateLimit.ts';
import { extractAttachmentText } from './server/pdfExtract.ts';
import type { AttachmentPayload } from './server/providers/types.ts';

dotenv.config();

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '15mb' }));

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

const attachmentSchema = z.object({
  name: z.string().min(1).max(200),
  mimeType: z.string().refine((t) => ALLOWED_ATTACHMENT_TYPES.has(t), {
    message: 'Unsupported file type. Upload PDF, TXT, MD, CSV, JSON, PNG, JPG, or WEBP.',
  }),
  base64: z.string().min(1).max(12_000_000),
  size: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
});

const chatSchema = z.object({
  conversationId: z.number().int().positive().optional().nullable(),
  projectId: z.number().int().positive().optional().nullable(),
  mode: z
    .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf', 'image'])
    .default('general'),
  prompt: z.string().trim().min(1).max(16000),
  attachment: attachmentSchema.optional().nullable(),
  geminiModel: z.string().max(120).optional().nullable(),
  groqModel: z.string().max(120).optional().nullable(),
  openrouterModelA: z.string().max(160).optional().nullable(),
  openrouterModelB: z.string().max(160).optional().nullable(),
  managerPreference: z.enum(['auto', 'gemini', 'groq']).optional(),
});

const projectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional(),
  mode: z
    .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf', 'image'])
    .optional(),
});

const preferencesSchema = z.object({
  geminiModel: z.string().max(120).optional().nullable(),
  groqModel: z.string().max(120).optional().nullable(),
  openrouterModelA: z.string().max(160).optional().nullable(),
  openrouterModelB: z.string().max(160).optional().nullable(),
  managerPreference: z.enum(['auto', 'gemini', 'groq']).optional(),
});

const imageSchema = z.object({
  prompt: z.string().trim().min(3).max(1000),
  conversationId: z.number().int().positive().optional().nullable(),
});

// Public metadata endpoint (exposes zero secrets — only booleans and public model IDs)
app.get('/api/models', async (_req, res) => {
  try {
    const [groqModels, openrouterModels] = await Promise.all([
      listGroqModels(),
      listFreeOpenRouterModels(),
    ]);
    const defaultGroq = await resolveGroqModel();
    const [defaultOrA, defaultOrB] = await resolveTwoFreeOpenRouterModels();

    res.json({
      modes: ASSISTANT_MODES.map(({ id, label, shortLabel, description, placeholder, starterPrompts }) => ({
        id,
        label,
        shortLabel,
        description,
        placeholder,
        starterPrompts,
      })),
      providers: {
        gemini: {
          configured: isGeminiConfigured(),
          defaultModel: resolveGeminiModel(),
          models: GEMINI_MODELS,
        },
        groq: {
          configured: isGroqConfigured(),
          defaultModel: defaultGroq,
          models: groqModels,
        },
        openrouter: {
          configured: isOpenRouterConfigured(),
          defaultModelA: defaultOrA,
          defaultModelB: defaultOrB,
          models: openrouterModels,
        },
        image: {
          configured: Boolean(process.env['HF_TOKEN']?.trim()),
          service: 'Hugging Face Free Inference API',
        },
      },
    });
  } catch (error) {
    console.error('Failed to load model catalog:', error);
    res.status(500).json({ error: 'Failed to load model availability.' });
  }
});

// Sync authenticated user profile & preferences
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const prefs = await getPreferencesForUser(user.id);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
      preferences: prefs ?? {
        geminiModel: null,
        groqModel: null,
        openrouterModelA: null,
        openrouterModelB: null,
        managerPreference: 'auto',
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load account.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = preferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid preference values.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const updated = await upsertPreferencesForUser(user.id, parsed.data);
    res.json({ preferences: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save preferences.';
    res.status(500).json({ error: message });
  }
});

// Projects CRUD
app.get('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const rows = await listProjectsForUser(user.id);
    res.json({ projects: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load projects.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/projects', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = projectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid project details.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const project = await createProjectForUser(user.id, parsed.data);
    res.status(201).json({ project });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create project.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: 'Invalid project ID.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const deleted = await deleteProjectForUser(user.id, projectId);
    if (!deleted) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete project.';
    res.status(500).json({ error: message });
  }
});

// Conversations CRUD
app.get('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const rows = await listConversationsForUser(user.id);
    res.json({ conversations: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load chats.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      res.status(400).json({ error: 'Invalid chat ID.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const rows = await getMessagesForConversation(user.id, convId);
    if (!rows) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }
    res.json({ messages: rows });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load messages.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      res.status(400).json({ error: 'Invalid chat ID.' });
      return;
    }
    const patchSchema = z.object({
      title: z.string().trim().min(1).max(120).optional(),
      projectId: z.number().int().positive().nullable().optional(),
      mode: z
        .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf', 'image'])
        .optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update values.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const updated = await updateConversationForUser(user.id, convId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }
    res.json({ conversation: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update chat.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/conversations/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      res.status(400).json({ error: 'Invalid chat ID.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const deleted = await deleteConversationForUser(user.id, convId);
    if (!deleted) {
      res.status(404).json({ error: 'Chat not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to delete chat.';
    res.status(500).json({ error: message });
  }
});

// Core Multi-AI Answer System endpoint
app.post('/api/chat', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request payload.',
      });
      return;
    }

    const rate = checkRateLimit(req.user!.uid);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
      res.status(429).json({
        error: rate.message,
        retryAfterSec: rate.retryAfterSec,
      });
      return;
    }

    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const prefs = await getPreferencesForUser(user.id);
    const data = parsed.data;

    let conversation = data.conversationId
      ? await getConversationForUser(user.id, data.conversationId)
      : null;

    if (data.conversationId && !conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    if (!conversation) {
      const title =
        data.prompt.length > 56
          ? `${data.prompt.slice(0, 56).trim()}…`
          : data.prompt;
      conversation = await createConversationForUser(user.id, {
        title,
        mode: data.mode,
        projectId: data.projectId ?? null,
      });
    }

    const existingMessages = (await getMessagesForConversation(user.id, conversation.id)) ?? [];
    const history = existingMessages.slice(-8).map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    let attachment: AttachmentPayload | null = null;
    if (data.attachment) {
      const extractedText = await extractAttachmentText(
        data.attachment.mimeType,
        data.attachment.base64,
      );
      attachment = {
        ...data.attachment,
        extractedText,
      };
    }

    const userMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'user',
      content: data.prompt,
      attachmentName: attachment?.name ?? null,
      attachmentType: attachment?.mimeType ?? null,
      attachmentSize: attachment?.size ?? null,
    });

    const modeConfig = getModeConfig(data.mode);
    const { contributions, synthesis } = await runMultiAiPipeline({
      prompt: data.prompt,
      systemInstruction: modeConfig.systemPrompt,
      history,
      attachment,
      geminiModel: data.geminiModel ?? prefs?.geminiModel,
      groqModel: data.groqModel ?? prefs?.groqModel,
      openrouterModelA: data.openrouterModelA ?? prefs?.openrouterModelA,
      openrouterModelB: data.openrouterModelB ?? prefs?.openrouterModelB,
      managerPreference: data.managerPreference ?? prefs?.managerPreference ?? 'auto',
    });

    const assistantMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'assistant',
      content: synthesis.finalAnswer,
      modelContributions: contributions,
      synthesisMeta: {
        managerProvider: synthesis.managerProvider,
        managerModel: synthesis.managerModel,
        disagreements: synthesis.disagreements,
        uncertainties: synthesis.uncertainties,
        unsupportedClaims: synthesis.unsupportedClaims,
        sources: synthesis.sources,
        succeededCount: synthesis.succeededCount,
        totalCount: synthesis.totalCount,
        note: synthesis.note,
      },
    });

    res.json({
      conversation,
      userMessage,
      assistantMessage,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
  } catch (error) {
    console.error('Multi-AI chat error:', error);
    const message = error instanceof Error ? error.message : 'Unable to process request.';
    res.status(500).json({ error: message });
  }
});

// Free-tier Hugging Face image generation proxy (never activates paid billing)
app.post('/api/image/generate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = imageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter an image description between 3 and 1,000 characters.' });
      return;
    }

    const hfToken = process.env['HF_TOKEN']?.trim();
    if (!hfToken) {
      res.status(503).json({
        error:
          'No free image generation key (HF_TOKEN) is configured on the server yet. NEXORA AI does not activate paid image APIs automatically. Add a free Hugging Face token in environment variables to enable Image Studio.',
      });
      return;
    }

    const rate = checkRateLimit(`${req.user!.uid}:img`);
    if (!rate.allowed) {
      res.status(429).json({ error: rate.message });
      return;
    }

    const model = process.env['HF_IMAGE_MODEL']?.trim() || 'black-forest-labs/FLUX.1-schnell';
    if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(model)) {
      res.status(400).json({ error: 'Configured image model identifier is invalid.' });
      return;
    }
    const targetUrl = `https://router.huggingface.co/hf-inference/models/${model}`;

    const hfResp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ inputs: parsed.data.prompt }),
    });

    if (hfResp.status === 429) {
      res.status(429).json({
        error: 'Free Hugging Face image quota is temporarily exhausted. Please try again later.',
      });
      return;
    }

    if (!hfResp.ok) {
      res.status(502).json({
        error: `Free image service returned HTTP ${hfResp.status}. Please retry shortly.`,
      });
      return;
    }

    const contentType = hfResp.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) {
      res.status(502).json({ error: 'Image service did not return a valid image.' });
      return;
    }

    const arrayBuf = await hfResp.arrayBuffer();
    const base64 = Buffer.from(arrayBuf).toString('base64');
    const dataUrl = `data:${contentType};base64,${base64}`;

    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    let conversation = parsed.data.conversationId
      ? await getConversationForUser(user.id, parsed.data.conversationId)
      : null;

    if (!conversation) {
      conversation = await createConversationForUser(user.id, {
        title: parsed.data.prompt.slice(0, 52),
        mode: 'image',
      });
    }

    const userMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'user',
      content: parsed.data.prompt,
    });

    const assistantMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'assistant',
      content: `Generated image using free-tier model \`${model}\`.`,
      generatedImage: dataUrl,
    });

    res.json({ conversation, userMessage, assistantMessage });
  } catch (error) {
    console.error('Image generation error:', error);
    res.status(500).json({ error: 'Unable to generate image right now.' });
  }
});

// Mount Vite middlewares in dev or static dist in production
async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    // Vite 8's client module still attempts a WebSocket connection even with
    // hmr: false and ws: false. Intercept /@vite/client in dev middleware mode
    // so CSS injection works normally without opening a failing HMR WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheets = new Map();
export function updateStyle(id, content) {
  let style = sheets.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheets.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheets.get(id);
  if (style) {
    style.remove();
    sheets.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NEXORA AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXORA AI server:', err);
  process.exit(1);
});
