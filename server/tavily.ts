import { z } from 'zod';

export type SearchHit = { title: string; url: string; content: string };
export type PageContent = { url: string; content: string };

// This is the provider boundary. The research loop knows nothing about Tavily.
export interface ResearchProvider {
  search(query: string, signal: AbortSignal): Promise<SearchHit[]>;
  readPages(urls: string[], signal: AbortSignal): Promise<PageContent[]>;
}

const searchSchema = z.object({ results: z.array(z.object({
  title: z.string(), url: z.string(), content: z.string(),
})) });
const extractSchema = z.object({ results: z.array(z.object({
  url: z.string(), raw_content: z.string(),
})) });

export function createTavilyProvider(apiKey: string, fetcher: typeof fetch = fetch): ResearchProvider {
  async function post(endpoint: 'search' | 'extract', body: object, signal: AbortSignal): Promise<unknown> {
    try {
      const response = await fetcher(`https://api.tavily.com/${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
        redirect: 'error',
      });
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new Error('Provider unavailable');
      }
      // Bound transport memory before parsing potentially large page responses.
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 1_000_000) throw new Error('Response too large');
          chunks.push(value);
        }
      } finally {
        await reader.cancel();
        reader.releaseLock();
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      // Never forward provider response bodies, headers, URLs, or credentials.
      throw new Error('Web research service unavailable or timed out.');
    }
  }

  return {
    async search(query, signal) {
      const data = await post('search', {
        query, search_depth: 'basic', auto_parameters: false, max_results: 5,
        include_answer: false, include_raw_content: false, include_images: false,
      }, signal);
      const parsed = searchSchema.safeParse(data);
      if (!parsed.success) throw new Error('Web search returned an invalid response.');
      return parsed.data.results.slice(0, 5);
    },
    async readPages(urls, signal) {
      const data = await post('extract', {
        urls, extract_depth: 'basic', format: 'text', include_images: false, timeout: 10,
      }, signal);
      const parsed = extractSchema.safeParse(data);
      if (!parsed.success) throw new Error('Page reading returned an invalid response.');
      return parsed.data.results.map(({ url, raw_content }) => ({ url, content: raw_content }));
    },
  };
}
