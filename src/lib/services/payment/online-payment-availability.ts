import type { Organization } from '@/lib/types';

// Whether an organization can take online payments right now. The booking
// create flow refuses online methods with PAYMENT_PROVIDER_NOT_CONNECTED when
// this is false; Mijn organisatie and the dashboard banner use the same
// answer so they never disagree.

export type OnlinePaymentOrganization = Pick<
  Organization,
  | 'payment_processor'
  | 'stripe_account_id'
  | 'stripe_charges_enabled'
  | 'mollie_organization_id'
  | 'mollie_profile_id'
  | 'mollie_can_receive_payments'
>;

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

function isMollieReady(organization: OnlinePaymentOrganization): boolean {
  const connected = Boolean(organization.mollie_organization_id && organization.mollie_profile_id);
  return connected && organization.mollie_can_receive_payments === true;
}

export function isOnlinePaymentAvailable(organization: OnlinePaymentOrganization): boolean {
  if (organization.payment_processor === 'mollie') {
    return isMollieReady(organization);
  }
  return deriveStripeConnectionState(organization) === 'ready';
}
