import { BookingRefusalError } from '@/lib/services/booking/booking-errors';

import { isMollieTestMode } from './mollie-checkout-adapter';
import { MollieNotReadyError } from './types';

import type { ProcessorName } from './types';

// Decides which processor an organization checks out with and whether that
// processor can take a payment right now (plan v3 §2.3, card #307).

export interface ProcessorOrganization {
  payment_processor?: string | null;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean | null;
  mollie_profile_id?: string | null;
  mollie_can_receive_payments?: boolean | null;
  mollie_methods?: Record<string, string> | null;
}

const CHECKOUT_METHODS = ['ideal', 'bancontact', 'creditcard'];

export function resolveProcessorForOrganization(
  organization: ProcessorOrganization,
): ProcessorName {
  return organization.payment_processor === 'mollie' ? 'mollie' : 'stripe';
}

export function validateProcessorReady(
  organization: ProcessorOrganization,
  processor: ProcessorName,
): void {
  if (processor === 'stripe') {
    assertStripeReady(organization);
    return;
  }
  assertMollieReady(organization);
}

// Card #297 (#448, PLAT-212): an account Stripe reported as unable to take
// charges is not connected either. A flag that was never stored (null) is not
// a refusal: Stripe itself refuses the charge then. Mijn organisatie's
// isOnlinePaymentAvailable (PB2) is stricter for its banner; see the report.
function assertStripeReady(organization: ProcessorOrganization): void {
  if (!organization.stripe_account_id) {
    console.warn('[payments] Stripe not connected: organization has no stripe_account_id');
    throw new BookingRefusalError('PAYMENT_PROVIDER_NOT_CONNECTED');
  }
  if (organization.stripe_charges_enabled === false) {
    console.warn('[payments] Stripe not connected: charges are not enabled on the account');
    throw new BookingRefusalError('PAYMENT_PROVIDER_NOT_CONNECTED');
  }
}

function assertMollieReady(organization: ProcessorOrganization): void {
  if (!organization.mollie_profile_id) {
    throw new MollieNotReadyError(
      'MOLLIE_NOT_CONNECTED',
      'Mollie is nog niet gekoppeld voor deze organisatie.',
    );
  }
  if (isMollieTestMode()) {
    return;
  }
  if (!organization.mollie_can_receive_payments) {
    throw new MollieNotReadyError(
      'MOLLIE_CANNOT_RECEIVE_PAYMENTS',
      'Het Mollie-account kan nog geen betalingen ontvangen.',
    );
  }
  if (!hasActivatedCheckoutMethod(organization.mollie_methods)) {
    throw new MollieNotReadyError(
      'MOLLIE_NO_ACTIVE_METHOD',
      'Er is nog geen betaalmethode geactiveerd bij Mollie.',
    );
  }
}

function hasActivatedCheckoutMethod(methods: Record<string, string> | null | undefined): boolean {
  return CHECKOUT_METHODS.some((method) => methods?.[method] === 'activated');
}
