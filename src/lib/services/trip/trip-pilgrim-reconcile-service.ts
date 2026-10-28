import { withFunctionRegion } from '@/lib/supabase/function-region';

const EDGE_FUNCTION_PATH = '/functions/v1/update-pilgrim-status';

function getSupabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL environment variable');
  }
  return url;
}

function getServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY environment variable');
  }
  return key;
}

function buildReconcileRequestInit(tripId: string): RequestInit {
  return {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${getServiceRoleKey()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ trip_id: tripId }),
  };
}

/**
 * Triggers the trip-scoped mode of the update-pilgrim-status Edge Function
 * after a manual trip-settings change. The Edge Function responds 202 once
 * the run has started; the branded email send itself happens asynchronously
 * on the Edge runtime, so this only confirms the run was accepted.
 */
export async function triggerPilgrimStatusReconciliation(tripId: string): Promise<void> {
  const url = withFunctionRegion(`${getSupabaseUrl()}${EDGE_FUNCTION_PATH}`);
  const response = await fetch(url, buildReconcileRequestInit(tripId));

  if (!response.ok) {
    throw new Error(`Edge Function returned HTTP ${response.status}`);
  }
}
