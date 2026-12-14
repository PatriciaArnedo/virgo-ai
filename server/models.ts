import { createOpenAI } from '@ai-sdk/openai';
import type { Config } from './config';

// Provider-specific setup stays here; the rest of the app uses AI SDK models.
export function createModel(config: Config) {
  const openai = createOpenAI({ apiKey: config.OPENAI_API_KEY });
  return openai.responses(config.IMPLEMENTER_MODEL);
}

export const modelOptions = {
  openai: { store: false, reasoningEffort: 'low' },
};
