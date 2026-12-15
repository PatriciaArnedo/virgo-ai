import { useEffect, useState } from 'react';

export type ServiceStatus =
  | { phase: 'loading' | 'unavailable'; tracingEnabled: null; researchEnabled: null }
  | { phase: 'ready'; tracingEnabled: boolean; researchEnabled: boolean };

export function useServiceStatus() {
  const [status, setStatus] = useState<ServiceStatus>({
    phase: 'loading', tracingEnabled: null, researchEnabled: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    async function checkStatus() {
      try {
        const response = await fetch('/api/health', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        });
        if (!response.ok) throw new Error('Health check failed');
        const health = await response.json();
        if (typeof health?.tracingEnabled !== 'boolean' || typeof health?.researchEnabled !== 'boolean') {
          throw new Error('Invalid health response');
        }
        if (controller.signal.aborted) return;
        setStatus({
          phase: 'ready',
          tracingEnabled: health.tracingEnabled,
          researchEnabled: health.researchEnabled,
        });
      } catch {
        if (controller.signal.aborted) return;
        setStatus({ phase: 'unavailable', tracingEnabled: null, researchEnabled: null });
      }
    }
    void checkStatus();
    return () => controller.abort();
  }, []);

  return status;
}
