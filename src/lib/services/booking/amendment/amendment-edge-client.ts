import 'server-only';

import { APP_LOCALE_HEADER } from '@/lib/i18n/locale-cookie';
import { resolveRequestAppLocale } from '@/lib/i18n/server/request-app-locale';
import { withFunctionRegion } from '@/lib/supabase/function-region';

import { AmendmentBackendUnreachableError, AmendmentConfigError } from './amendment-apply-errors';

import type { AmendmentRpcPayload } from './amendment-payload';
import type { AmendmentCreditChoice } from './amendment-request.schema';

const BOOKING_AMEND_PATH = '/functions/v1/booking-amend';
// Refunds, payment link and mails run inside the call; the function itself is limited too.
const BOOKING_AMEND_TIMEOUT_MS = 55_000;

export interface BookingAmendRequestBody {
  amendment: AmendmentRpcPayload;
  credit_choice: AmendmentCreditChoice;
  send_payment_link: boolean;
}

export interface BookingAmendResponse {
  status: number;
  body: unknown;
}

interface EdgeConfig {
  url: string;
  adminSecret: string;
}

/** Throws AmendmentConfigError when ADMIN_SECRET or the Supabase URL is missing. */
export function readBookingAmendConfig(): EdgeConfig {
  const adminSecret = process.env.ADMIN_SECRET;
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!adminSecret || !baseUrl) {
    throw new AmendmentConfigError('booking-amend is not configured');
  }
  return { url: withFunctionRegion(`${baseUrl}${BOOKING_AMEND_PATH}`), adminSecret };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new AmendmentBackendUnreachableError();
  }
}

/**
 * Server-side call to the backend edge function booking-amend (P4). The admin secret
 * stays on the server. A network failure, timeout or non-JSON answer is reported as
 * AmendmentBackendUnreachableError; any JSON answer (success or refusal) is returned as is.
 */
export async function callBookingAmend(
  body: BookingAmendRequestBody,
): Promise<BookingAmendResponse> {
  const config = readBookingAmendConfig();
  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-secret': config.adminSecret,
        [APP_LOCALE_HEADER]: await resolveRequestAppLocale(),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(BOOKING_AMEND_TIMEOUT_MS),
    });
    return { status: response.status, body: await readJson(response) };
  } catch (error) {
    if (error instanceof AmendmentBackendUnreachableError) {
      throw error;
    }
    throw new AmendmentBackendUnreachableError();
  }
}
