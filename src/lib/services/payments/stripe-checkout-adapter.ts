import Stripe from 'stripe';

import { BookingConfigError } from '@/lib/services/booking/booking-errors';

import type { CheckoutOutcome } from './types';

// The Stripe Checkout path of the payment seam. Moved verbatim out of
// booking-checkout-service.ts (card #307); the session params are pinned by
// the "Stripe snapshot" test in booking-checkout-service.test.ts.

const APPLICATION_FEE_PERCENTAGE = 0;

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (stripeClient) {
    return stripeClient;
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new BookingConfigError('Stripe is not configured');
  }
  stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-07-29.dahlia',
  });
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
}

export async function startStripeCheckout(input: StripeCheckoutInput): Promise<CheckoutOutcome> {
  const session = await createStripeSession({
    ...input,
    stripe: getStripe(),
    paymentMethodTypes: resolvePaymentMethodTypes(input.booking.payment_provider),
  });
  return { url: session.url, externalId: session.id, externalStatus: session.status ?? 'open' };
}

type StripePaymentMethodType = Stripe.Checkout.SessionCreateParams.PaymentMethodType;

function resolvePaymentMethodTypes(paymentProvider: string | null): StripePaymentMethodType[] {
  const providerKey = (paymentProvider || '').toLowerCase().trim();

  switch (providerKey) {
    case 'ideal':
      return ['ideal'];
    case 'bancontact':
      return ['bancontact'];
    case 'credit_card':
    case 'credit_debit':
    case 'creditcard':
    case 'card':
      return ['card'];
    default:
      return ['card', 'ideal', 'bancontact'];
  }
}

interface CreateStripeSessionInput extends StripeCheckoutInput {
  stripe: Stripe;
  paymentMethodTypes: StripePaymentMethodType[];
}

async function createStripeSession(
  input: CreateStripeSessionInput,
): Promise<Stripe.Checkout.Session> {
  return input.stripe.checkout.sessions.create(buildStripeSessionParams(input), {
    stripeAccount: input.organization.stripe_account_id!,
  });
}

function buildStripeSessionParams(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams {
  return {
    payment_method_types: input.paymentMethodTypes,
    payment_intent_data: {
      application_fee_amount: Math.round(input.paymentAmount * APPLICATION_FEE_PERCENTAGE),
    },
    line_items: [buildLineItem(input)],
    mode: 'payment',
    success_url: `${input.returnBaseUrl}/booking/success?booking_id=${input.booking.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.returnBaseUrl}/booking/cancel?booking_id=${input.booking.id}`,
    customer_email: input.customerEmail || undefined,
    metadata: buildSessionMetadata(input),
  };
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
