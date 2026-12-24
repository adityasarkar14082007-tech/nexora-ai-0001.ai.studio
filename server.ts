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
  getStudyStatsForUser,
  listConversationsForUser,
  listProjectsForUser,
  updateConversationForUser,
  updateDisplayNameForUser,
  updateProjectForUser,
  upsertPreferencesForUser,
} from './src/db/repository.ts';
import {
  GEMINI_MODELS,
  PAID_TIER_MODELS_INFO,
  getGeminiClient,
  isGeminiConfigured,
  resolveGeminiSelection,
} from './server/providers/gemini.ts';
import { ASSISTANT_MODES, getModeConfig } from './server/modes.ts';
import { AI_TOOLS, buildToolPrompt, getToolDefinition, toolRunSchema } from './server/tools.ts';
import {
  buildStudyPrompt,
  safeParseJson,
  studyFlashcardsSchema,
  studyMcqSchema,
  studyRunSchema,
  type StudyFlashcardItem,
  type StudyMcqItem,
} from './server/study.ts';
import {
  buildDocChatPrompt,
  docChatSchema,
  extractCitedPages,
} from './server/docs.ts';
import {
  buildCareerStreamPrompt,
  buildMockInterviewPrompt,
  careerMatchSchema,
  careerMockSchema,
  careerRunSchema,
  type ResumeMatchResult,
} from './server/career.ts';
import { buildCodingPrompt, codingRunSchema } from './server/coding.ts';
import { getLanguageInstruction } from './server/languages.ts';
import { runGeminiAssistant } from './server/answerManager.ts';
import { checkRateLimit } from './server/rateLimit.ts';
import { extractAttachmentText } from './server/pdfExtract.ts';
import type { AttachmentPayload } from './server/providers/types.ts';

dotenv.config();

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '15mb' }));

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
    .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf'])
    .default('general'),
  prompt: z.string().trim().min(1).max(16000),
  attachment: attachmentSchema.optional().nullable(),
  geminiModel: z.string().max(120).optional().nullable(),
  responseMode: z.enum(['auto', 'quick', 'detailed']).optional().default('auto'),
  responseLanguage: z.string().max(40).optional().nullable(),
});

const projectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).optional(),
  mode: z
    .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf'])
    .optional(),
});

const preferencesSchema = z.object({
  geminiModel: z.string().max(120).optional().nullable(),
});

// Public metadata endpoint (exposes zero secrets — only booleans and public Gemini model IDs)
app.get('/api/models', (_req, res) => {
  res.json({
    modes: ASSISTANT_MODES.map(({ id, label, shortLabel, description, placeholder, starterPrompts }) => ({
      id,
      label,
      shortLabel,
      description,
      placeholder,
      starterPrompts,
    })),
    gemini: {
      configured: isGeminiConfigured(),
      defaultModel: resolveGeminiSelection(),
      models: GEMINI_MODELS,
      paidTierInfo: PAID_TIER_MODELS_INFO,
    },
  });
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
      preferences: {
        geminiModel: prefs?.geminiModel ?? null,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load account.';
    res.status(500).json({ error: message });
  }
});

// Fast single-round-trip bootstrap for signed-in users
app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const [prefs, convs, projs, stats] = await Promise.all([
      getPreferencesForUser(user.id),
      listConversationsForUser(user.id),
      listProjectsForUser(user.id),
      getStudyStatsForUser(user.id),
    ]);
    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
      preferences: {
        geminiModel: prefs?.geminiModel ?? null,
      },
      conversations: convs,
      projects: projs,
      stats,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to load workspace.';
    res.status(500).json({ error: message });
  }
});

const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Please enter a name.')
    .max(60, 'Name must be 60 characters or fewer.'),
});

