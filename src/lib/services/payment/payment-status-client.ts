import { withFunctionRegion } from '@/lib/supabase/function-region';

// Client for the backend `payment-status` edge function (card #304). Public
// and rate-limited, so no auth header is sent. For a Mollie row that is still
// `initiated` the function pulls the status from Mollie first, so a late
// webhook does not show the customer "unpaid". Safe in the browser too: it
// only uses fetch and the public Supabase URL.

const PAYMENT_STATUS_PATH = '/functions/v1/payment-status';
const DEFAULT_TIMEOUT_MS = 8000;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const NORMALIZED_STATUSES = ['initiated', 'paid', 'failed'] as const;

export type NormalizedPaymentStatus = (typeof NORMALIZED_STATUSES)[number];

export interface PaymentStatus {
  booking_id: string;
  payment_id: string;
  processor: 'stripe' | 'mollie' | 'cash';
  normalized: NormalizedPaymentStatus;
  external_status: string | null;
  stale?: true;
}

export type PaymentStatusResult =
  { kind: 'found'; status: PaymentStatus } | { kind: 'not_found' } | { kind: 'unavailable' };

export interface PaymentStatusQuery {
  paymentId?: string;
  bookingId?: string;
}

export interface FetchPaymentStatusOptions {
  supabaseUrl?: string;
  timeoutMs?: number;
}

export function buildPaymentStatusUrl(supabaseUrl: string, query: PaymentStatusQuery): string {
  const base = `${supabaseUrl.replace(/\/+$/, '')}${PAYMENT_STATUS_PATH}`;
  const param = query.paymentId
    ? `payment_id=${encodeURIComponent(query.paymentId)}`
    : `booking_id=${encodeURIComponent(query.bookingId ?? '')}`;
  return withFunctionRegion(`${base}?${param}`);
}

export async function fetchPaymentStatus(
  query: PaymentStatusQuery,
  options: FetchPaymentStatusOptions = {},
): Promise<PaymentStatusResult> {
  const supabaseUrl = options.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl || (!query.paymentId && !query.bookingId)) {
    return { kind: 'unavailable' };
  }

  try {
    const response = await fetch(buildPaymentStatusUrl(supabaseUrl, query), {
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    return await interpretResponse(response);
  } catch {
    return { kind: 'unavailable' };
  }
}

async function interpretResponse(response: Response): Promise<PaymentStatusResult> {
  if (response.status === HTTP_NOT_FOUND || response.status === HTTP_BAD_REQUEST) {
    return { kind: 'not_found' };
  }
  if (!response.ok) {
    return { kind: 'unavailable' };
  }
  const body: unknown = await response.json();
  return isPaymentStatus(body) ? { kind: 'found', status: body } : { kind: 'unavailable' };
}

function isPaymentStatus(body: unknown): body is PaymentStatus {
  if (!body || typeof body !== 'object') {
    return false;
  }
  const candidate = body as Record<string, unknown>;
  return (
    typeof candidate.booking_id === 'string' &&
    typeof candidate.payment_id === 'string' &&
    NORMALIZED_STATUSES.includes(candidate.normalized as NormalizedPaymentStatus)
  );
}
