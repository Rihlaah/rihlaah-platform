'use client';

import { useEffect } from 'react';

import { Loader2 } from 'lucide-react';

import { CONFIRM_AND_PAY_LABEL } from '@/lib/utils/booking-price-confirmation';
import { ONLINE_PAYMENT_LABEL } from '@/lib/utils/payment-method-options';
import {
  isBancontactEnabled,
  isCashEnabled,
  isCreditCardEnabled,
  isIdealEnabled,
  isOnlineEnabled,
  type PaymentProviders,
} from '@/lib/utils/payment-provider-enablement';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';
import OnlinePaymentUnavailableNotice from '@/components/booking/OnlinePaymentUnavailableNotice';

import {
  CHH_ASSETS,
  CHH_CHECKOUT_CARD_CLASS,
  CHH_CHECKOUT_CARD_SHADOW,
  CHH_COLORS,
} from './CelebrityHolidaysHadjTheme';

import type { EventType } from '@/hooks/useBookingAnalytics';

export interface CelebrityHolidaysHadjPaymentProps {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  setTermsAccepted: (value: boolean) => void;
  isBooking: boolean;
  onBook: () => void;
  bookingError?: string | null;
  onDismissBookingError?: () => void;
  // Card #297 (#447/#478): the server answered a new total to confirm.
  confirmationRequired?: boolean;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

// Intrinsic size of the vector logo, so the browser reserves the box
// before the file arrives.
interface PaymentLogo {
  src: string;
  alt: string;
  width: number;
  height: number;
}

export interface PaymentMethod {
  value: string;
  label: string;
  logos: PaymentLogo[];
}

// The reference shows the Mollie gateway's vector logos (card #229): the
// 30px PNGs blurred at 2x and their raster edges collided when stacked.
// Paying in cash has no logo on the reference.
//
// Exported (with listEnabledMethods/PaymentMethodRow below) so the
// booking-failed retry page (card #270) renders an identical payment-method
// list instead of redefining the method/logo catalog a second time.
export const PAYMENT_METHODS: Array<{
  isEnabled: (providers: PaymentProviders) => boolean;
  method: PaymentMethod;
}> = [
  {
    isEnabled: isOnlineEnabled,
    method: { value: 'online', label: ONLINE_PAYMENT_LABEL, logos: [] },
  },
  {
    isEnabled: isIdealEnabled,
    method: {
      value: 'ideal',
      label: 'iDEAL',
      logos: [{ src: `${CHH_ASSETS}/payment-ideal.svg`, alt: 'iDEAL', width: 33, height: 24 }],
    },
  },
  {
    isEnabled: isBancontactEnabled,
    method: {
      value: 'bancontact',
      label: 'Bancontact',
      logos: [
        { src: `${CHH_ASSETS}/payment-bancontact.svg`, alt: 'Bancontact', width: 33, height: 25 },
      ],
    },
  },
  {
    isEnabled: isCreditCardEnabled,
    method: {
      value: 'creditcard',
      label: 'Credit-/Debetkaarten',
      logos: [
        { src: `${CHH_ASSETS}/payment-mastercard.svg`, alt: 'Mastercard', width: 33, height: 24 },
        { src: `${CHH_ASSETS}/payment-visa.svg`, alt: 'Visa', width: 32, height: 25 },
      ],
    },
  },
  {
    isEnabled: isCashEnabled,
    method: { value: 'cash', label: 'Contant betalen op kantoor.', logos: [] },
  },
];

export function listEnabledMethods(providers: PaymentProviders): PaymentMethod[] {
  return PAYMENT_METHODS.filter(({ isEnabled }) => isEnabled(providers)).map(
    ({ method }) => method,
  );
}

// Label lookup independent of what the org currently has enabled — used by
// the booking-failed retry page to show the booking's original payment
// method even if the org later turned that provider off.
export function getPaymentMethodLabel(value: string): string | null {
  return PAYMENT_METHODS.find(({ method }) => method.value === value)?.method.label ?? null;
}

// The reference checkout has no consent checkbox (cards #226/#227): the
// statement next to the "Boeking plaatsen" button is the consent, so the
// terms count as accepted for as long as this step is on screen. The
// reference also pre-selects its first payment method.
function useCheckoutDefaults(props: CelebrityHolidaysHadjPaymentProps, methods: PaymentMethod[]) {
  const { paymentProvider, setPaymentProvider, setTermsAccepted } = props;
  const firstMethod = methods[0]?.value;
  useEffect(() => {
    setTermsAccepted(true);
    return () => setTermsAccepted(false);
  }, [setTermsAccepted]);
  useEffect(() => {
    if (!paymentProvider && firstMethod) {
      setPaymentProvider(firstMethod);
    }
  }, [paymentProvider, firstMethod, setPaymentProvider]);
}

// Reference option row: a native 13px radio, the label 20px further right at
// 18px / 500 dark, 22px row pitch. The logo floats right at 24px tall and
// starts 2px above the row so it ends flush with the row's bottom, with a
// 9px gap before it.
export function PaymentMethodRow({
  method,
  checked,
  onSelect,
}: {
  method: PaymentMethod;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label className="flex h-[22px] cursor-pointer items-center">
      <input
        type="radio"
        name="celebrity-holidays-hadj-payment-method"
        value={method.value}
        checked={checked}
        onChange={onSelect}
        className="h-[13px] w-[13px]"
      />
      <span
        className="ml-5 text-[18px] leading-[18px] font-medium tracking-[-0.36px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {method.label}
      </span>
      <span className="ml-auto flex self-start">
        {method.logos.map((logo) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={logo.src}
            src={logo.src}
            alt={logo.alt}
            width={logo.width}
            height={logo.height}
            className="-mt-[2px] ml-[9px] h-6 w-auto"
          />
        ))}
      </span>
    </label>
  );
}

