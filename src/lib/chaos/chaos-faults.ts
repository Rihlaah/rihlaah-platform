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

function isWellFormed(fault: unknown): fault is ChaosFault {
  return (
    typeof fault === 'object' && fault !== null && Array.isArray((fault as ChaosFault).org_ids)
  );
}

function matchesScope(fault: ChaosFault, organizationId: string): boolean {
  return (
    fault.org_ids.includes(organizationId) && new Date(fault.expires_at).getTime() > Date.now()
  );
}

async function findFault(target: string, organizationId: string): Promise<ChaosFault | null> {
  const faults = await cachedActiveFaults();
  const fault = faults.find(
    (candidate) =>
      isWellFormed(candidate) &&
      candidate.target === target &&
      matchesScope(candidate, organizationId),
  );
  return fault && Math.random() < fault.rate ? fault : null;
}

// Only looks anything up inside a scope. Total: any error means "no fault" (fail open).
export async function matchFault(target: string): Promise<ChaosFault | null> {
  const scope = currentChaosScope();
  if (!scope) {
    return null;
  }
  try {
    return await findFault(target, scope.organizationId);
  } catch {
    return null;
  }
}
