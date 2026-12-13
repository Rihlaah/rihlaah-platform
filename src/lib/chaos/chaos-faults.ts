import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { currentChaosScope } from './chaos-scope';
import { CHAOS_LOOKUP_TIMEOUT_MS, withTimeoutOrFallback } from './chaos-timing';

export type ChaosFaultKind = 'error' | 'timeout' | 'latency' | 'malformed' | 'rate_limit';

export interface ChaosFault {
  id: string;
  run_id: string;
  org_ids: string[];
  target: string;
  kind: ChaosFaultKind;
  status: number | null;
  rate: number;
  latency_ms: number | null;
  expires_at: string;
}

const CACHE_TTL_MS = 5_000;

let cache: { loadedAt: number; faults: Promise<ChaosFault[]> } | null = null;

export function resetChaosFaultCache(): void {
  cache = null;
}

async function fetchActiveFaults(): Promise<ChaosFault[]> {
  const { data, error } = await getSupabaseAdmin().rpc('fn_chaos_active');
  return error || !Array.isArray(data) ? [] : (data as ChaosFault[]);
}

// Fail open: an error or a lookup slower than 500 ms means "no faults".
function loadActiveFaults(): Promise<ChaosFault[]> {
  return withTimeoutOrFallback(fetchActiveFaults(), CHAOS_LOOKUP_TIMEOUT_MS, []);
}

function cachedActiveFaults(): Promise<ChaosFault[]> {
  if (!cache || Date.now() - cache.loadedAt > CACHE_TTL_MS) {
    cache = { loadedAt: Date.now(), faults: loadActiveFaults() };
  }
  return cache.faults;
}

function matchesScope(fault: ChaosFault, organizationId: string): boolean {
  return (
    fault.org_ids.includes(organizationId) && new Date(fault.expires_at).getTime() > Date.now()
  );
}

// Only looks anything up inside a scope; the rate decides whether a matching fault fires.
export async function matchFault(target: string): Promise<ChaosFault | null> {
  const scope = currentChaosScope();
  if (!scope) {
    return null;
  }
  const faults = await cachedActiveFaults();
  const fault = faults.find(
    (candidate) => candidate.target === target && matchesScope(candidate, scope.organizationId),
  );
  return fault && Math.random() < fault.rate ? fault : null;
}
