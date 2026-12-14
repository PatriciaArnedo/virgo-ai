import { z } from 'zod';

const environmentSchema = z.object({
  OPENAI_API_KEY: z.string().trim().min(1),
  TAVILY_API_KEY: z.string().trim().default(''),
  IMPLEMENTER_MODEL: z.string().trim().min(1).default('gpt-6.2-sol'),
  ARIZE_TRACING_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  ARIZE_API_KEY: z.string().trim().default(''),
  ARIZE_SPACE_ID: z.string().trim().default(''),
  ARIZE_PROJECT_NAME: z.string().trim().min(1).default('virgo-ai'),
  ARIZE_COLLECTOR_ENDPOINT: z.string().default(''),
  PORT: z.coerce.number().int().min(1024).max(65535).default(3001),
}).superRefine((env, ctx) => {
  if (!env.ARIZE_TRACING_ENABLED) return;
  for (const field of ['ARIZE_API_KEY', 'ARIZE_SPACE_ID'] as const) {
    if (!env[field]) ctx.addIssue({ code: 'custom', path: [field], message: 'Required when tracing is enabled.' });
  }
  const endpoint = URL.parse(env.ARIZE_COLLECTOR_ENDPOINT);
  if (!endpoint || endpoint.protocol !== 'https:' || endpoint.pathname !== '/v1/traces') {
    ctx.addIssue({ code: 'custom', path: ['ARIZE_COLLECTOR_ENDPOINT'], message: 'Use an HTTPS /v1/traces endpoint.' });
  }
});

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = environmentSchema.safeParse(env);
  if (!parsed.success) {
    // Never print the environment or invalid values: it contains credentials.
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Check these settings in .env: ${fields.join(', ')}. See .env.example.`);
  }
  return parsed.data;
}

export type Config = ReturnType<typeof readConfig>;
