'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { buildExtraSelectionKey } from '@/lib/utils/booking-extra-key';
import { formatDateDutch } from '@/lib/utils/date-utils';
// Exported, non-JSX room-name helper; see DemoTravelsSelectionSections.tsx.
import { formatRoomTypeName } from '@/components/booking/templates/CelebrityHolidaysHadjUi';

import {
  DTS_BUTTON_STYLE,
  DTS_COLORS,
  DTS_FONT_SIZES,
  DTS_GHOST_BUTTON_CLASS,
  DTS_INPUT_CLASS,
  DTS_SECONDARY_PILL_CLASS,
  DTS_UPPERCASE_LABEL_STYLE,
} from './DemoTravelsTheme';
import {
  DemoTravelsCard,
  DemoTravelsCardTitle,
  FieldError,
  formatEuro,
  PrimaryBlockButton,
} from './DemoTravelsUi';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

type PaymentRegulation = 'full' | 'deposit';

export interface DemoTravelsSummaryProps {
  trip: { tripName: string; startDate: string; endDate: string; durationDays: number };
  selection: {
    personTypes: PersonTypeConfig[];
    travelers: Record<string, number>;
    roomtypes: RoomTypeItem[];
    selectedRooms: Record<string, number>;
    extras: ExtraItem[];
    selectedExtras: Record<string, number>;
  };
  // discountTotal = person-type discounts + the applied promo code.
  pricing: { subTotal: number; discountTotal: number; total: number };
  payment: {
    depositEnabled: boolean;
    depositPercentage: number | null;
    paymentRegulation: PaymentRegulation;
    setPaymentRegulation: (value: PaymentRegulation) => void;
  };
  bookingStep: 1 | 2;
  // null hides the discount-code field.
  discount: DiscountValidationState | null;
  continuation: { canContinue: boolean; hint: string | null; onContinue: () => void };
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

type SummaryRow = [label: string, value: string];

function SummaryGroup({ title, rows }: { title: string; rows: SummaryRow[] }) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <div className="pt-3" style={{ borderTop: `1px solid ${DTS_COLORS.divider}` }}>
      <div className="mb-1.5" style={{ ...DTS_UPPERCASE_LABEL_STYLE, color: DTS_COLORS.muted }}>
        {title}
      </div>
      <div className="flex flex-col gap-1">
        {rows.map(([label, value]) => (
          <div
            key={label + value}
            className="flex justify-between gap-3"
            style={{ fontSize: DTS_FONT_SIZES.small }}
          >
            <span>{label}</span>
            <span className="text-right">{value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function tripRows({ trip }: DemoTravelsSummaryProps): SummaryRow[] {
  return [
    ['Aantal dagen', `${trip.durationDays} dagen`],
    ['Heenreis', formatDateDutch(trip.startDate)],
    ['Terugreis', formatDateDutch(trip.endDate)],
  ];
}

function personRows({ selection }: DemoTravelsSummaryProps): SummaryRow[] {
  return activePersonTypes(selection.personTypes)
    .filter((person) => (selection.travelers[person.name] || 0) > 0)
    .map((person) => [person.name, String(selection.travelers[person.name])]);
}

function roomRows({ selection }: DemoTravelsSummaryProps): SummaryRow[] {
  return selection.roomtypes
    .filter((room) => (selection.selectedRooms[room.id] || 0) > 0)
    .map((room) => [formatRoomTypeName(room.room_type), `${selection.selectedRooms[room.id]}×`]);
}

function extraRows({ selection }: DemoTravelsSummaryProps): SummaryRow[] {
  return buildUniqueExtrasMap(selection.extras)
    .map(({ extra, originalIndex }) => ({
      extra,
      count: selection.selectedExtras[buildExtraSelectionKey(extra, originalIndex)] || 0,
    }))
    .filter(({ count }) => count > 0)
    .map(({ extra, count }) => [
      extra.name || 'Extra',
      extra.price_type === 'per_booking' ? '1×' : `${count}×`,
    ]);
}

function PriceRow(props: { label: string; value: string; emphasis?: 'total' | 'discount' }) {
  const isTotal = props.emphasis === 'total';
  return (
    <div
      className="flex justify-between gap-3"
      style={{
        fontSize: isTotal ? DTS_FONT_SIZES.total : DTS_FONT_SIZES.small,
        fontWeight: isTotal ? 600 : 400,
        color: props.emphasis === 'discount' ? DTS_COLORS.goldDark : 'inherit',
      }}
    >
      <span>{props.label}</span>
      <span>{props.value}</span>
    </div>
  );
}

// The deposit share of the total, or null when the pilgrim pays in full.
export function resolveDepositAmount(
  payment: DemoTravelsSummaryProps['payment'],
  total: number,
): number | null {
  const percentage = payment.depositPercentage;
  if (payment.paymentRegulation !== 'deposit' || !payment.depositEnabled || !percentage) {
    return null;
  }
  return (total * percentage) / 100;
}

function PricingRows({ pricing, payment, bookingStep }: DemoTravelsSummaryProps) {
  const depositAmount = resolveDepositAmount(payment, pricing.total);
  return (
    <div
      className="flex flex-col gap-1.5 pt-3"
      style={{ borderTop: `1px solid ${DTS_COLORS.divider}` }}
    >
      <PriceRow label="Subtotaal" value={formatEuro(pricing.subTotal)} />
      {pricing.discountTotal > 0 && (
        <PriceRow
          label="Korting"
          value={`− ${formatEuro(pricing.discountTotal)}`}
          emphasis="discount"
        />
      )}
      <PriceRow label="Totaal" value={formatEuro(pricing.total)} emphasis="total" />
      {depositAmount !== null && (
        <PriceRow
          label={`Aanbetaling (${payment.depositPercentage}%)`}
          value={formatEuro(depositAmount)}
        />
      )}
      {bookingStep === 2 && depositAmount !== null && (
        <PriceRow label="Nu te betalen:" value={formatEuro(depositAmount)} emphasis="total" />
      )}
    </div>
  );
}

function RegulationOption(
  props: DemoTravelsSummaryProps & { value: PaymentRegulation; label: string },
) {
  const { payment } = props;
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input
        type="radio"
        name="dts-payment-regulation"
        checked={payment.paymentRegulation === props.value}
        onChange={() => {
          payment.setPaymentRegulation(props.value);
          props.trackEvent('interaction_payment_schedule', { method: props.value }).catch(() => {});
        }}
        style={{ accentColor: DTS_COLORS.gold }}
      />
      {props.label}
    </label>
  );
}

function DepositChoice(props: DemoTravelsSummaryProps) {
  if (!props.payment.depositEnabled || !props.payment.depositPercentage) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2" style={{ fontSize: DTS_FONT_SIZES.small }}>
      <RegulationOption
        {...props}
        value="deposit"
        label={`Aanbetaling (${props.payment.depositPercentage}%)`}
      />
      <RegulationOption {...props} value="full" label="Volledig betalen" />
    </div>
  );
}

function DiscountField({ discount }: { discount: DiscountValidationState }) {
  if (!discount.showDiscountInput) {
    return (
      <button
        type="button"
        className={DTS_GHOST_BUTTON_CLASS}
        style={DTS_BUTTON_STYLE}
        onClick={() => discount.setShowDiscountInput(true)}
      >
        Heb je een kortingscode?
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <input
          aria-label="Kortingscode"
          className={`${DTS_INPUT_CLASS} min-w-0 flex-1`}
          placeholder="Kortingscode"
          value={discount.discountCode}
          onChange={(event) => discount.setDiscountCode(event.target.value.toUpperCase())}
        />
        <button
          type="button"
          className={`${DTS_SECONDARY_PILL_CLASS} shrink-0 cursor-pointer rounded-2xl bg-transparent disabled:opacity-45`}
          style={DTS_BUTTON_STYLE}
          disabled={discount.isValidating || !discount.discountCode.trim()}
          onClick={() => discount.handleApplyDiscount()}
        >
          {discount.isValidating ? 'Bezig...' : 'Pas toe'}
        </button>
      </div>
      <FieldError message={discount.discountError} />
      {discount.discountMessage && (
        <span style={{ fontSize: DTS_FONT_SIZES.helper, color: DTS_COLORS.goldDark }}>
          {discount.discountMessage}
        </span>
      )}
    </div>
  );
}

function ContinueButton({ continuation }: DemoTravelsSummaryProps) {
  return (
    <div className="flex flex-col gap-2">
      <PrimaryBlockButton disabled={!continuation.canContinue} onClick={continuation.onContinue}>
        Verder naar gegevens
      </PrimaryBlockButton>
      {continuation.hint && (
        <p
          className="m-0 text-center"
          style={{ fontSize: DTS_FONT_SIZES.helper, color: DTS_COLORS.muted }}
        >
          {continuation.hint}
        </p>
      )}
    </div>
  );
}

// "Uw selectie" sidebar: trip dates, the chosen persons/rooms/extras and the
// price breakdown; on step 1 also the deposit choice, discount code and the
// continue button.
export default function DemoTravelsSummary(props: DemoTravelsSummaryProps) {
  const isSelectionStep = props.bookingStep === 1;
  return (
    <DemoTravelsCard labelledBy="dts-summary" spacing="gap-4" elevation="medium">
      <DemoTravelsCardTitle id="dts-summary">Uw selectie</DemoTravelsCardTitle>
      <div style={{ fontSize: DTS_FONT_SIZES.body, fontWeight: 500 }}>{props.trip.tripName}</div>
      <SummaryGroup title="Reisdata" rows={tripRows(props)} />
      <SummaryGroup title="Personen" rows={personRows(props)} />
      <SummaryGroup title="Kamers" rows={roomRows(props)} />
      <SummaryGroup title="Extra's" rows={extraRows(props)} />
      <PricingRows {...props} />
      {isSelectionStep && <DepositChoice {...props} />}
      {isSelectionStep && props.discount && <DiscountField discount={props.discount} />}
      {isSelectionStep && <ContinueButton {...props} />}
    </DemoTravelsCard>
  );
}