app.put('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = profileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid name.',
      });
      return;
    }
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const updated = await updateDisplayNameForUser(user.id, parsed.data.displayName);
    if (!updated) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    res.json({
      user: {
        id: updated.id,
        email: updated.email,
        displayName: updated.displayName,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update name.';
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
    res.json({
      preferences: {
        geminiModel: updated?.geminiModel ?? null,
      },
    });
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

app.patch('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: 'Invalid workspace ID.' });
      return;
    }
    const patchSchema = z.object({
      name: z.string().trim().min(1).max(80).optional(),
      description: z.string().trim().max(400).optional(),
      mode: z
        .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf'])
        .optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid workspace update.' });
      return;
    }
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? null);
    const updated = await updateProjectForUser(user.id, projectId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    res.json({ project: updated });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update workspace.';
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
        .enum(['general', 'assignment', 'project', 'research', 'coding', 'pdf'])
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

// Core Google Gemini chat endpoint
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
    const data = parsed.data;

    const [prefs, existingConv, extractedText] = await Promise.all([
      getPreferencesForUser(user.id),
      data.conversationId
        ? getConversationForUser(user.id, data.conversationId)
        : Promise.resolve(null),
      data.attachment && data.attachment.mimeType !== 'application/pdf'
        ? extractAttachmentText(data.attachment.mimeType, data.attachment.base64)
        : Promise.resolve(undefined),
    ]);

    let conversation = existingConv;

    if (data.conversationId && !conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    let existingMessages: Awaited<ReturnType<typeof getMessagesForConversation>> = [];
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
    } else {
      existingMessages = (await getMessagesForConversation(user.id, conversation.id)) ?? [];
    }

    const history = (existingMessages ?? []).slice(-6).map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const attachment: AttachmentPayload | null = data.attachment
      ? {
          ...data.attachment,
          extractedText,
        }
      : null;

    const modeConfig = getModeConfig(data.mode);
    const [userMessage, geminiResult] = await Promise.all([
      addMessage({
        conversationId: conversation.id,
        userId: user.id,
        role: 'user',
        content: data.prompt,
        attachmentName: attachment?.name ?? null,
        attachmentType: attachment?.mimeType ?? null,
        attachmentSize: attachment?.size ?? null,
      }),
      runGeminiAssistant({
        prompt: data.prompt,
        mode: data.mode,
        systemInstruction: `${modeConfig.systemPrompt}${getLanguageInstruction(data.responseLanguage)}`,
        history,
        attachment,
        geminiModel: data.geminiModel ?? prefs?.geminiModel,
        responseMode: data.responseMode,
      }),
    ]);

    if (geminiResult.status !== 'ok') {
      const status =
        geminiResult.status === 'rate_limited'
          ? 429
          : geminiResult.status === 'unconfigured'
            ? 503
            : geminiResult.status === 'timeout'
              ? 504
              : 502;
      res.status(status).json({ error: geminiResult.finalAnswer });
      return;
    }

    const assistantMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'assistant',
      content: geminiResult.finalAnswer,
      modelContributions: [geminiResult.response],
      synthesisMeta: {
        managerProvider: 'gemini',
        managerModel: geminiResult.modelId,
        disagreements: [],
        uncertainties: [],
        unsupportedClaims: [],
        sources: geminiResult.sources,
        succeededCount: 1,
        totalCount: 1,
        note: geminiResult.routeReason,
        taskType: geminiResult.taskType,
        taskLabel: geminiResult.taskLabel,
        responseMode: geminiResult.responseMode,
        usedUrlContext: geminiResult.usedUrlContext,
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
    console.error('Gemini chat error:', error);
    const message = error instanceof Error ? error.message : 'Unable to process request.';
    res.status(500).json({ error: message });
  }
});

// Real-time Server-Sent Events streaming endpoint for instant word-by-word replies
app.post('/api/chat/stream', requireAuth, async (req: AuthRequest, res) => {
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? null,
    );
    const data = parsed.data;

    const [prefs, existingConv, extractedText] = await Promise.all([
      getPreferencesForUser(user.id),
      data.conversationId
        ? getConversationForUser(user.id, data.conversationId)
        : Promise.resolve(null),
      data.attachment && data.attachment.mimeType !== 'application/pdf'
        ? extractAttachmentText(data.attachment.mimeType, data.attachment.base64)
        : Promise.resolve(undefined),
    ]);

    let conversation = existingConv;
    if (data.conversationId && !conversation) {
      sendEvent('error', { error: 'Conversation not found.' });
      res.end();
      return;
    }

    let existingMessages: Awaited<ReturnType<typeof getMessagesForConversation>> = [];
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
    } else {
      existingMessages = (await getMessagesForConversation(user.id, conversation.id)) ?? [];
    }

    const history = (existingMessages ?? []).slice(-6).map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const attachment: AttachmentPayload | null = data.attachment
      ? {
          ...data.attachment,
          extractedText,
        }
      : null;

    const modeConfig = getModeConfig(data.mode);
    const [userMessage, geminiResult] = await Promise.all([
      addMessage({
        conversationId: conversation.id,
        userId: user.id,
        role: 'user',
        content: data.prompt,
        attachmentName: attachment?.name ?? null,
        attachmentType: attachment?.mimeType ?? null,
        attachmentSize: attachment?.size ?? null,
      }),
      runGeminiAssistant({
        prompt: data.prompt,
        mode: data.mode,
        systemInstruction: `${modeConfig.systemPrompt}${getLanguageInstruction(data.responseLanguage)}`,
        history,
        attachment,
        geminiModel: data.geminiModel ?? prefs?.geminiModel,
        responseMode: data.responseMode,
        signal: abortController.signal,
        onRoute: (route) => {
          sendEvent('route', {
            modelId: route.modelId,
            label: route.label,
            reason: route.reason,
            useUrlContext: route.useUrlContext,
            taskType: route.taskType,
            taskLabel: route.taskLabel,
            responseMode: route.responseMode,
          });
        },
        onDelta: (text) => {
          sendEvent('delta', { text });
        },
        onResetStream: () => {
          sendEvent('reset', {});
        },
      }),
    ]);

    if (clientClosed || abortController.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }

    if (geminiResult.status !== 'ok') {
      sendEvent('error', { error: geminiResult.finalAnswer });
      if (!res.writableEnded) res.end();
      return;
    }

    const assistantMessage = await addMessage({
      conversationId: conversation.id,
      userId: user.id,
      role: 'assistant',
      content: geminiResult.finalAnswer,
      modelContributions: [geminiResult.response],
      synthesisMeta: {
        managerProvider: 'gemini',
        managerModel: geminiResult.modelId,
        disagreements: [],
        uncertainties: [],
        unsupportedClaims: [],
        sources: geminiResult.sources,
        succeededCount: 1,
        totalCount: 1,
        note: geminiResult.routeReason,
        taskType: geminiResult.taskType,
        taskLabel: geminiResult.taskLabel,
        responseMode: geminiResult.responseMode,
        usedUrlContext: geminiResult.usedUrlContext,
      },
    });

    sendEvent('done', {
      conversation,
      userMessage,
      assistantMessage,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
      routeLabel: geminiResult.routeLabel,
      routeReason: geminiResult.routeReason,
      taskType: geminiResult.taskType,
      taskLabel: geminiResult.taskLabel,
      responseMode: geminiResult.responseMode,
      latencyMs: geminiResult.latencyMs,
    });
    res.end();
  } catch (error) {
    console.error('Gemini stream error:', error);
    const message = error instanceof Error ? error.message : 'Unable to process request.';
    sendEvent('error', { error: message });
    if (!res.writableEnded) res.end();
  }
});

