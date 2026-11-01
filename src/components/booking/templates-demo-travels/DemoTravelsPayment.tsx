'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect, useMemo } from 'react';

import { Loader2 } from 'lucide-react';

import { CONFIRM_AND_PAY_LABEL } from '@/lib/utils/booking-price-confirmation';
import {
  listEnabledPaymentMethodOptions,
  ONLINE_PAYMENT_UNAVAILABLE_MESSAGE,
} from '@/lib/utils/payment-method-options';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';

import { DTS_COLORS, DTS_FONT_SIZES } from './DemoTravelsTheme';
import {
  DemoTravelsCard,
  DemoTravelsCardTitle,
  FieldError,
  PaymentOptionRow,
  PrimaryBlockButton,
} from './DemoTravelsUi';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { PaymentProviders } from '@/lib/utils/payment-provider-enablement';

export interface DemoTravelsPaymentProps {
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  termsAccepted: boolean;
  onTermsChange: (accepted: boolean) => void;
  termsError?: string;
  isBooking: boolean;
  onBook: () => void;
  bookingError?: string | null;
  onDismissBookingError?: () => void;
  // Card #297 (#447/#478): the server answered a new total to confirm.
  confirmationRequired?: boolean;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

// Like the other checkout templates, the first offered method starts
// selected so the pilgrim can book without an extra click.
function usePreselectedProvider(props: DemoTravelsPaymentProps, firstProvider: string | undefined) {
  const { paymentProvider, setPaymentProvider } = props;
  useEffect(() => {
    if (!paymentProvider && firstProvider) {
      setPaymentProvider(firstProvider);
    }
  }, [paymentProvider, firstProvider, setPaymentProvider]);
}

function submitLabel(confirmationRequired: boolean | undefined): string {
  return confirmationRequired ? CONFIRM_AND_PAY_LABEL : 'Boeken';
}

function TermsAndSubmit(props: DemoTravelsPaymentProps & { hasMethods: boolean }) {
  return (
    <div
      className="flex flex-col gap-2.5 pt-4"
      style={{ borderTop: `1px solid ${DTS_COLORS.divider}` }}
    >
      <p className="m-0" style={{ fontSize: DTS_FONT_SIZES.helper, color: DTS_COLORS.muted }}>
        Je persoonlijke gegevens zullen worden gebruikt om je bestelling te verwerken, om je
        beleving op deze site te optimaliseren en voor andere doeleinden zoals beschreven in onze
        privacybeleid.
      </p>
      <label
        className="flex cursor-pointer items-center gap-2.5"
        style={{ fontSize: DTS_FONT_SIZES.small }}
      >
        <input
          type="checkbox"
          checked={props.termsAccepted}
          onChange={(event) => props.onTermsChange(event.target.checked)}
          style={{ accentColor: DTS_COLORS.gold }}
        />
        Ik ga akkoord met de algemene voorwaarden.
      </label>
      <FieldError message={props.termsError} />
      <PrimaryBlockButton disabled={props.isBooking || !props.hasMethods} onClick={props.onBook}>
        {props.isBooking && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
        {props.isBooking ? 'Verwerken...' : submitLabel(props.confirmationRequired)}
      </PrimaryBlockButton>
      {props.bookingError && props.onDismissBookingError && (
        <BookingErrorAlert
          message={props.bookingError}
          onRetry={props.onBook}
          onDismiss={props.onDismissBookingError}
          retryLabel={props.confirmationRequired ? CONFIRM_AND_PAY_LABEL : undefined}
        />
      )}
    </div>
  );
}

// "Betaalmethode" card of step 2: the enabled providers as option rows, the
// privacy note, a real terms checkbox and the Boeken button.
export default function DemoTravelsPayment(props: DemoTravelsPaymentProps) {
  const options = useMemo(
    () => listEnabledPaymentMethodOptions(props.paymentProviders),
    [props.paymentProviders],
  );
  usePreselectedProvider(props, options[0]?.value);

  function handleSelect(value: string) {
    props.setPaymentProvider(value);
    props.trackEvent('interaction_payment_method', { method: value }).catch(() => {});
  }

  return (
    <DemoTravelsCard labelledBy="dts-payment" spacing="gap-[18px]">
      <DemoTravelsCardTitle id="dts-payment">Betaalmethode</DemoTravelsCardTitle>
      <div role="radiogroup" aria-labelledby="dts-payment" className="flex flex-col gap-2.5">
        {options.map((option) => (
          <PaymentOptionRow
            key={option.value}
            name="dts-payment-method"
            label={option.label}
            checked={props.paymentProvider === option.value}
            onSelect={() => handleSelect(option.value)}
          />
        ))}
      </div>
      {options.length === 0 && <FieldError message={ONLINE_PAYMENT_UNAVAILABLE_MESSAGE} />}
      <TermsAndSubmit {...props} hasMethods={options.length > 0} />
    </DemoTravelsCard>
  );
}
