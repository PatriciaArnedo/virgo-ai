import { readFile } from 'node:fs/promises';
import { generateText, stepCountIs } from 'ai';
import { context } from '@opentelemetry/api';
import { setSession } from '@arizeai/openinference-core';
import type { LanguageModel } from 'ai';
import type { ChatRequest, ChatResponse, ReplyOptions } from '../shared/chat';
import { modelOptions } from './models';
import { createResearch, RESEARCH_LIMITS } from './research';
import type { ResearchProvider } from './tavily';

export async function replyToMessage(
  request: ChatRequest,
  model: LanguageModel,
  tracingEnabled = false,
  provider?: ResearchProvider,
  options: ReplyOptions = {},
): Promise<ChatResponse> {
  // One instruction snapshot per turn; edits apply on the next request.
  const instructions = await readFile(new URL('./prompts/shared.md', import.meta.url), 'utf8');
  const system = `${instructions}\nCurrent date (UTC): ${new Date().toISOString().slice(0, 10)}.\nWeb research is ${provider ? 'available' : 'unavailable; do not claim to search or verify current facts'}.`;
  const signal = AbortSignal.any([AbortSignal.timeout(120_000), ...(options.signal ? [options.signal] : [])]);
  const research = provider ? createResearch(provider, signal, options.onStatus) : undefined;
  const result = await context.with(setSession(context.active(), { sessionId: request.sessionId }), () => generateText({
    model,
    system,
    messages: request.messages,
    providerOptions: modelOptions,
    tools: research?.tools,
    stopWhen: stepCountIs(RESEARCH_LIMITS.steps),
    prepareStep: ({ stepNumber }) => {
      // Reserve the last model step for an answer, even when research hits a limit.
      if (stepNumber >= RESEARCH_LIMITS.steps - 1 || research?.exhausted()) {
        options.onStatus?.('answering');
        return { toolChoice: 'none' as const, activeTools: [] };
      }
      options.onStatus?.('thinking');
      return undefined;
    },
    maxOutputTokens: 2_048,
    maxRetries: 0,
    abortSignal: signal,
    experimental_telemetry: {
      isEnabled: tracingEnabled,
      functionId: 'virgo.chat',
    },
  }));
  if (!result.text.trim() || result.finishReason !== 'stop') {
    throw new Error('The model did not return a complete answer.');
  }
  return {
    message: { role: 'assistant', content: result.text },
    model: result.response.modelId,
    ...research?.finish(result.text),
  };
}
