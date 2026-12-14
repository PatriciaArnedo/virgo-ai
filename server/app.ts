import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { serveStatic } from '@hono/node-server/serve-static';
import { chatRequestSchema } from '../shared/chat';
import type { ChatRequest, ChatResponse } from '../shared/chat';

export function createApp(reply: (request: ChatRequest) => Promise<ChatResponse>, tracingEnabled = false) {
  const app = new Hono();

  app.get('/api/health', (c) => c.json({ status: 'ok', tracingEnabled }));
  app.use('/api/chat', bodyLimit({
    maxSize: 128_000,
    onError: (c) => c.json({ error: 'Message is too large.' }, 413),
  }));
  app.post('/api/chat', async (c) => {
    if (c.req.header('content-type')?.split(';')[0].trim() !== 'application/json') {
      return c.json({ error: 'Send application/json.' }, 415);
    }
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json({ error: 'Invalid or oversized conversation. Start a new conversation if needed.' }, 400);
    }
    try {
      return c.json(await reply(parsed.data));
    } catch (error) {
      // Provider errors can contain request bodies and headers; log only safe metadata.
      console.error('Chat request failed', {
        sessionId: parsed.data.sessionId,
        errorType: error instanceof Error ? error.name : 'UnknownError',
        status: typeof error === 'object' && error !== null && 'statusCode' in error
          ? error.statusCode : undefined,
      });
      return c.json({ error: 'Virgo couldn’t finish this reply. Your message is still here; please try again.' }, 502);
    }
  });
  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));
  app.use('/*', serveStatic({ root: './dist' }));
  return app;
}
