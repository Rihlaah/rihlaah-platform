import 'server-only';

import { isBookingOfOrganization } from '@/lib/repositories/sites/site-booking-repository';
import { processCheckout } from '@/lib/services/booking/booking-checkout-service';
import { isBookingResultCookieValid } from '@/lib/services/booking/booking-result-cookie';
import { isUuid } from '@/lib/utils/uuid';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { CheckoutResult } from '@/lib/services/booking/booking-types';

// Card #756: POST /bookings/{id}/checkout. The booking must belong to the
// key's organization (else it reads as unknown, 404) before the existing
// checkout service runs; the provider returns the visitor to the validated
// return base of the client site, never to the platform's booking host.

/**
 * Security review L2: the result_proof of POST /bookings, checked exactly as the result
 * endpoint checks `proof` (HMAC of this booking id, constant-time compare). Pure: no booking
 * is read before it passes.
 */
export function isResultProofOfBooking(input: { bookingId: string; resultProof: string }): boolean {
  return isBookingResultCookieValid(input.bookingId, input.resultProof);
}

/** True when the id is a booking of the organization. */
export async function isSiteBooking(input: {
  bookingId: string;
  organizationId: string;
}): Promise<boolean> {
  return isUuid(input.bookingId) && isBookingOfOrganization(input);
}

export interface SiteCheckoutInput {
  bookingId: string;
  paymentMethod: 'full' | 'deposit';
  returnBaseUrl: string;
  appBaseUrl: string;
  language: EnabledLocale;
}

export async function startSiteCheckout(input: SiteCheckoutInput): Promise<CheckoutResult> {
  return processCheckout({
    bookingId: input.bookingId,
    paymentMethod: input.paymentMethod,
    baseUrl: input.appBaseUrl,
    bookingHost: null,
    language: input.language,
    returnBaseUrl: input.returnBaseUrl,
  });
}
