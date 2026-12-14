import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { stream } from 'hono/streaming';
import { serveStatic } from '@hono/node-server/serve-static';
import { chatRequestSchema } from '../shared/chat';
import type { ChatEvent, ChatRequest, ChatResponse, ReplyOptions } from '../shared/chat';

export function createApp(
  reply: (request: ChatRequest, options: ReplyOptions) => Promise<ChatResponse>,
  tracingEnabled = false,
  researchEnabled = false,
) {
  const app = new Hono();

  app.get('/api/health', (c) => c.json({ status: 'ok', tracingEnabled, researchEnabled }));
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
    const request = parsed.data;
    const errorMessage = 'Virgo couldn’t finish this reply. Your message is still here; please try again.';
    function logError(error: unknown) {
      // Provider errors can contain request bodies and headers; log only safe metadata.
      console.error('Chat request failed', {
        sessionId: request.sessionId,
        errorType: error instanceof Error ? error.name : 'UnknownError',
        status: typeof error === 'object' && error !== null && 'statusCode' in error
          ? error.statusCode : undefined,
      });
    }
    if (c.req.header('accept') === 'application/x-ndjson') {
      c.header('Content-Type', 'application/x-ndjson');
      c.header('Cache-Control', 'no-store');
      c.header('X-Accel-Buffering', 'no');
      return stream(c, async (output) => {
        const controller = new AbortController();
        output.onAbort(() => controller.abort());
        const signal = AbortSignal.any([controller.signal, c.req.raw.signal]);
        // Serialize writes when multiple tools report status at once.
        let writes = Promise.resolve();
        function send(event: ChatEvent) {
          writes = writes.then(async () => {
            if (!signal.aborted) await output.writeln(JSON.stringify(event));
          }).catch(() => { controller.abort(); });
        }
        try {
          send({ type: 'status', status: 'thinking' });
          const result = await reply(request, { signal, onStatus: (status) => send({ type: 'status', status }) });
          send({ type: 'result', result });
        } catch (error) {
          logError(error);
          send({ type: 'error', error: errorMessage });
        }
        await writes;
      });
    }
    try {
      return c.json(await reply(request, { signal: c.req.raw.signal }));
    } catch (error) {
      logError(error);
      return c.json({ error: errorMessage }, 502);
    }
  });
  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));
  app.use('/*', serveStatic({ root: './dist' }));
  return app;
}
