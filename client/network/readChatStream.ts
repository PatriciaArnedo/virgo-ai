import { chatEventSchema } from '../../shared/chat';
import type { ChatResponse, ResearchStatus } from '../../shared/chat';

export async function readChatStream(
  response: Response,
  onStatus: (status: ResearchStatus) => void,
): Promise<ChatResponse> {
  if (!response.ok || !response.body) throw new Error('Request failed');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let result: ChatResponse | undefined;
  function consume(line: string) {
    if (!line.trim()) return;
    const event = chatEventSchema.parse(JSON.parse(line));
    if (event.type === 'error') throw new Error('Reply failed');
    if (event.type === 'status') onStatus(event.status);
    if (event.type === 'result') result = event.result;
  }
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      if (buffer.length > 256_000) throw new Error('Reply too large');
      const lines = buffer.split('\n');
      buffer = lines.pop()!;
      lines.forEach(consume);
      if (done) break;
    }
    consume(buffer);
    if (!result) throw new Error('Incomplete reply');
    return result;
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}