function placeOrderLabel(confirmationRequired: boolean | undefined): string {
  return confirmationRequired ? CONFIRM_AND_PAY_LABEL : 'Boeking plaatsen';
}

function PlaceOrderButton({
  isBooking,
  disabled,
  onBook,
  confirmationRequired,
}: {
  isBooking: boolean;
  disabled: boolean;
  onBook: () => void;
  confirmationRequired?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onBook}
      disabled={disabled}
      className={`mt-6 flex h-[54px] w-full items-center justify-center gap-2 rounded-[18px] text-[18px] leading-[18px] font-medium tracking-[0.18px] text-white transition-transform duration-200 hover:-translate-y-0.5 ${
        disabled ? 'cursor-not-allowed opacity-50 hover:translate-y-0' : ''
      }`}
      style={{ backgroundColor: CHH_COLORS.gold }}
    >
      {isBooking && <Loader2 className="h-5 w-5 animate-spin" />}
      {isBooking ? 'Verwerken...' : placeOrderLabel(confirmationRequired)}
    </button>
  );
}

// Payment card of the reference checkout (card #226): the method radios, the
// privacy statement and the full-width "Boeking plaatsen" button -- no
// heading and no consent checkbox.
export default function CelebrityHolidaysHadjPayment(props: CelebrityHolidaysHadjPaymentProps) {
  const methods = listEnabledMethods(props.paymentProviders);
  useCheckoutDefaults(props, methods);

  function handleSelect(value: string) {
    props.setPaymentProvider(value);
    props.trackEvent('interaction_payment_method', { method: value }).catch(() => {});
  }

  return (
    <section className={CHH_CHECKOUT_CARD_CLASS} style={{ boxShadow: CHH_CHECKOUT_CARD_SHADOW }}>
      <div>
        {methods.map((method) => (
          <PaymentMethodRow
            key={method.value}
            method={method}
            checked={props.paymentProvider === method.value}
            onSelect={() => handleSelect(method.value)}
          />
        ))}
        {methods.length === 0 && (
          <OnlinePaymentUnavailableNotice className="text-[16px] leading-[21px] font-medium" />
        )}
      </div>
      <p
        className="mt-[35px] text-[16px] leading-[21px] tracking-[-0.36px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Je persoonlijke gegevens worden gebruikt om je bestelling te verwerken, je ervaring op deze
        website te ondersteunen en voor andere doeleinden zoals beschreven in ons privacybeleid.
      </p>
      <PlaceOrderButton
        isBooking={props.isBooking}
        disabled={!props.paymentProvider || props.isBooking}
        onBook={props.onBook}
        confirmationRequired={props.confirmationRequired}
      />
      {props.bookingError && props.onDismissBookingError && (
        <BookingErrorAlert
          className="mt-4"
          message={props.bookingError}
          onRetry={props.onBook}
          onDismiss={props.onDismissBookingError}
          retryLabel={props.confirmationRequired ? CONFIRM_AND_PAY_LABEL : undefined}
        />
      )}
    </section>
  );
}
