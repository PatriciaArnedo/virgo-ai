import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTavilyProvider } from './tavily';
import type { ResearchProvider } from './tavily';
import { createResearch, publicWebUrl } from './research';
import { replyToMessage } from './chat';
import { MockLanguageModelV3 } from 'ai/test';
import type { LanguageModelV3GenerateResult } from '@ai-sdk/provider';

const signal = new AbortController().signal;
const execution = { toolCallId: 'test', messages: [], abortSignal: signal, context: {} };
const url = 'https://docs.tavily.com/documentation/quickstart';
const provider: ResearchProvider = {
  async search() { return [{ title: 'Quickstart', url, content: 'A search snippet.' }]; },
  async readPages(urls) { return urls.map((url) => ({ url, content: 'Full page excerpt.' })); },
};
const request = {
  sessionId: 'e2539065-46f5-49cf-9069-ecc47b10d8e7',
  messages: [{ role: 'user' as const, content: 'Research this topic.' }],
};

test('Tavily uses explicit basic search/extract settings and server-side authentication', async () => {
  const fetcher: typeof fetch = async (input, init) => {
    assert.equal(init?.headers && new Headers(init.headers).get('Authorization'), 'Bearer test-secret');
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal);
    const body = JSON.parse(String(init?.body));
    if (String(input).endsWith('/search')) {
      assert.deepEqual(body, { query: 'test query', search_depth: 'basic', auto_parameters: false,
        max_results: 5, include_answer: false, include_raw_content: false, include_images: false });
      return Response.json({ results: [{ title: 'Title', url, content: 'snippet' }] });
    }
    assert.deepEqual(body, { urls: [url], extract_depth: 'basic', format: 'text', include_images: false, timeout: 10 });
    return Response.json({ results: [{ url, raw_content: 'page' }], failed_results: [] });
  };
  const tavily = createTavilyProvider('test-secret', fetcher);
  assert.equal((await tavily.search('test query', signal))[0].content, 'snippet');
  assert.equal((await tavily.readPages([url], signal))[0].content, 'page');
});

test('provider failures, invalid JSON, and oversized responses are sanitized', async () => {
  for (const response of [
    new Response('secret provider error', { status: 429 }),
    new Response('not JSON secret'),
    Response.json({ results: [{ secret: 'sensitive detail' }] }),
    new Response('x'.repeat(1_000_001)),
  ]) {
    const tavily = createTavilyProvider('test-secret', async () => response);
    await assert.rejects(tavily.search('q', signal), (error: Error) => {
      assert.doesNotMatch(error.message, /secret|sensitive detail/);
      return true;
    });
  }
});

test('only public HTTPS URLs are eligible', () => {
  for (const value of ['http://example.com', 'https://localhost', 'https://localhost.example',
    'https://192.168.1.1', 'https://127.1', 'https://[::1]', 'https://secret@host.com',
    'https://site.local', 'https://host.com:8443', 'file:///etc/passwd', 'javascript:alert(1)']) {
    assert.equal(publicWebUrl(value), undefined, value);
  }
  assert.equal(publicWebUrl(`${url}#section`), url);
});

test('per-turn source registry deduplicates and upgrades only successfully read pages', async () => {
  const research = createResearch(provider, signal);
  const first = await research.tools.search_web.execute!({ query: 'q' }, execution);
  await research.tools.search_web.execute!({ query: 'q again' }, execution);
  assert.equal((first as { results: unknown[] }).results.length, 1);
  assert.equal(research.finish('[1]').sources[0].evidence, 'snippet');
  await research.tools.read_pages.execute!({ sourceIds: [1, 1] }, execution);
  const result = research.finish('Verified [1].');
  assert.equal(result.sources.length, 1);
  assert.equal(result.sources[0].evidence, 'page');
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(createResearch(provider, signal).finish('Hello').sources, []);
  assert.match(research.finish('Claim [99]').warnings.join(' '), /could not be matched/);
});

test('reading unknown source IDs never invokes the provider', async () => {
  const research = createResearch({ ...provider, async readPages() { assert.fail('must not fetch'); } }, signal);
  await assert.rejects(async () => research.tools.read_pages.execute!({ sourceIds: [1] }, execution), /not found/);
});

test('source IDs preserve original query parameters and extraction cannot introduce sources', async () => {
  const originalUrl = `${url}?ref=docs`;
  const research = createResearch({
    async search() { return [{ title: 'Docs', url: originalUrl, content: 'x'.repeat(2_000) }]; },
    async readPages(urls) {
      assert.deepEqual(urls, [originalUrl]);
      return [{ url: originalUrl, content: 'y'.repeat(9_000) }, { url: 'https://unrelated.com', content: 'Unexpected' }];
    },
  }, signal);
  const search = await research.tools.search_web.execute!({ query: 'q' }, execution) as { results: { content: string }[] };
  assert.equal(search.results[0].content.length, 1_500);
  const pages = await research.tools.read_pages.execute!({ sourceIds: [1] }, execution) as { results: { content: string; truncated: boolean }[] };
  assert.equal(pages.results.length, 1);
  assert.equal(pages.results[0].content.length, 8_000);
  assert.equal(pages.results[0].truncated, true);
  assert.equal(research.finish('[1]').sources[0].url, originalUrl);
});

