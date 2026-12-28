'use client';

// Demo Travel checkout template: step 2 "Betaalmethode" + terms + Boeken, in the site's markup.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect, useMemo } from 'react';

import { CONFIRM_AND_PAY_LABEL } from '@/lib/utils/booking-price-confirmation';
import {
  listEnabledPaymentMethodOptions,
  ONLINE_PAYMENT_UNAVAILABLE_MESSAGE,
} from '@/lib/utils/payment-method-options';
import BookingErrorAlert from '@/components/booking/BookingErrorAlert';

import { FieldMessage } from './DemoTravelsFieldMessage';
import { Icon } from './DemoTravelsIcons';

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

function SubmitButton(props: DemoTravelsPaymentProps & { hasMethods: boolean }) {
  const label = props.confirmationRequired ? CONFIRM_AND_PAY_LABEL : 'Boeken';
  return (
    <button
      className="btn btn--primary btn--lg btn--block"
      type="submit"
      disabled={props.isBooking || !props.hasMethods}
      aria-busy={props.isBooking}
    >
      {props.isBooking ? (
        <>
          <span className="spinner" aria-hidden="true" />
          Verwerken...
        </>
      ) : (
        label
      )}
    </button>
  );
}

function TermsAndSubmit(props: DemoTravelsPaymentProps & { hasMethods: boolean }) {
  return (
    <div className="form-tile__rule">
      <p className="form-tile__privacy">
        Uw persoonlijke gegevens zullen worden gebruikt om uw bestelling te verwerken, om uw
        beleving op deze site te optimaliseren en voor andere doeleinden zoals beschreven in onze
        privacybeleid.
      </p>
      <div className="field-group">
        <label className={props.termsError ? 'check check--error' : 'check'}>
          <input
            className="check__input"
            type="checkbox"
            name="terms"
            data-field="terms"
            checked={props.termsAccepted}
            aria-describedby={props.termsError ? 'err-terms' : undefined}
            onChange={(event) => props.onTermsChange(event.target.checked)}
          />
          <span className="check__text">Ik ga akkoord met de algemene voorwaarden.</span>
        </label>
        <FieldMessage id="err-terms" message={props.termsError} />
      </div>
      <SubmitButton {...props} />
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

// "Betaalmethode": the enabled providers as choice rows, the privacy note, the terms and Boeken.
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
    <section className="form-tile" aria-labelledby="tile-pay">
      <h2 className="form-tile__title h3" id="tile-pay">
        Betaalmethode
      </h2>
      <fieldset className="fieldset" data-field="payment">
        <legend className="visually-hidden">Betaalmethode</legend>
        <div className="choice-list">
          {options.map((option) => (
            <label key={option.value} className="choice choice--row">
              <input
                className="choice__input"
                type="radio"
                name="betaalmethode"
                value={option.value}
                checked={props.paymentProvider === option.value}
                onChange={() => handleSelect(option.value)}
              />
              <span className="choice__body">
                <span className="choice__title">{option.label}</span>
              </span>
              <span className="choice__check">
                <Icon name="check" />
              </span>
            </label>
          ))}
        </div>
        {options.length === 0 && (
          <FieldMessage id="err-payment" message={ONLINE_PAYMENT_UNAVAILABLE_MESSAGE} />
        )}
      </fieldset>
      <TermsAndSubmit {...props} hasMethods={options.length > 0} />
    </section>
  );
}
