import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from './app';
import { readChatStream } from '../client/chat-stream';

const request = {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
  body: JSON.stringify({ sessionId: crypto.randomUUID(), messages: [{ role: 'user', content: 'Hello' }] }),
};

test('stream sends real progress followed by a validated final result', async () => {
  const app = createApp(async (_, { onStatus, signal }) => {
    assert.ok(signal);
    onStatus?.('searching');
    onStatus?.('reading');
    return { message: { role: 'assistant', content: 'Found it.' }, model: 'test' };
  });
  const response = await app.request('/api/chat', request);
  assert.match(response.headers.get('content-type')!, /application\/x-ndjson/);
  const statuses: string[] = [];
  const result = await readChatStream(response, (status) => statuses.push(status));
  assert.equal(result.message.content, 'Found it.');
  assert.deepEqual(statuses, ['thinking', 'searching', 'reading']);
});

test('stream errors stay generic and do not become successful answers', async (t) => {
  t.mock.method(console, 'error', () => {});
  const app = createApp(async () => { throw new Error('provider-secret'); });
  const response = await app.request('/api/chat', request);
  const text = await response.text();
  assert.doesNotMatch(text, /provider-secret/);
  await assert.rejects(readChatStream(new Response(text), () => {}), /Reply failed/);
  await assert.rejects(readChatStream(new Response('{"type":"status","status":"searching"}\n'), () => {}), /Incomplete/);
});

test('stream parser handles arbitrary byte splits including UTF-8', async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ type: 'result', result: {
    message: { role: 'assistant', content: 'Hello 🌙' }, model: 'test',
  } }));
  const response = new Response(new ReadableStream({ start(controller) {
    for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
    controller.close();
  } }));
  assert.equal((await readChatStream(response, () => {})).message.content, 'Hello 🌙');
});
