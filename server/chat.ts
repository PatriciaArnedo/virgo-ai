import { readFile } from 'node:fs/promises';
import { generateText } from 'ai';
import { context } from '@opentelemetry/api';
import { setSession } from '@arizeai/openinference-core';
import type { LanguageModel } from 'ai';
import type { ChatRequest, ChatResponse } from '../shared/chat';
import { modelOptions } from './models';

export async function replyToMessage(
  request: ChatRequest,
  model: LanguageModel,
  tracingEnabled = false,
): Promise<ChatResponse> {
  // One instruction snapshot per turn; edits apply on the next request.
  const system = await readFile(new URL('./prompts/shared.md', import.meta.url), 'utf8');
  const result = await context.with(setSession(context.active(), { sessionId: request.sessionId }), () => generateText({
    model,
    system,
    messages: request.messages,
    providerOptions: modelOptions,
    maxOutputTokens: 2_048,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(60_000),
    experimental_telemetry: {
      isEnabled: tracingEnabled,
      functionId: 'virgo.chat',
    },
  }));
  if (!result.text.trim() || result.finishReason === 'length') {
    throw new Error('The model did not return a complete answer.');
  }
  return {
    message: { role: 'assistant', content: result.text },
    model: result.response.modelId,
  };
}
