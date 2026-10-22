// The payment methods a booking-failed retry can switch to, in display order,
// for templates that render plain labels (no provider logos). Values are the
// canonical radio values the payment-method PATCH endpoint accepts (see
// PROVIDER_ENABLEMENT_CHECKS in booking-payment-method-service.ts).

import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';

// Shown to the pilgrim when no online payment can be taken (G28 U-10), both
// in the payment-method block and as the checkout error.
export const ONLINE_PAYMENT_UNAVAILABLE_MESSAGE =
  'Online betalen is op dit moment niet mogelijk. Neem contact op met de reisorganisatie.';

// Stripe orgs: the label must not promise a method, Checkout decides.
export const ONLINE_PAYMENT_LABEL = 'Online betalen';

export interface PaymentMethodOption {
  value: string;
  label: string;
}

const PAYMENT_METHOD_OPTIONS: Array<{
  isEnabled: (providers: PaymentProviders) => boolean;
  option: PaymentMethodOption;
}> = [
  { isEnabled: isOnlineEnabled, option: { value: 'online', label: ONLINE_PAYMENT_LABEL } },
  { isEnabled: isIdealEnabled, option: { value: 'ideal', label: 'iDEAL' } },
  { isEnabled: isBancontactEnabled, option: { value: 'bancontact', label: 'Bancontact' } },
  {
    isEnabled: isCreditCardEnabled,
    option: { value: 'creditcard', label: 'Credit-/Debetkaarten' },
  },
  { isEnabled: isCashEnabled, option: { value: 'cash', label: 'Contant betalen op kantoor' } },
];

export function listEnabledPaymentMethodOptions(
  providers: PaymentProviders,
): PaymentMethodOption[] {
  return PAYMENT_METHOD_OPTIONS.filter(({ isEnabled }) => isEnabled(providers)).map(
    ({ option }) => option,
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
