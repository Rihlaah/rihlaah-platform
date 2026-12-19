'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useMemo, useState } from 'react';

import { toast } from 'sonner';

import { retryPayment } from '@/lib/services/booking/booking-payment-retry';
import {
  listEnabledPaymentMethodOptions,
  type PaymentMethodOption,
  resolveSelectableProvider,
} from '@/lib/utils/payment-method-options';
import { ErrorToast } from '@/components/ui/ErrorToast';

import { Icon } from './DemoTravelsIcons';
import {
  BackToTripsLink,
  BookingOverview,
  type OverviewRow,
  ResultPage,
  ResultStatus,
} from './DemoTravelsResult';
import DemoTravelsShell from './DemoTravelsShell';
import { formatEuro } from './DemoTravelsUi';

import type {
  CustomCancelTemplateProps,
  CustomTemplateBookingSummary,
} from '@/components/booking/templates/TemplateRegistry';

// Same eight rows as the success page; "Openstaand" is what a retry would
// charge, "Betaald" the real payment state (€ 0,00 after a failed payment).
function buildCancelRows(
  booking: CustomTemplateBookingSummary,
  paymentMethodLabel: string,
): OverviewRow[] {
  return [
    ['Boekingsnummer', booking.bookingNumber],
    ['Reis', booking.tripName],
    ['Reisdata', booking.dateRange],
    ['Aantal reizigers', String(booking.travelersCount)],
    ['Totaal bedrag', formatEuro(booking.totalAmount)],
    ['Betaald', formatEuro(booking.paidAmount)],
    ['Openstaand', formatEuro(booking.outstandingAmount)],
    ['Betaalmethode', paymentMethodLabel],
  ];
}

const CANCEL_TEXT =
  'Uw betaling is geannuleerd of niet afgerond. Er is niets afgeschreven. U kunt de betaling hieronder opnieuw proberen.';

interface RetryPaymentCardProps {
  props: CustomCancelTemplateProps;
  options: PaymentMethodOption[];
  selectedProvider: string;
  onSelectProvider: (value: string) => void;
}

function useRetryHandler({ props, selectedProvider }: RetryPaymentCardProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleRetry() {
    setIsSubmitting(true);
    try {
      await retryPayment({
        bookingId: props.bookingId,
        orgSlug: props.orgSlug,
        selectedProvider,
        paymentMethod: props.paymentMethod,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Er is een fout opgetreden';
      toast.custom(() => <ErrorToast message={message} />, { duration: 4000 });
      setIsSubmitting(false);
    }
  }

  return { isSubmitting, handleRetry };
}

function RetryMethodList(props: {
  options: PaymentMethodOption[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <fieldset className="fieldset">
      <legend className="visually-hidden">Betaalmethode</legend>
      <div className="choice-list">
        {props.options.map((option) => (
          <label key={option.value} className="choice choice--row">
            <input
              className="choice__input"
              type="radio"
              name="retry-betaalmethode"
              value={option.value}
              checked={props.selected === option.value}
              onChange={() => props.onSelect(option.value)}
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
    </fieldset>
  );
}

function RetryPaymentTile(cardProps: RetryPaymentCardProps) {
  const { options, selectedProvider, onSelectProvider } = cardProps;
  const { isSubmitting, handleRetry } = useRetryHandler(cardProps);

  return (
    <div className="result-steps">
      <section className="form-tile" aria-labelledby="tile-retry">
        <h2 className="form-tile__title h3" id="tile-retry">
          Betaalmethode
        </h2>
        <RetryMethodList
          options={options}
          selected={selectedProvider}
          onSelect={onSelectProvider}
        />
        <button
          className="btn btn--primary btn--lg"
          type="button"
          disabled={!selectedProvider || isSubmitting}
          aria-busy={isSubmitting}
          onClick={handleRetry}
        >
          {isSubmitting ? (
            <>
              <span className="spinner" aria-hidden="true" />
              Bezig met verwerken...
            </>
          ) : (
            'Opnieuw betalen'
          )}
        </button>
      </section>
    </div>
  );
}

function RetryUnavailableNotice() {
  return (
    <div className="result-steps">
      <p className="banner" role="status">
        <Icon name="info" />
        <span>Deze boeking kan niet opnieuw betaald worden. Neem contact met ons op.</span>
      </p>
    </div>
  );
}

// The booking's own provider stays preselected while it is still offered;
// the overview's "Betaalmethode" row follows the pilgrim's choice.
function useProviderSelection(props: CustomCancelTemplateProps) {
  const options = useMemo(
    () => listEnabledPaymentMethodOptions(props.paymentProviders),
    [props.paymentProviders],
  );
  const [chosenProvider, setChosenProvider] = useState(props.initialProvider);
  const selectedProvider = resolveSelectableProvider(options, chosenProvider);
  const selectedLabel = options.find((option) => option.value === selectedProvider)?.label;
  return { options, selectedProvider, setChosenProvider, selectedLabel };
}

// Booking-failed (/booking/cancel) page in the demotravel.nl language: same frame and
// overview as the success page, plus the payment retry.
export default function DemoTravelsCancelPage(props: CustomCancelTemplateProps) {
  const { options, selectedProvider, setChosenProvider, selectedLabel } =
    useProviderSelection(props);
  const paymentMethodLabel = selectedLabel ?? props.booking.paymentMethodLabel;

  return (
    <DemoTravelsShell org={props.org}>
      <ResultPage>
        <ResultStatus
          icon="alert"
          tone="alert"
          title="Uw betaling is niet gelukt"
          text={CANCEL_TEXT}
          actions={<BackToTripsLink href={props.returnLink} secondary />}
        />
        <BookingOverview rows={buildCancelRows(props.booking, paymentMethodLabel)} />
        {props.canRetry ? (
          <RetryPaymentTile
            props={props}
            options={options}
            selectedProvider={selectedProvider}
            onSelectProvider={setChosenProvider}
          />
        ) : (
          <RetryUnavailableNotice />
        )}
      </ResultPage>
    </DemoTravelsShell>
  );
}
