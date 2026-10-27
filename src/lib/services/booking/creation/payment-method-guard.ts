import {
  resolveProcessorForOrganization,
  validateProcessorReady,
} from '@/lib/services/payments/resolve-processor';
import {
  filterMethodsForProcessor,
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';

import { BookingRefusalError } from '../booking-errors';
import { isCashPayment } from './payment-normalizer';

import type { ProcessorOrganization } from '@/lib/services/payments/resolve-processor';

// Card #297 (#448, PLAT-210/212): the server refuses a payment method the
// booking page would not have offered, BEFORE any booking row exists. The
// "offered" rule is the page's own: the trip/org payment_providers config
// filtered by filterMethodsForProcessor. An online method of an organization
// whose processor cannot take payments is refused as not connected.

export interface PaymentMethodGuardInput {
  paymentProvider: string | null | undefined;
  configuredProviders: PaymentProviders;
  organization: ProcessorOrganization | null;
}

type MethodKey = 'online' | 'ideal' | 'bancontact' | 'creditcard' | 'cash';

const ENABLEMENT_CHECKS: Record<MethodKey, (providers: PaymentProviders) => boolean> = {
  online: isOnlineEnabled,
  ideal: isIdealEnabled,
  bancontact: isBancontactEnabled,
  creditcard: isCreditCardEnabled,
  cash: isCashEnabled,
};

function toMethodKey(paymentProvider: string | null | undefined): MethodKey | null {
  if (isCashPayment(paymentProvider)) {
    return 'cash';
  }
  const key = paymentProvider?.toLowerCase() ?? '';
  return Object.hasOwn(ENABLEMENT_CHECKS, key) ? (key as MethodKey) : null;
}

function isAnyOnlineConfigured(providers: PaymentProviders): boolean {
  return (
    isOnlineEnabled(providers) ||
    isIdealEnabled(providers) ||
    isBancontactEnabled(providers) ||
    isCreditCardEnabled(providers)
  );
}

function isConfigured(method: MethodKey, providers: PaymentProviders): boolean {
  if (method === 'online') {
    return isAnyOnlineConfigured(providers);
  }
  return ENABLEMENT_CHECKS[method](providers);
}

function isProcessorReady(organization: ProcessorOrganization | null): boolean {
  if (!organization) {
    return false;
  }
  try {
    validateProcessorReady(organization, resolveProcessorForOrganization(organization));
    return true;
  } catch {
    return false;
  }
}

export function assertPaymentMethodOffered(input: PaymentMethodGuardInput): void {
  const method = toMethodKey(input.paymentProvider);
  if (!method || !isConfigured(method, input.configuredProviders)) {
    throw new BookingRefusalError('PAYMENT_METHOD_UNAVAILABLE');
  }
  if (method === 'cash') {
    return;
  }
  if (!isProcessorReady(input.organization)) {
    throw new BookingRefusalError('PAYMENT_PROVIDER_NOT_CONNECTED');
  }
  const offered =
    filterMethodsForProcessor(input.configuredProviders, input.organization) ??
    input.configuredProviders;
  if (!ENABLEMENT_CHECKS[method](offered)) {
    throw new BookingRefusalError('PAYMENT_METHOD_UNAVAILABLE');
  }
}