test('overall call and time budgets prevent additional provider work', async (t) => {
  let searches = 0;
  const research = createResearch({ ...provider, async search() { searches++; return []; } }, signal);
  await Promise.allSettled(Array.from({ length: 10 }, () => research.tools.search_web.execute!({ query: 'q' }, execution)));
  assert.equal(searches, 3);
  assert.equal(research.exhausted(), true);
  const start = Date.now();
  const timed = createResearch(provider, signal);
  t.mock.method(Date, 'now', () => start + 86_000);
  assert.equal(timed.exhausted(), true);
  await assert.rejects(async () => timed.tools.search_web.execute!({ query: 'q' }, execution), /Research limit reached/);
});

test('search limits are reserved before concurrent work; failures consume budget', async () => {
  let calls = 0;
  const research = createResearch({ ...provider, async search() { calls++; throw new Error('private'); } }, signal);
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => research.tools.search_web.execute!({ query: 'q' }, execution)));
  assert.equal(calls, 3);
  assert.ok(results.every((result) => result.status === 'rejected'));
  assert.doesNotMatch(research.finish('Cannot verify').warnings.join(' '), /private/);
});

test('page budgets bound parallel reads and partial failures remain visible', async () => {
  let pages = 0;
  // Each call attempts three distinct previously discovered URLs.
  const urls = [url, `${url}?a=1`, `${url}?a=2`];
  const many = createResearch({
    async search() { return urls.map((url) => ({ url, title: 'test', content: 'snippet' })); },
    async readPages(urls) { pages += urls.length; return []; },
  }, signal);
  await many.tools.search_web.execute!({ query: 'q' }, execution);
  const attempts = await Promise.allSettled(Array.from({ length: 3 }, () => many.tools.read_pages.execute!({ sourceIds: [1, 2, 3] }, execution)));
  assert.equal(pages, 6);
  assert.equal(attempts.filter((attempt) => attempt.status === 'rejected').length, 1);
  const result = many.finish('Only a snippet [1]');
  assert.equal(result.sources[0].evidence, 'snippet');
  assert.match(result.warnings.join(' '), /could not be read/);
});

test('aborted research cannot start a provider call', async () => {
  const research = createResearch({ ...provider, async search() { assert.fail('must not call'); } }, AbortSignal.abort());
  await assert.rejects(async () => research.tools.search_web.execute!({ query: 'q' }, execution));
});

function generation(content: LanguageModelV3GenerateResult['content'], tools = false): LanguageModelV3GenerateResult {
  return {
    content, finishReason: { unified: tools ? 'tool-calls' : 'stop', raw: undefined },
    usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
    warnings: [],
  };
}
const searchCall = { type: 'tool-call' as const, toolCallId: 's1', toolName: 'search_web', input: '{"query":"topic"}' };

test('real SDK loop performs search, page read, and synthesis with source metadata', async () => {
  const model = new MockLanguageModelV3({ doGenerate: [
    generation([searchCall], true),
    generation([{ type: 'tool-call', toolCallId: 'r1', toolName: 'read_pages', input: '{"sourceIds":[1]}' }], true),
    generation([{ type: 'text', text: 'Supported finding [1].' }]),
  ] });
  const statuses: string[] = [];
  const response = await replyToMessage(request, model, false, provider, { onStatus: (status) => statuses.push(status) });
  assert.equal(model.doGenerateCalls.length, 3);
  assert.equal(response.sources?.[0].evidence, 'page');
  assert.ok(statuses.includes('searching') && statuses.includes('reading'));
});

test('plain chat still works with research disabled', async () => {
  const model = new MockLanguageModelV3({ doGenerate: generation([{ type: 'text', text: 'Hello!' }]) });
  const response = await replyToMessage(request, model);
  assert.equal(response.message.content, 'Hello!');
  assert.equal(model.doGenerateCalls.length, 1);
  assert.equal(model.doGenerateCalls[0].tools, undefined);
});

test('final step disables tools and failed research can still produce an honest answer', async () => {
  let step = 0;
  const model = new MockLanguageModelV3({ doGenerate: async (options) => {
    if (step++ < 5) return generation([{ ...searchCall, toolCallId: `s${step}` }], true);
    assert.deepEqual(options.toolChoice, { type: 'none' });
    return generation([{ type: 'text', text: 'I could not verify this.' }]);
  } });
  const response = await replyToMessage(request, model, false, { ...provider, async search() { throw new Error('secret'); } });
  assert.equal(model.doGenerateCalls.length, 6);
  assert.match(response.warnings?.join(' ') ?? '', /Search failed/);
});
