import assert from 'node:assert/strict';
import { readConfig } from '../server/config';
import { startTelemetry } from '../server/telemetry';
import { createModel } from '../server/models';
import { replyToMessage } from '../server/chat';
import { createApp } from '../server/app';
import type { Message } from '../shared/chat';

// A real, paid API request using synthetic text. Tracing follows the .env flag.
const config = readConfig();
const telemetry = startTelemetry(config);
const model = createModel(config);
const app = createApp((request) => replyToMessage(request, model, config.ARIZE_TRACING_ENABLED), config.ARIZE_TRACING_ENABLED);
const sessionId = crypto.randomUUID();
const prompts = ['Reply with exactly: Virgo is ready.'];
if (process.argv.includes('--session')) prompts.push('Repeat your previous reply exactly.');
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
    assert.match(result.message.content, /Virgo is ready/i);
    messages.push(result.message);
    console.log(`Turn ${messages.length / 2} passed (${result.model}).`);
  }
  console.log(telemetry ? `AX project: ${config.ARIZE_PROJECT_NAME}. Verify the emitted trace ID in AX.` : 'AX tracing is disabled.');
} finally {
  await telemetry?.forceFlush();
  await telemetry?.shutdown();
}
