// The payment methods a booking-failed retry can switch to, in display order,
// for templates that render plain labels (no provider logos). Values are the
// canonical radio values the payment-method PATCH endpoint accepts (see
// PROVIDER_ENABLEMENT_CHECKS in booking-payment-method-service.ts).

import { dutchText } from '@/lib/i18n/dutch-text';
import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';

import type { Translate } from '@/lib/i18n/translate';

const dutchMethodLabels = dutchText('public.paymentMethods');

// Shown to the pilgrim when no online payment can be taken (G28 U-10), both
// in the payment-method block and as the checkout error.
export const ONLINE_PAYMENT_UNAVAILABLE_MESSAGE = dutchText('bookings.apiErrors')(
  'PAYMENT_PROVIDER_NOT_CONNECTED',
);

// Stripe orgs: the label must not promise a method, Checkout decides.
export const ONLINE_PAYMENT_LABEL = dutchMethodLabels('online');

export interface PaymentMethodOption {
  value: string;
  label: string;
}

// Stored value and catalog key (`public.paymentMethods`) of each option.
const PAYMENT_METHOD_OPTIONS: Array<{
  isEnabled: (providers: PaymentProviders) => boolean;
  value: string;
  labelKey: string;
}> = [
  { isEnabled: isOnlineEnabled, value: 'online', labelKey: 'online' },
  { isEnabled: isIdealEnabled, value: 'ideal', labelKey: 'ideal' },
  { isEnabled: isBancontactEnabled, value: 'bancontact', labelKey: 'bancontact' },
  { isEnabled: isCreditCardEnabled, value: 'creditcard', labelKey: 'cards' },
  { isEnabled: isCashEnabled, value: 'cash', labelKey: 'cash' },
];

export function listEnabledPaymentMethodOptions(
  providers: PaymentProviders,
  labels: Translate = dutchMethodLabels,
): PaymentMethodOption[] {
  return PAYMENT_METHOD_OPTIONS.filter(({ isEnabled }) => isEnabled(providers)).map(
    ({ value, labelKey }) => ({ value, label: labels(labelKey) }),
  );
}

// The provider to preselect: the booking's own when still offered, else the
// first offered one ('' when the organization offers none).
export function resolveSelectableProvider(
  options: PaymentMethodOption[],
  preferredProvider: string,
): string {
  const isOffered = options.some((option) => option.value === preferredProvider);
  return isOffered ? preferredProvider : (options[0]?.value ?? '');
}

// False when the payment block has nothing left to offer (e.g. a Mollie
// organization without a connection and no cash): Boeken cannot work.
export function hasOfferedPaymentMethod(providers: PaymentProviders): boolean {
  return listEnabledPaymentMethodOptions(providers).length > 0;
}