// Public metadata for Smart AI Tool Hub (no secrets)
app.get('/api/tools', (_req, res) => {
  res.json({ tools: AI_TOOLS });
});

// Fast live-streaming runner for dedicated Smart AI Tool Hub tools
app.post('/api/tools/run', requireAuth, async (req: AuthRequest, res) => {
  const parsed = toolRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tool request.' });
    return;
  }

  const tool = getToolDefinition(parsed.data.toolId);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }

  for (const field of tool.fields) {
    if (field.required && !(parsed.data.inputs[field.key] ?? '').trim()) {
      res.status(400).json({ error: `Please fill in "${field.label}".` });
      return;
    }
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildToolPrompt(parsed.data.toolId, parsed.data.inputs);

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: built.mode,
      systemInstruction: built.systemInstruction,
      history: [],
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', {
          modelId: route.modelId,
          label: route.label,
          reason: route.reason,
        });
      },
      onDelta: (text) => {
        sendEvent('delta', { text });
      },
      onResetStream: () => {
        sendEvent('reset', {});
      },
    });

    sendEvent('done', {
      content: result.finalAnswer,
      modelLabel: result.routeLabel,
      routeReason: result.routeReason,
      latencyMs: result.latencyMs,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Tool run error:', error);
    const message = error instanceof Error ? error.message : 'Unable to run tool.';
    sendEvent('error', { error: message });
    if (!res.writableEnded) res.end();
  }
});

