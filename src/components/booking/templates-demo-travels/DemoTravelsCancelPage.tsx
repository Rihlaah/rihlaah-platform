'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Hajj `DemoTravel*` files under templates/.

import { useMemo, useState } from 'react';

import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { retryPayment } from '@/lib/services/booking/booking-payment-retry';
import {
  listEnabledPaymentMethodOptions,
  type PaymentMethodOption,
  resolveSelectableProvider,
} from '@/lib/utils/payment-method-options';
import { ErrorToast } from '@/components/ui/ErrorToast';

import DemoTravelsShell from './DemoTravelsShell';
import { DTS_COLORS, DTS_FONT_SIZES, DTS_RADII } from './DemoTravelsTheme';
import {
  BookingOverviewCard,
  ContactLine,
  DemoTravelsCard,
  DemoTravelsCardTitle,
  DemoTravelsHeading,
  formatEuro,
  type OverviewRow,
  PrimaryPillButton,
  SecondaryPillLink,
} from './DemoTravelsUi';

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
    { label: 'Boekingsnummer', value: booking.bookingNumber },
    { label: 'Reis', value: booking.tripName },
    { label: 'Reisdata', value: booking.dateRange },
    { label: 'Aantal reizigers', value: String(booking.travelersCount) },
    { label: 'Totaal bedrag', value: formatEuro(booking.totalAmount) },
    { label: 'Betaald', value: formatEuro(booking.paidAmount) },
    { label: 'Openstaand', value: formatEuro(booking.outstandingAmount) },
    { label: 'Betaalmethode', value: paymentMethodLabel },
  ];
}

function CancelIntro() {
  return (
    <>
      <DemoTravelsHeading>Uw betaling is niet gelukt</DemoTravelsHeading>
      <p className="mt-0 mb-[13.2px]" style={{ fontSize: DTS_FONT_SIZES.body }}>
        Uw betaling is geannuleerd of niet afgerond. Er is niets afgeschreven. U kunt de betaling
        hieronder opnieuw proberen.
      </p>
    </>
  );
}

// demotravel.nl PaymentSection option row: white, 1px divider border that
// turns gold when selected, native radio in the accent colour.
function PaymentMethodOptionRow(props: {
  option: PaymentMethodOption;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <label
      className="flex cursor-pointer items-center gap-3 px-4 py-3.5"
      style={{
        border: `1px solid ${props.checked ? DTS_COLORS.gold : DTS_COLORS.divider}`,
        borderRadius: DTS_RADII.small,
        background: DTS_COLORS.white,
        fontSize: DTS_FONT_SIZES.base,
      }}
    >
      <input
        type="radio"
        name="dts-retry-payment-method"
        checked={props.checked}
        onChange={props.onSelect}
        style={{ accentColor: DTS_COLORS.gold }}
      />
      {props.option.label}
    </label>
  );
}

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

function RetryPaymentCard(cardProps: RetryPaymentCardProps) {
  const { options, selectedProvider, onSelectProvider } = cardProps;
  const { isSubmitting, handleRetry } = useRetryHandler(cardProps);

  return (
    <DemoTravelsCard labelledBy="dts-retry-payment">
      <DemoTravelsCardTitle id="dts-retry-payment">Betaalmethode</DemoTravelsCardTitle>
      <div role="radiogroup" aria-labelledby="dts-retry-payment" className="flex flex-col gap-2.5">
        {options.map((option) => (
          <PaymentMethodOptionRow
            key={option.value}
            option={option}
            checked={selectedProvider === option.value}
            onSelect={() => onSelectProvider(option.value)}
          />
        ))}
      </div>
      <div>
        <PrimaryPillButton disabled={!selectedProvider || isSubmitting} onClick={handleRetry}>
          {isSubmitting && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          {isSubmitting ? 'Bezig met verwerken...' : 'Opnieuw proberen'}
        </PrimaryPillButton>
      </div>
    </DemoTravelsCard>
  );
}

function RetryUnavailableNotice() {
  return (
    <div
      role="status"
      className="mt-5 px-[18px] py-4 sm:px-[26px]"
      style={{
        background: DTS_COLORS.surfaceFrosted,
        borderRadius: DTS_RADII.medium,
        fontSize: DTS_FONT_SIZES.base,
      }}
    >
      Deze boeking kan niet opnieuw betaald worden. Neem contact met ons op.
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

// Booking-failed (/booking/cancel) page in the demotravel.nl language: same
// shell and overview card as the success page, plus the payment retry.
export default function DemoTravelsCancelPage(props: CustomCancelTemplateProps) {
  const { options, selectedProvider, setChosenProvider, selectedLabel } =
    useProviderSelection(props);
  const paymentMethodLabel = selectedLabel ?? props.booking.paymentMethodLabel;

  return (
    <DemoTravelsShell org={props.org}>
      <CancelIntro />
      <BookingOverviewCard rows={buildCancelRows(props.booking, paymentMethodLabel)} />
      {props.canRetry ? (
        <RetryPaymentCard
          props={props}
          options={options}
          selectedProvider={selectedProvider}
          onSelectProvider={setChosenProvider}
        />
      ) : (
        <RetryUnavailableNotice />
      )}
      <div className="mt-6">
        <SecondaryPillLink href={props.returnLink}>Terug naar reisinformatie</SecondaryPillLink>
      </div>
      <ContactLine org={props.org} />
    </DemoTravelsShell>
  );
}
