import assert from 'node:assert/strict';
import { readConfig } from '../server/config';
import { startTelemetry } from '../server/telemetry';
import { createModel } from '../server/models';
import { replyToMessage } from '../server/chat';
import { createApp } from '../server/app';
import { createTavilyProvider } from '../server/tavily';
import type { Message } from '../shared/chat';

// A real, paid API request using synthetic text. Tracing follows the .env flag.
const config = readConfig();
const telemetry = startTelemetry(config);
const model = createModel(config);
const researchCheck = process.argv.includes('--research');
if (researchCheck && !config.TAVILY_API_KEY) throw new Error('Set TAVILY_API_KEY for the research smoke check.');
const research = config.TAVILY_API_KEY ? createTavilyProvider(config.TAVILY_API_KEY) : undefined;
const app = createApp((request, options) => replyToMessage(request, model, config.ARIZE_TRACING_ENABLED, research, options), config.ARIZE_TRACING_ENABLED, Boolean(research));
const sessionId = crypto.randomUUID();
const prompts = [researchCheck
  ? 'Search the web for Tavily official documentation about basic search. Read one official result with read_pages, then briefly explain whether search can return a generated answer or source snippets. Cite the page you actually read.'
  : 'Reply with exactly: Virgo is ready.'];
if (process.argv.includes('--session') && !researchCheck) prompts.push('Repeat your previous reply exactly.');
const messages: Message[] = [];
console.log(`Smoke session: ${sessionId}`);
try {
  for (const prompt of prompts) {
    messages.push({ role: 'user', content: prompt });
    const response = await app.request('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, messages }),
    });
    assert.equal(response.status, 200, 'Chat request must succeed');
    const result = await response.json();
    if (researchCheck) {
      assert.ok(result.sources?.some((source: { evidence: string }) => source.evidence === 'page'), 'Must cite a successfully read page');
      assert.match(result.message.content, /\[\d+\]/);
      assert.equal(result.warnings?.length ?? 0, 0, 'Research must complete without warnings');
      console.log('Research sources:', result.sources.map((source: { url: string; evidence: string }) => ({ url: source.url, evidence: source.evidence })));
      console.log('Synthetic answer:', result.message.content);
    } else {
      assert.match(result.message.content, /Virgo is ready/i);
    }
    messages.push(result.message);
    console.log(`Turn ${messages.length / 2} passed (${result.model}).`);
  }
  console.log(telemetry ? `AX project: ${config.ARIZE_PROJECT_NAME}. Verify the emitted trace ID in AX.` : 'AX tracing is disabled.');
} finally {
  await telemetry?.forceFlush();
  await telemetry?.shutdown();
}