// Student Study Mode — streaming runner for Easy Explain, 2/5/10-Mark, Unit Notes, Code Tutor, Schedule, Exam Mode
app.post('/api/study/run', requireAuth, async (req: AuthRequest, res) => {
  const parsed = studyRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid study mode request.' });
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildStudyPrompt(parsed.data.toolId, parsed.data.inputs);

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: built.mode,
      systemInstruction: `${built.systemInstruction}${getLanguageInstruction(parsed.data.responseLanguage)}`,
      history: [],
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', { modelId: route.modelId, label: route.label });
      },
      onDelta: (text) => sendEvent('delta', { text }),
      onResetStream: () => sendEvent('reset', {}),
    });

    sendEvent('done', {
      content: result.finalAnswer,
      modelLabel: result.routeLabel,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Study mode run error:', error);
    sendEvent('error', { error: error instanceof Error ? error.message : 'Unable to generate study material.' });
    if (!res.writableEnded) res.end();
  }
});

// AI Coding Assistant — streaming code generation, line-by-line walkthrough, error debugging, sample I/O, algorithms & viva Q&A
app.post('/api/coding/run', requireAuth, async (req: AuthRequest, res) => {
  const parsed = codingRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coding assistant request.' });
    return;
  }

  const { action, code, prompt, errorMessage } = parsed.data;
  if (action === 'generate' && !prompt.trim()) {
    res.status(400).json({ error: 'Please describe the code you want to generate.' });
    return;
  }
  if (action === 'explain' && !code.trim()) {
    res.status(400).json({ error: 'Please paste or write some code to explain line by line.' });
    return;
  }
  if (action === 'error' && !code.trim() && !errorMessage.trim()) {
    res.status(400).json({ error: 'Please paste your error message or code to diagnose.' });
    return;
  }
  if ((action === 'io' || action === 'algorithm' || action === 'viva') && !code.trim() && !prompt.trim()) {
    res.status(400).json({ error: 'Please enter a topic or paste your code first.' });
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildCodingPrompt(parsed.data);

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: built.mode,
      systemInstruction: `${built.systemInstruction}${getLanguageInstruction(parsed.data.responseLanguage)}`,
      history: [],
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', { modelId: route.modelId, label: route.label });
      },
      onDelta: (text) => sendEvent('delta', { text }),
      onResetStream: () => sendEvent('reset', {}),
    });

    sendEvent('done', {
      content: result.finalAnswer,
      modelLabel: result.routeLabel,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Coding assistant run error:', error);
    sendEvent('error', {
      error: error instanceof Error ? error.message : 'Unable to process your code right now.',
    });
    if (!res.writableEnded) res.end();
  }
});

function isRecitationError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const code = String((err as { code?: unknown; error?: { code?: unknown } })?.code ?? (err as { error?: { code?: unknown } })?.error?.code ?? '').toLowerCase();
  return msg.includes('recitation') || msg.includes('copyright') || code === 'recitation';
}

