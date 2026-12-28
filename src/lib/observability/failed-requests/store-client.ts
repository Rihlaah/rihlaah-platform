import { withFunctionRegion } from '@/lib/supabase/function-region';

import type { BodyContent } from './request-body';
import type { FailedRequestPayload } from './request-payload';

export interface FailedRequestMeta {
  reference: string;
  method: string;
  route: string;
  host: string | null;
  status: number;
  reason_code: string | null;
  error_name: string | null;
  visitor_hash: string | null;
  occurred_at: string;
}

export interface StoreAnswer {
  repeated?: boolean;
}

const STORE_PATH = '/functions/v1/failed-request-store';
const STORE_TIMEOUT_MS = 8_000;

function formOf(
  meta: FailedRequestMeta,
  payload: FailedRequestPayload | null,
  uploads: BodyContent['uploads'],
): FormData {
  const form = new FormData();
  form.set('meta', JSON.stringify(meta));
  if (payload) {
    const json = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    form.set('request', json, 'request.json');
  }
  for (const { part, file } of uploads) {
    form.set(part, file, file.name);
  }
  return form;
}

/** Null when the store is not configured or did not accept the report. */
export async function storeFailedRequest(
  meta: FailedRequestMeta,
  payload: FailedRequestPayload | null,
  uploads: BodyContent['uploads'],
): Promise<StoreAnswer | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  const response = await fetch(withFunctionRegion(`${url}${STORE_PATH}`), {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: formOf(meta, payload, uploads),
    signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
    cache: 'no-store',
  });
  return response.ok ? ((await response.json()) as StoreAnswer) : null;
}
