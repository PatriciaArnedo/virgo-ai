import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node';
import { diag, DiagLogLevel } from '@opentelemetry/api';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { SEMRESATTRS_PROJECT_NAME } from '@arizeai/openinference-semantic-conventions';
import {
  OpenInferenceSimpleSpanProcessor,
  enrichSpanWithOpenInference,
  isOpenInferenceSpan,
} from '@arizeai/openinference-vercel';
import { OpenTelemetry } from '@ai-sdk/otel';
import { registerTelemetry } from 'ai';
import type { Config } from './config';

export function startTelemetry(config: Config) {
  if (!config.ARIZE_TRACING_ENABLED) return undefined;
  diag.setLogger({
    error: () => console.error('AX telemetry error: check credentials, collector endpoint, and network access.'),
    warn: () => {}, info: () => {}, debug: () => {}, verbose: () => {},
  }, DiagLogLevel.ERROR);
  // AI SDK v7 emits events. @ai-sdk/otel creates spans; OpenInference enriches
  // them for AX. We don't add a second set of spans around the same model call.
  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      'service.name': 'virgo-ai',
      [SEMRESATTRS_PROJECT_NAME]: config.ARIZE_PROJECT_NAME,
    }),
    spanProcessors: [new OpenInferenceSimpleSpanProcessor({
      exporter: new OTLPTraceExporter({
        url: config.ARIZE_COLLECTOR_ENDPOINT,
        headers: {
          'arize-space-id': config.ARIZE_SPACE_ID,
          'arize-api-key': config.ARIZE_API_KEY,
        },
      }),
      spanFilter: (span) => {
        const keep = isOpenInferenceSpan(span);
        if (keep && !span.parentSpanContext) {
          console.info('Trace emitted locally', { traceId: span.spanContext().traceId });
        }
        return keep;
      },
      reparentOrphanedSpans: true,
    })],
  });
  provider.register();
  registerTelemetry(new OpenTelemetry({ enrichSpan: enrichSpanWithOpenInference }));
  return provider;
}