async function generateStudyJson(params: {
  client: NonNullable<ReturnType<typeof getGeminiClient>>;
  models: string[];
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<{ raw: string; modelId: string }> {
  const timeoutMs = params.timeoutMs ?? 25_000;
  let lastError: unknown = null;

  for (let i = 0; i < params.models.length; i += 1) {
    const modelId = params.models[i]!;
    const isRetry = i > 0;
    const retryNote = isRetry
      ? '\n\nIMPORTANT: Use completely fresh, original, everyday wording and simple student-friendly examples. Do NOT copy standard textbook sentences verbatim.'
      : '';

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const request = params.client.interactions.create({
        model: modelId,
        system_instruction: `${params.systemInstruction}${retryNote}`,
        input: params.input,
        generation_config: {
          thinking_level: modelId === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
        store: false,
        stream: false,
      }) as Promise<{ output_text?: string }>;

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Study JSON timeout after ${timeoutMs}ms`)), timeoutMs);
      });

      const interaction = await Promise.race([request, timeoutPromise]);
      const raw = interaction.output_text?.trim() ?? '';
      if (!raw) {
        lastError = new Error('Gemini returned an empty response.');
        continue;
      }
      return { raw, modelId };
    } catch (err) {
      lastError = err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw lastError ?? new Error('Unable to generate study content.');
}

// Student Study Mode — interactive MCQs with explanations (structured JSON)
app.post('/api/study/mcqs', requireAuth, async (req: AuthRequest, res) => {
  const parsed = studyMcqSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid MCQ request.' });
    return;
  }

  const rate = checkRateLimit(req.user!.uid);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
    res.status(429).json({ error: rate.message, retryAfterSec: rate.retryAfterSec });
    return;
  }

  const client = getGeminiClient();
  if (!client) {
    res.status(503).json({ error: 'Google Gemini is not configured on the server.' });
    return;
  }

  try {
    const { topic, count, difficulty } = parsed.data;
    const { raw } = await generateStudyJson({
      client,
      models: ['gemini-helium', 'gemini-3.5-flash-lite'],
      systemInstruction:
        'You create accurate, fair exam-style multiple-choice questions for school and college students. Paraphrase every question, option, and explanation in your own original, conversational words—never quote textbook definitions verbatim. Never use raw LaTeX delimiters or backslashes; write plain readable math symbols like x², √x, a / b, ≤, ≥, ≠. Every explanation must be short, friendly, and clear.',
      input: `Create exactly ${count} original ${difficulty}-level multiple-choice questions testing understanding (with practical examples where helpful) for:\n\n${topic}`,
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
            correctIndex: { type: 'integer' },
            explanation: { type: 'string' },
          },
          required: ['question', 'options', 'correctIndex', 'explanation'],
        },
      },
    });

    const parsedItems = safeParseJson<StudyMcqItem[]>(raw);
    const items = (parsedItems ?? [])
      .filter(
        (q) =>
          q &&
          typeof q.question === 'string' &&
          Array.isArray(q.options) &&
          q.options.length >= 2 &&
          typeof q.correctIndex === 'number' &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.options.length,
      )
      .slice(0, Number(count));

    if (items.length === 0) {
      res.status(502).json({ error: 'Could not generate clean MCQs. Please try again with a clearer topic.' });
      return;
    }

    res.json({
      questions: items,
      quota: { remainingHour: rate.remainingHour, limitHour: rate.limitHour },
    });
  } catch (error) {
    console.error('Study MCQs error:', error);
    if (isRecitationError(error)) {
      res.status(400).json({
        error: 'Gemini blocked this wording as too close to source text. Try rephrasing your topic or adding your own notes.',
      });
      return;
    }
    res.status(502).json({ error: 'Gemini could not generate MCQs right now. Please retry in a moment.' });
  }
});

// Student Study Mode — interactive flip flashcards (structured JSON)
app.post('/api/study/flashcards', requireAuth, async (req: AuthRequest, res) => {
  const parsed = studyFlashcardsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid flashcard request.' });
    return;
  }

  const rate = checkRateLimit(req.user!.uid);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
    res.status(429).json({ error: rate.message, retryAfterSec: rate.retryAfterSec });
    return;
  }

  const client = getGeminiClient();
  if (!client) {
    res.status(503).json({ error: 'Google Gemini is not configured on the server.' });
    return;
  }

  try {
    const { topic, count } = parsed.data;
    const { raw } = await generateStudyJson({
      client,
      models: ['gemini-3.5-flash-lite', 'gemini-helium'],
      systemInstruction:
        'You create concise, high-retention study flashcards for students. Front should be a short original question or cue. Back should be a crisp 1-to-3 sentence explanation paraphrased in your own original everyday words—never copy textbook wording verbatim. Do not use raw LaTeX delimiters.',
      input: `Create exactly ${count} original study flashcards with simple, everyday explanations for:\n\n${topic}`,
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            front: { type: 'string' },
            back: { type: 'string' },
          },
          required: ['front', 'back'],
        },
      },
    });

    const parsedCards = safeParseJson<StudyFlashcardItem[]>(raw);
    const cards = (parsedCards ?? [])
      .filter((c) => c && typeof c.front === 'string' && typeof c.back === 'string' && c.front.trim() && c.back.trim())
      .slice(0, Number(count));

    if (cards.length === 0) {
      res.status(502).json({ error: 'Could not generate flashcards. Please try again with a clearer topic.' });
      return;
    }

    res.json({
      cards,
      quota: { remainingHour: rate.remainingHour, limitHour: rate.limitHour },
    });
  } catch (error) {
    console.error('Study flashcards error:', error);
    if (isRecitationError(error)) {
      res.status(400).json({
        error: 'Gemini blocked this wording as too close to source text. Try rephrasing your topic or adding your own notes.',
      });
      return;
    }
    res.status(502).json({ error: 'Gemini could not generate flashcards right now. Please retry in a moment.' });
  }
});

// Chat with PDF & Documents — page-aware streaming Q&A with source page citations
app.post('/api/docs/ask', requireAuth, async (req: AuthRequest, res) => {
  const parsed = docChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid document question request.',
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

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildDocChatPrompt(parsed.data);
    sendEvent('sources', {
      pages: built.selectedPageNumbers,
      truncated: built.truncated,
    });

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: 'pdf',
      systemInstruction: `${built.systemInstruction}${getLanguageInstruction(parsed.data.responseLanguage)}`,
      history: (parsed.data.history ?? []).slice(-6),
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', { modelId: route.modelId, label: route.label });
      },
      onDelta: (text) => sendEvent('delta', { text }),
      onResetStream: () => sendEvent('reset', {}),
    });

    const citedPages = extractCitedPages(
      result.finalAnswer,
      parsed.data.totalPages,
      parsed.data.pageLabel,
    );
    const sourcePages =
      citedPages.length > 0 ? citedPages : built.selectedPageNumbers.slice(0, 6);

    sendEvent('done', {
      content: result.finalAnswer,
      sourcePages,
      citedExplicitly: citedPages.length > 0,
      modelLabel: result.routeLabel,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Document Lab ask error:', error);
    sendEvent('error', {
      error:
        error instanceof Error
          ? error.message
          : 'Unable to answer from this document right now.',
    });
    if (!res.writableEnded) res.end();
  }
});

// Career & Job Assistant — streaming runner (cover letter, interview Qs, JD summary, skill gap)
app.post('/api/career/run', requireAuth, async (req: AuthRequest, res) => {
  const parsed = careerRunSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid career tool request.' });
    return;
  }

  const rate = checkRateLimit(req.user!.uid);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
    res.status(429).json({ error: rate.message, retryAfterSec: rate.retryAfterSec });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildCareerStreamPrompt(parsed.data.toolId, parsed.data.inputs);

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: built.mode,
      systemInstruction: built.systemInstruction,
      history: [],
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', { modelId: route.modelId, label: route.label });
      },
      onDelta: (text) => sendEvent('delta', { text }),
      onResetStream: () => sendEvent('reset', {}),
    });

    sendEvent('done', {
      content: result.finalAnswer,
      modelLabel: result.routeLabel,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Career run error:', error);
    sendEvent('error', {
      error: error instanceof Error ? error.message : 'Unable to generate career content.',
    });
    if (!res.writableEnded) res.end();
  }
});

// Career & Job Assistant — honest Resume vs. Job Description comparison (structured JSON)
app.post('/api/career/match', requireAuth, async (req: AuthRequest, res) => {
  const parsed = careerMatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Please provide both your resume and a job description.',
    });
    return;
  }

  const rate = checkRateLimit(req.user!.uid);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
    res.status(429).json({ error: rate.message, retryAfterSec: rate.retryAfterSec });
    return;
  }

  const client = getGeminiClient();
  if (!client) {
    res.status(503).json({ error: 'Google Gemini is not configured on the server.' });
    return;
  }

  try {
    const { resumeText, jobDescription } = parsed.data;
    const { raw } = await generateStudyJson({
      client,
      models: ['gemini-helium', 'gemini-3.5-flash-lite'],
      systemInstruction:
        'You are an honest career reviewer comparing a candidate resume against a job description. CRITICAL ETHICS RULE: NEVER invent, fabricate, or suggest claiming qualifications, employers, metrics, tools, or degrees the candidate does not already have. Clearly list (1) matched skills present in BOTH documents, (2) missing required/preferred skills absent from the resume, (3) important JD keywords missing from phrasing, (4) honest phrasing improvements using only real facts from the resume, and (5) realistic next steps to close gaps honestly.',
      input: `Compare this candidate's resume against the job description.\n\n=== RESUME ===\n${resumeText}\n\n=== JOB DESCRIPTION ===\n${jobDescription}`,
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          matchLabel: {
            type: 'string',
            enum: ['Strong match', 'Moderate match', 'Early match'],
          },
          matchedSkills: { type: 'array', items: { type: 'string' } },
          missingSkills: { type: 'array', items: { type: 'string' } },
          keywordGaps: { type: 'array', items: { type: 'string' } },
          honestImprovements: { type: 'array', items: { type: 'string' } },
          nextSteps: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'summary',
          'matchLabel',
          'matchedSkills',
          'missingSkills',
          'keywordGaps',
          'honestImprovements',
          'nextSteps',
        ],
      },
      timeoutMs: 28_000,
    });

    const data = safeParseJson<ResumeMatchResult>(raw);
    if (!data || typeof data.summary !== 'string') {
      res.status(502).json({ error: 'Could not parse the comparison result. Please retry.' });
      return;
    }

    const toStringList = (arr: unknown): string[] =>
      Array.isArray(arr)
        ? arr.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20)
        : [];

    const matchLabel =
      data.matchLabel === 'Strong match' ||
      data.matchLabel === 'Moderate match' ||
      data.matchLabel === 'Early match'
        ? data.matchLabel
        : 'Moderate match';

    res.json({
      result: {
        summary: data.summary.trim(),
        matchLabel,
        matchedSkills: toStringList(data.matchedSkills),
        missingSkills: toStringList(data.missingSkills),
        keywordGaps: toStringList(data.keywordGaps),
        honestImprovements: toStringList(data.honestImprovements),
        nextSteps: toStringList(data.nextSteps),
      },
      quota: { remainingHour: rate.remainingHour, limitHour: rate.limitHour },
    });
  } catch (error) {
    console.error('Career match error:', error);
    res.status(502).json({
      error: 'Gemini could not compare your resume right now. Please retry in a moment.',
    });
  }
});

