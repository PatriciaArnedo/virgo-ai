import { z } from 'zod';

export const chatRequestSchema = z.object({
  sessionId: z.uuid(),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(16_000),
  }).strict()).min(1).max(39),
}).strict().superRefine(({ messages }, ctx) => {
  if (messages.some((message, i) => message.role !== (i % 2 === 0 ? 'user' : 'assistant'))
    || messages.at(-1)?.role !== 'user') {
    ctx.addIssue({ code: 'custom', message: 'Messages must alternate and end with a user message.' });
  }
  if (messages.reduce((length, message) => length + message.content.length, 0) > 64_000) {
    ctx.addIssue({ code: 'custom', message: 'Conversation is too long. Start a new conversation.' });
  }
});

export const sourceSchema = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  url: z.url().refine((value) => new URL(value).protocol === 'https:'),
  fetchedAt: z.iso.datetime(),
  evidence: z.enum(['snippet', 'page']),
});

export const researchStatusSchema = z.enum(['thinking', 'searching', 'reading', 'answering']);

export const chatResponseSchema = z.object({
  message: z.object({ role: z.literal('assistant'), content: z.string().min(1) }),
  model: z.string(),
  sources: z.array(sourceSchema).optional(),
  warnings: z.array(z.string()).optional(),
});

export const chatEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('status'), status: researchStatusSchema }),
  z.object({ type: z.literal('result'), result: chatResponseSchema }),
  z.object({ type: z.literal('error'), error: z.string() }),
]);

export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type Message = ChatRequest['messages'][number];
export type ChatResponse = z.infer<typeof chatResponseSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type ResearchStatus = z.infer<typeof researchStatusSchema>;
export type ChatEvent = z.infer<typeof chatEventSchema>;
export type ReplyOptions = {
  signal?: AbortSignal;
  onStatus?: (status: ResearchStatus) => void;
};
