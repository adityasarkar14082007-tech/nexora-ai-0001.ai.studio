import { relations } from 'drizzle-orm';
import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface StoredModelContribution {
  slotId: string;
  provider: 'gemini' | 'groq' | 'openrouter';
  label: string;
  modelId: string;
  status: 'ok' | 'error' | 'rate_limited' | 'unconfigured' | 'timeout';
  text?: string;
  error?: string;
  latencyMs: number;
  sources?: string[];
}

export interface StoredSynthesisMeta {
  managerProvider: 'gemini' | 'groq' | 'none';
  managerModel: string;
  disagreements: string[];
  uncertainties: string[];
  unsupportedClaims: string[];
  sources: string[];
  succeededCount: number;
  totalCount: number;
  note?: string;
  taskType?: string;
  taskLabel?: string;
  responseMode?: 'auto' | 'quick' | 'detailed';
  usedUrlContext?: boolean;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  geminiModel: text('gemini_model'),
  groqModel: text('groq_model'),
  openrouterModelA: text('openrouter_model_a'),
  openrouterModelB: text('openrouter_model_b'),
  managerPreference: text('manager_preference').default('auto').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description').default('').notNull(),
  mode: text('mode').default('general').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  mode: text('mode').default('general').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => conversations.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  attachmentName: text('attachment_name'),
  attachmentType: text('attachment_type'),
  attachmentSize: integer('attachment_size'),
  modelContributions: jsonb('model_contributions').$type<StoredModelContribution[]>(),
  synthesisMeta: jsonb('synthesis_meta').$type<StoredSynthesisMeta>(),
  generatedImage: text('generated_image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many, one }) => ({
  projects: many(projects),
  conversations: many(conversations),
  messages: many(messages),
  preferences: one(userPreferences, {
    fields: [users.id],
    references: [userPreferences.userId],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  conversations: many(conversations),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  owner: one(users, {
    fields: [conversations.userId],
    references: [users.id],
  }),
  project: one(projects, {
    fields: [conversations.projectId],
    references: [projects.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  owner: one(users, {
    fields: [messages.userId],
    references: [users.id],
  }),
}));
