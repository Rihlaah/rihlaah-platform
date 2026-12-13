import { vi } from 'vitest';

import type { ChaosFault } from '@/lib/chaos/chaos-faults';

const FAULT_TTL_MS = 60_000;
export const ORG_ID = '11111111-1111-4111-8111-111111111111';
export const OTHER_ORG_ID = '22222222-2222-4222-8222-222222222222';

export function enableChaosEnv(): void {
  vi.stubEnv('CHAOS_FAULTS_ENABLED', 'true');
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
}

export function makeFault(overrides: Partial<ChaosFault> = {}): ChaosFault {
  return {
    id: 'fault-1',
    run_id: 'run-abc',
    org_ids: [ORG_ID],
    target: 'stripe',
    kind: 'error',
    status: null,
    rate: 1,
    latency_ms: null,
    expires_at: new Date(Date.now() + FAULT_TTL_MS).toISOString(),
    ...overrides,
  };
}
