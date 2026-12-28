import Stripe from 'stripe';

import { isChaosEnabled } from '@/lib/chaos/chaos-config';
import { chaosFetch } from '@/lib/chaos/chaos-fetch';
import { BookingConfigError } from '@/lib/services/booking/booking-errors';

import type { CheckoutOutcome } from './types';

// The Stripe Checkout path of the payment seam. Moved verbatim out of
// booking-checkout-service.ts (card #307); the session params are pinned by
// the "Stripe snapshot" test in booking-checkout-service.test.ts.

const APPLICATION_FEE_PERCENTAGE = 0;

// UC-CHAOS-011/013: the booking page waits for this call. A hung Stripe call
// ends after 8 s (the default is 80 s) and a click makes no automatic retry,
// so the booker gets an answer well within 15 s and Stripe never sees a retry
// storm; "Opnieuw proberen" is the retry.
const STRIPE_TIMEOUT_MS = 8_000;
const STRIPE_MAX_NETWORK_RETRIES = 0;
const STRIPE_OPTIONS = {
  apiVersion: '2026-08-26.dahlia',
  timeout: STRIPE_TIMEOUT_MS,
  maxNetworkRetries: STRIPE_MAX_NETWORK_RETRIES,
} as const;

let stripeClient: Stripe | null = null;

export function getBookingStripeClient(): Stripe {
  if (stripeClient) {
    return stripeClient;
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new BookingConfigError('Stripe is not configured');
  }
  stripeClient = isChaosEnabled()
    ? new Stripe(process.env.STRIPE_SECRET_KEY, {
        ...STRIPE_OPTIONS,
        httpClient: Stripe.createFetchHttpClient(chaosFetch('stripe')),
      })
    : new Stripe(process.env.STRIPE_SECRET_KEY, STRIPE_OPTIONS);
  return stripeClient;
}

export interface StripeCheckoutBooking {
  id: string;
  booking_number: string;
  organization_id: string;
  payment_provider: string | null;
}

export interface StripeCheckoutOrganization {
  stripe_account_id: string | null;
  company_name: string;
}

export interface StripeCheckoutInput {
  booking: StripeCheckoutBooking;
  organization: StripeCheckoutOrganization;
  paymentAmount: number;
  customerEmail: string | null;
  // Already org-scoped or custom-domain-branded where applicable — the
  // /booking/... suffix is appended verbatim (see bookingReturnBaseFor).
  returnBaseUrl: string;
  paymentMethod: string | undefined;
  // Lets /booking/cancel show the booking summary in any browser (card #396).
  completionToken?: string | null;
}

export async function startStripeCheckout(input: StripeCheckoutInput): Promise<CheckoutOutcome> {
  const session = await createStripeSession({
    ...input,
    stripe: getBookingStripeClient(),
  });
  return { url: session.url, externalId: session.id, externalStatus: session.status ?? 'open' };
}

interface CreateStripeSessionInput extends StripeCheckoutInput {
  stripe: Stripe;
}

async function createStripeSession(
  input: CreateStripeSessionInput,
): Promise<Stripe.Checkout.Session> {
  return input.stripe.checkout.sessions.create(buildStripeSessionParams(input), {
    stripeAccount: input.organization.stripe_account_id!,
  });
}

// No payment_method_types / payment_method_configuration: the connected account's own
// payment method configuration decides which methods Checkout shows.
function buildStripeSessionParams(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams {
  return {
    payment_intent_data: {
      application_fee_amount: Math.round(input.paymentAmount * APPLICATION_FEE_PERCENTAGE),
    },
    line_items: [buildLineItem(input)],
    mode: 'payment',
    success_url: `${input.returnBaseUrl}/booking/success?booking_id=${input.booking.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: buildCancelUrl(input),
    customer_email: input.customerEmail || undefined,
    metadata: buildSessionMetadata(input),
  };
}

function buildCancelUrl(input: CreateStripeSessionInput): string {
  const base = `${input.returnBaseUrl}/booking/cancel?booking_id=${input.booking.id}`;
  return input.completionToken
    ? `${base}&token=${encodeURIComponent(input.completionToken)}`
    : base;
}

function buildLineItem(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams.LineItem {
  return {
    price_data: {
      currency: 'eur',
      product_data: {
        name: `Boeking ${input.booking.booking_number}`,
        description: `Boeking voor ${input.organization.company_name || 'organization'}`,
      },
      unit_amount: Math.round(input.paymentAmount * 100),
    },
    quantity: 1,
  };
}

function buildSessionMetadata(input: CreateStripeSessionInput): Record<string, string> {
  return {
    booking_id: input.booking.id,
    booking_number: input.booking.booking_number,
    organization_id: input.booking.organization_id,
    payment_method: input.paymentMethod || 'full',
  };
}
