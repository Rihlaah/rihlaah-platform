import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isFunctionMissing } from '@/lib/supabase/missing-function';

// Card #807: the booking domains of the sites (service role only).

const FUNCTION_NAME = 'site_booking_hosts';
const HTTP_NOT_FOUND = 404;
// The proxy waits for this read, so a database that hangs must not hang the request.
const READ_TIMEOUT_MS = 3000;

export interface BookingHostRow {
  host: string;
  organization_slug: string;
}

export type BookingHostRead = { kind: 'rows'; rows: BookingHostRow[] } | { kind: 'missing' };

/** Throws when the read fails; `missing` when the backend does not have the function yet. */
export async function readBookingHosts(): Promise<BookingHostRead> {
  const { data, error, status } = await getSupabaseAdmin()
    .rpc(FUNCTION_NAME)
    .abortSignal(AbortSignal.timeout(READ_TIMEOUT_MS));

  if (error && (isFunctionMissing(error, FUNCTION_NAME) || status === HTTP_NOT_FOUND)) {
    return { kind: 'missing' };
  }
  if (error || !Array.isArray(data)) {
    throw new Error(`${FUNCTION_NAME} failed: ${error?.code ?? 'unreadable answer'}`);
  }
  return { kind: 'rows', rows: data as BookingHostRow[] };
}
