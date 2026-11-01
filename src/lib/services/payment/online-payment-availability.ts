import { isMollieTestMode } from '@/lib/services/payments/mollie/mollie-mode';

import type { Organization } from '@/lib/types';

// Card #297 (DECISIONS: one online-payment rule). isOnlinePaymentAvailable is
// the single REFUSAL rule: booking create, checkout (validateProcessorReady)
// and the methods the booking page offers (filterMethodsForProcessor) all ask
// it. It is lenient on purpose: a Stripe charges flag that was never stored
// (NULL) means "not yet known" and must not block existing organizations.
// DISPLAYING the Stripe connection (Mijn organisatie, dashboard banner) uses
// deriveStripeConnectionState, where NULL is 'unknown' and is refreshed first.

export interface OnlinePaymentOrganization {
  payment_processor?: string | null;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean | null;
  mollie_profile_id?: string | null;
  mollie_can_receive_payments?: boolean | null;
  mollie_methods?: Record<string, string> | null;
}

export type OnlinePaymentProcessor = 'stripe' | 'mollie';

export type OnlinePaymentProblem =
  | 'STRIPE_NOT_CONNECTED'
  | 'STRIPE_CHARGES_DISABLED'
  | 'MOLLIE_NOT_CONNECTED'
  | 'MOLLIE_CANNOT_RECEIVE_PAYMENTS'
  | 'MOLLIE_NO_ACTIVE_METHOD';

export interface OnlinePaymentOptions {
  /** Defaults to the organization's own processor (no processor = Stripe). */
  processor?: OnlinePaymentProcessor;
  /** Defaults to MOLLIE_MODE; test mode only requires the Mollie connection. */
  mollieTestMode?: boolean;
}

const MOLLIE_CHECKOUT_METHODS = ['ideal', 'bancontact', 'creditcard'];

export type StripeConnectionState = 'not-connected' | 'incomplete' | 'ready' | 'unknown';

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const STRIPE_STATUS_MAX_AGE_MS = MINUTES_PER_HOUR * MS_PER_MINUTE;

type StripeStatusOrganization = Pick<
  Organization,
  'stripe_account_id' | 'stripe_charges_enabled' | 'stripe_details_submitted'
>;

export function deriveStripeConnectionState(
  organization: StripeStatusOrganization,
): StripeConnectionState {
  if (!organization.stripe_account_id) {
    return 'not-connected';
  }
  if (organization.stripe_charges_enabled === true) {
    return 'ready';
  }
  if (organization.stripe_charges_enabled === false) {
    return 'incomplete';
  }
  return 'unknown';
}

/** A flag that was never stored, or a connection that is not ready, is re-read from Stripe. */
export function isStripeStatusStale(
  organization: StripeStatusOrganization & { stripe_capabilities_updated_at?: string | null },
  now: Date = new Date(),
): boolean {
  const state = deriveStripeConnectionState(organization);
  if (state === 'unknown' || state === 'incomplete') {
    return true;
  }
  const checkedAt = organization.stripe_capabilities_updated_at;
  if (state === 'ready' && checkedAt) {
    return now.getTime() - new Date(checkedAt).getTime() > STRIPE_STATUS_MAX_AGE_MS;
  }
  return false;
}

export function processorOf(organization: OnlinePaymentOrganization): OnlinePaymentProcessor {
  return organization.payment_processor === 'mollie' ? 'mollie' : 'stripe';
}

function findStripeProblem(organization: OnlinePaymentOrganization): OnlinePaymentProblem | null {
  if (!organization.stripe_account_id) {
    return 'STRIPE_NOT_CONNECTED';
  }
  return organization.stripe_charges_enabled === false ? 'STRIPE_CHARGES_DISABLED' : null;
}

function hasActivatedMollieCheckoutMethod(organization: OnlinePaymentOrganization): boolean {
  return MOLLIE_CHECKOUT_METHODS.some(
    (method) => organization.mollie_methods?.[method] === 'activated',
  );
}

function findMollieProblem(
  organization: OnlinePaymentOrganization,
  testMode: boolean,
): OnlinePaymentProblem | null {
  if (!organization.mollie_profile_id) {
    return 'MOLLIE_NOT_CONNECTED';
  }
  if (testMode) {
    return null;
  }
  if (!organization.mollie_can_receive_payments) {
    return 'MOLLIE_CANNOT_RECEIVE_PAYMENTS';
  }
  return hasActivatedMollieCheckoutMethod(organization) ? null : 'MOLLIE_NO_ACTIVE_METHOD';
}

/** Why the organization cannot take an online payment right now, or null when it can. */
export function findOnlinePaymentProblem(
  organization: OnlinePaymentOrganization,
  options: OnlinePaymentOptions = {},
): OnlinePaymentProblem | null {
  const processor = options.processor ?? processorOf(organization);
  if (processor === 'mollie') {
    return findMollieProblem(organization, options.mollieTestMode ?? isMollieTestMode());
  }
  return findStripeProblem(organization);
}

export function isOnlinePaymentAvailable(
  organization: OnlinePaymentOrganization,
  options: OnlinePaymentOptions = {},
): boolean {
  return findOnlinePaymentProblem(organization, options) === null;
}

/**
 * Dashboard banner rule for Mollie, mirroring the Stripe 'incomplete' state:
 * a connected Mollie account that the live checkout would refuse. Always the
 * live rule, so a test-mode environment still shows what production would do.
 */
export function isMollieOnboardingIncomplete(organization: OnlinePaymentOrganization): boolean {
  if (processorOf(organization) !== 'mollie' || !organization.mollie_profile_id) {
    return false;
  }
  return !isOnlinePaymentAvailable(organization, { processor: 'mollie', mollieTestMode: false });
}
