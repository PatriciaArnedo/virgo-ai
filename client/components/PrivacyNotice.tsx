import type { ServiceStatus } from '../hooks/useServiceStatus';

export function PrivacyNotice({ phase, researchEnabled, tracingEnabled }: ServiceStatus) {
  let researchNotice = 'Checking research status…';
  let tracingNotice = 'Checking tracing status…';

  if (phase === 'unavailable') {
    researchNotice = 'Web research status unavailable.';
    tracingNotice = 'Arize AX tracing status unavailable.';
  } else if (phase === 'ready') {
    researchNotice = researchEnabled
      ? 'Web research is on; queries and page URLs are sent to Tavily.'
      : 'Web research is off.';
    tracingNotice = tracingEnabled
      ? 'Arize AX tracing is on (including research inputs and results).'
      : 'Arize AX tracing is off.';
  }

  return (
    <p className="footnote">
      {researchNotice} Conversations aren’t saved.<br />
      Messages are sent to OpenAI. {tracingNotice}
    </p>
  );
}
