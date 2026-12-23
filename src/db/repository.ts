import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  conversations,
  messages,
  projects,
  userPreferences,
  users,
  type StoredModelContribution,
  type StoredSynthesisMeta,
} from './schema.ts';

function sanitizeDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('Database operation failed. Please try again.', { cause: error });
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
) {
  try {
    const [row] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('getOrCreateUser', error);
  }
}

export async function getPreferencesForUser(userId: number) {
  try {
    const [row] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return row ?? null;
  } catch (error) {
    sanitizeDbError('getPreferencesForUser', error);
  }
}

export async function upsertPreferencesForUser(
  userId: number,
  prefs: {
    geminiModel?: string | null;
    groqModel?: string | null;
    openrouterModelA?: string | null;
    openrouterModelB?: string | null;
    managerPreference?: string;
  },
) {
  try {
    const [row] = await db
      .insert(userPreferences)
      .values({
        userId,
        geminiModel: prefs.geminiModel ?? null,
        groqModel: prefs.groqModel ?? null,
        openrouterModelA: prefs.openrouterModelA ?? null,
        openrouterModelB: prefs.openrouterModelB ?? null,
        managerPreference: prefs.managerPreference ?? 'auto',
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          geminiModel: prefs.geminiModel ?? null,
          groqModel: prefs.groqModel ?? null,
          openrouterModelA: prefs.openrouterModelA ?? null,
          openrouterModelB: prefs.openrouterModelB ?? null,
          managerPreference: prefs.managerPreference ?? 'auto',
          updatedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('upsertPreferencesForUser', error);
  }
}

export async function listProjectsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.updatedAt));
  } catch (error) {
    sanitizeDbError('listProjectsForUser', error);
  }
}

export async function createProjectForUser(
  userId: number,
  input: { name: string; description?: string; mode?: string },
) {
  try {
    const [row] = await db
      .insert(projects)
      .values({
        userId,
        name: input.name,
        description: input.description ?? '',
        mode: input.mode ?? 'general',
      })
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('createProjectForUser', error);
  }
}

export async function deleteProjectForUser(userId: number, projectId: number) {
  try {
    const [deleted] = await db
      .delete(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteProjectForUser', error);
  }
}

export async function listConversationsForUser(userId: number) {
  try {
    return await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, userId))
      .orderBy(desc(conversations.updatedAt));
  } catch (error) {
    sanitizeDbError('listConversationsForUser', error);
  }
}

export async function getConversationForUser(userId: number, conversationId: number) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(
        and(eq(conversations.id, conversationId), eq(conversations.userId, userId)),
      );
    return conv ?? null;
  } catch (error) {
    sanitizeDbError('getConversationForUser', error);
  }
}

export async function createConversationForUser(
  userId: number,
  input: { title: string; mode?: string; projectId?: number | null },
) {
  try {
    let validProjectId: number | null = null;
    if (input.projectId) {
      const [proj] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)));
      validProjectId = proj?.id ?? null;
    }

    const [row] = await db
      .insert(conversations)
      .values({
        userId,
        title: input.title,
        mode: input.mode ?? 'general',
        projectId: validProjectId,
      })
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('createConversationForUser', error);
  }
}

export async function updateConversationForUser(
  userId: number,
  conversationId: number,
  input: { title?: string; mode?: string; projectId?: number | null },
) {
  try {
    const existing = await getConversationForUser(userId, conversationId);
    if (!existing) return null;

    let validProjectId = existing.projectId;
    if (input.projectId !== undefined) {
      if (input.projectId === null) {
        validProjectId = null;
      } else {
        const [proj] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)));
        validProjectId = proj?.id ?? null;
      }
    }

    const [row] = await db
      .update(conversations)
      .set({
        title: input.title ?? existing.title,
        mode: input.mode ?? existing.mode,
        projectId: validProjectId,
        updatedAt: new Date(),
      })
      .where(
        and(eq(conversations.id, conversationId), eq(conversations.userId, userId)),
      )
      .returning();
    return row;
  } catch (error) {
    sanitizeDbError('updateConversationForUser', error);
  }
}

export async function deleteConversationForUser(userId: number, conversationId: number) {
  try {
    const [deleted] = await db
      .delete(conversations)
      .where(
        and(eq(conversations.id, conversationId), eq(conversations.userId, userId)),
      )
      .returning();
    return deleted ?? null;
  } catch (error) {
    sanitizeDbError('deleteConversationForUser', error);
  }
}

export async function getMessagesForConversation(
  userId: number,
  conversationId: number,
) {
  try {
    const conv = await getConversationForUser(userId, conversationId);
    if (!conv) return null;

    return await db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.userId, userId),
        ),
      )
      .orderBy(asc(messages.createdAt), asc(messages.id));
  } catch (error) {
    sanitizeDbError('getMessagesForConversation', error);
  }
}

export async function addMessage(input: {
  conversationId: number;
  userId: number;
  role: 'user' | 'assistant';
  content: string;
  attachmentName?: string | null;
  attachmentType?: string | null;
  attachmentSize?: number | null;
  modelContributions?: StoredModelContribution[] | null;
  synthesisMeta?: StoredSynthesisMeta | null;
  generatedImage?: string | null;
}) {
  try {
    const [row] = await db
      .insert(messages)
      .values({
        conversationId: input.conversationId,
        userId: input.userId,
        role: input.role,
        content: input.content,
        attachmentName: input.attachmentName ?? null,
        attachmentType: input.attachmentType ?? null,
        attachmentSize: input.attachmentSize ?? null,
        modelContributions: input.modelContributions ?? null,
        synthesisMeta: input.synthesisMeta ?? null,
        generatedImage: input.generatedImage ?? null,
      })
      .returning();

    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(
        and(
          eq(conversations.id, input.conversationId),
          eq(conversations.userId, input.userId),
        ),
      );

    return row;
  } catch (error) {
    sanitizeDbError('addMessage', error);
  }
}
