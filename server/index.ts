import { serve } from '@hono/node-server';
import { readConfig } from './config';
import { startTelemetry } from './telemetry';
import { createModel } from './models';
import { replyToMessage } from './chat';
import { createApp } from './app';
import { createTavilyProvider } from './tavily';

const config = readConfig();
const telemetry = startTelemetry(config);
const model = createModel(config);
const research = config.TAVILY_API_KEY ? createTavilyProvider(config.TAVILY_API_KEY) : undefined;
const app = createApp(
  (request, options) => replyToMessage(request, model, config.ARIZE_TRACING_ENABLED, research, options),
  config.ARIZE_TRACING_ENABLED,
  Boolean(research),
);

const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: config.PORT }, (info) => {
  console.log(`Virgo: http://127.0.0.1:${info.port}`);
  console.log(`Model: ${config.IMPLEMENTER_MODEL} | AX tracing: ${telemetry ? config.ARIZE_PROJECT_NAME : 'disabled'}`);
  console.log(`Web research: ${research ? 'enabled' : 'disabled'}`);
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  const deadline = setTimeout(() => process.exit(1), 125_000);
  deadline.unref();
  server.close(() => {
    void Promise.resolve(telemetry?.shutdown()).then(() => process.exit(0), () => process.exit(1));
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
