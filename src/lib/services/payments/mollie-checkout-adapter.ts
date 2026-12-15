import { centsToMollie } from './mollie/amount';
import { mollieFetch } from './mollie/client';
import { toMollieMethod } from './mollie/method-map';
import { isMollieTestMode } from './mollie/mollie-mode';
import { getMollieAccessToken } from './mollie/token';
import { PaymentConfigError } from './types';

import type { MollieAmount } from './mollie/amount';
import type { MollieTokenDeps } from './mollie/token';
import type { MollieLocale } from './provider-locale';
import type { CheckoutOutcome, PaymentStatusSnapshot } from './types';

// The Mollie path of the payment seam (plan v3 §2.3): creates a payment on
// the organization's own Mollie profile with its OAuth access token. The
// pilgrim returns to /booking/return for both success and cancel; the
// backend webhook-mollie function settles the booking.

const CENTS_PER_EURO = 100;
const PAID_STATUSES = new Set(['paid']);
const FAILED_STATUSES = new Set(['failed', 'canceled', 'expired']);

export interface MollieCheckoutOrganization {
  mollie_profile_id: string | null;
}

export interface MollieCheckoutBooking {
  id: string;
  booking_number: string;
  organization_id: string;
  payment_provider: string | null;
}

export interface MollieCheckoutInput {
  organization: MollieCheckoutOrganization;
  booking: MollieCheckoutBooking;
  paymentAmount: number;
  paymentMethod: string | undefined;
  customerEmail: string | null;
  returnBaseUrl: string;
  paymentId: string;
  // The language of the hosted checkout (card #703); Dutch when not given.
  paymentLocale?: MollieLocale;
}

export interface MollieAdapterDeps extends MollieTokenDeps {
  getAccessToken?: (organizationId: string) => Promise<string>;
}

interface MolliePaymentRequest {
  amount: MollieAmount;
  description: string;
  redirectUrl: string;
  cancelUrl: string;
  webhookUrl: string;
  method?: string;
  profileId: string | null;
  metadata: Record<string, string>;
  locale: MollieLocale;
  testmode: boolean;
}

interface MolliePaymentResponse {
  id: string;
  status: string;
  _links?: { checkout?: { href: string } };
}

export async function startMollieCheckout(
  input: MollieCheckoutInput,
  deps: MollieAdapterDeps = {},
): Promise<CheckoutOutcome> {
  const body = buildMolliePaymentRequest(input);
  const token = await resolveAccessToken(input.booking.organization_id, deps);
  const payment = await mollieFetch<MolliePaymentResponse>('/v2/payments', {
    token,
    method: 'POST',
    body,
    fetchImpl: deps.fetchImpl,
  });
  const checkoutUrl = payment._links?.checkout?.href;
  if (!checkoutUrl) {
    throw new Error(`Mollie payment ${payment.id} has no checkout link`);
  }
  return { url: checkoutUrl, externalId: payment.id, externalStatus: payment.status };
}

export async function getMolliePaymentSnapshot(
  organizationId: string,
  externalId: string,
  deps: MollieAdapterDeps = {},
): Promise<PaymentStatusSnapshot> {
  const token = await resolveAccessToken(organizationId, deps);
  const payment = await mollieFetch<MolliePaymentResponse>(
    `/v2/payments/${encodeURIComponent(externalId)}`,
    { token, testmode: isMollieTestMode(), fetchImpl: deps.fetchImpl },
  );
  return {
    normalized: normalizeMollieStatus(payment.status),
    externalStatus: payment.status,
    checkoutUrl: payment._links?.checkout?.href,
  };
}

function normalizeMollieStatus(status: string): PaymentStatusSnapshot['normalized'] {
  if (PAID_STATUSES.has(status)) {
    return 'paid';
  }
  return FAILED_STATUSES.has(status) ? 'failed' : 'initiated';
}

function resolveAccessToken(organizationId: string, deps: MollieAdapterDeps): Promise<string> {
  return deps.getAccessToken
    ? deps.getAccessToken(organizationId)
    : getMollieAccessToken(organizationId, deps);
}

function readWebhookUrl(): string {
  const baseUrl = process.env.MOLLIE_WEBHOOK_BASE_URL;
  if (!baseUrl) {
    throw new PaymentConfigError('MOLLIE_WEBHOOK_BASE_URL is not configured');
  }
  return `${baseUrl}/webhook-mollie`;
}

function buildMolliePaymentRequest(input: MollieCheckoutInput): MolliePaymentRequest {
  const returnUrl = `${input.returnBaseUrl}/booking/return?booking_id=${input.booking.id}&payment_id=${input.paymentId}`;
  return {
    amount: centsToMollie(Math.round(input.paymentAmount * CENTS_PER_EURO)),
    description: `Boeking ${input.booking.booking_number}`,
    redirectUrl: returnUrl,
    cancelUrl: returnUrl,
    webhookUrl: readWebhookUrl(),
    method: toMollieMethod(input.booking.payment_provider) ?? undefined,
    profileId: input.organization.mollie_profile_id,
    metadata: buildPaymentMetadata(input),
    locale: input.paymentLocale ?? 'nl_NL',
    testmode: isMollieTestMode(),
  };
}

function buildPaymentMetadata(input: MollieCheckoutInput): Record<string, string> {
  return {
    booking_id: input.booking.id,
    booking_number: input.booking.booking_number,
    organization_id: input.booking.organization_id,
    payment_method: input.paymentMethod || 'full',
    payment_id: input.paymentId,
  };
}