// Career & Job Assistant — interactive multi-turn mock interviewer
app.post('/api/career/mock', requireAuth, async (req: AuthRequest, res) => {
  const parsed = careerMockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid mock interview request.',
    });
    return;
  }

  const rate = checkRateLimit(req.user!.uid);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec ?? 60));
    res.status(429).json({ error: rate.message, retryAfterSec: rate.retryAfterSec });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      abortController.abort();
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const built = buildMockInterviewPrompt(parsed.data);

    const result = await runGeminiAssistant({
      prompt: built.prompt,
      mode: 'project',
      systemInstruction: built.systemInstruction,
      history: [],
      attachment: null,
      geminiModel: built.preferredModel,
      signal: abortController.signal,
      onRoute: (route) => {
        sendEvent('route', { modelId: route.modelId, label: route.label });
      },
      onDelta: (text) => sendEvent('delta', { text }),
      onResetStream: () => sendEvent('reset', {}),
    });

    sendEvent('done', {
      content: result.finalAnswer,
      modelLabel: result.routeLabel,
      quota: {
        remainingHour: rate.remainingHour,
        limitHour: rate.limitHour,
      },
    });
    res.end();
  } catch (error) {
    console.error('Mock interview error:', error);
    sendEvent('error', {
      error: error instanceof Error ? error.message : 'Unable to continue the mock interview.',
    });
    if (!res.writableEnded) res.end();
  }
});

// Catch-all JSON 404 for unknown API endpoints
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Consistent JSON error handler (e.g. malformed JSON body or oversized payload)
app.use(
  (
    err: { status?: number; statusCode?: number; type?: string },
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large. Please upload a smaller file.' });
      return;
    }
    if (err.type === 'entity.parse.failed' || err.status === 400 || err.statusCode === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    console.error('Unhandled Express error:', err);
    res.status(500).json({ error: 'Unexpected server error. Please try again.' });
  },
);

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
