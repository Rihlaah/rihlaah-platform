'use client';

// Demo Travel checkout template: the navy "Uw selectie" panel of the demotravel.nl checkout.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { buildExtraSelectionKey } from '@/lib/utils/booking-extra-key';
import { formatDateDutch } from '@/lib/utils/date-utils';
import { roomQuantityLabel } from '@/lib/utils/demo-travel-checkout-display';
// Exported, non-JSX room-name helper; see DemoTravelsSelectionSections.tsx.
import { formatRoomTypeName } from '@/components/booking/templates/CelebrityHolidaysHadjUi';

import { Icon } from './DemoTravelsIcons';
import { formatEuro } from './DemoTravelsUi';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

import {
  buildUniqueExtrasMap,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

type PaymentRegulation = 'full' | 'deposit';
export type SummaryVariant = 'page' | 'sheet';

export interface DemoTravelsSummaryProps {
  variant: SummaryVariant;
  trip: { tripName: string; startDate: string; endDate: string; durationDays: number };
  selection: {
    personTypes: PersonTypeConfig[];
    travelers: Record<string, number>;
    roomtypes: RoomTypeItem[];
    selectedRooms: Record<string, number>;
    extras: ExtraItem[];
    selectedExtras: Record<string, number>;
  };
  // discountTotal = person-type discounts + the applied promo code. `isPriced` is false until the
  // persons and rooms add up; then the panel asks for a selection instead of showing zeros.
  pricing: { subTotal: number; discountTotal: number; total: number; isPriced: boolean };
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
  onEdit: () => void;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

type SummaryRow = [label: string, value: string];

function SummaryGroup(props: { title: string; rows: SummaryRow[]; onEdit?: () => void }) {
  if (props.rows.length === 0) {
    return null;
  }
  return (
    <section className="summary-group">
      {props.onEdit ? (
        <div className="summary-group__head">
          <h3 className="summary-group__title">{props.title}</h3>
          <button
            className="btn-text btn-text--sm summary__edit"
            type="button"
            onClick={props.onEdit}
          >
            Wijzig
          </button>
        </div>
      ) : (
        <h3 className="summary-group__title">{props.title}</h3>
      )}
      <dl className="summary-list">
        {props.rows.map(([label, value]) => (
          <div key={label + value} className="summary-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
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
    .map((room) => [
      formatRoomTypeName(room.room_type),
      roomQuantityLabel(selection.selectedRooms[room.id]),
    ]);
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

type PriceRowEmphasis = 'total' | 'discount' | 'strong';

function PriceRow(props: { label: string; value: string; emphasis?: PriceRowEmphasis }) {
  if (props.emphasis === 'total') {
    return (
      <div className="summary-total">
        <dt>{props.label}</dt>
        <dd>{props.value}</dd>
      </div>
    );
  }
  const className = {
    discount: 'summary-row summary-row--discount',
    strong: 'summary-row summary-row--strong step2-only',
    none: 'summary-row',
  }[props.emphasis ?? 'none'];
  return (
    <div className={className}>
      <dt>{props.label}</dt>
      <dd>{props.value}</dd>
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

function PricedRows({ pricing, payment, bookingStep }: DemoTravelsSummaryProps) {
  const depositAmount = resolveDepositAmount(payment, pricing.total);
  return (
    <dl className="summary-price__rows">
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
        <PriceRow label="Nu te betalen:" value={formatEuro(depositAmount)} emphasis="strong" />
      )}
    </dl>
  );
}

function PriceBlock(props: DemoTravelsSummaryProps) {
  return (
    <div
      className="summary-price"
      data-quote={props.pricing.isPriced ? 'ready' : 'idle'}
      aria-live="polite"
    >
      {props.pricing.isPriced ? (
        <PricedRows {...props} />
      ) : (
        <p className="summary-price__hint">Kies personen en kamers om de prijs te zien.</p>
      )}
    </div>
  );
}

function DepositOption(
  props: DemoTravelsSummaryProps & { value: PaymentRegulation; label: string },
) {
  const { payment, variant } = props;
  const name = variant === 'page' ? 'paymentRegulation' : 'paymentRegulation-sheet';
  return (
    <label className="choice choice--compact">
      <input
        className="choice__input"
        type="radio"
        name={name}
        value={props.value}
        checked={payment.paymentRegulation === props.value}
        onChange={() => {
          payment.setPaymentRegulation(props.value);
          props.trackEvent('interaction_payment_schedule', { method: props.value }).catch(() => {});
        }}
      />
      <span className="choice__body">
        <span className="choice__title">{props.label}</span>
      </span>
      <span className="choice__check">
        <Icon name="check" />
      </span>
    </label>
  );
}

function DepositChoice(props: DemoTravelsSummaryProps) {
  if (!props.payment.depositEnabled || !props.payment.depositPercentage) {
    return null;
  }
  return (
    <fieldset className="deposit step1-only">
      <legend className="visually-hidden">Aanbetaling</legend>
      <DepositOption
        {...props}
        value="deposit"
        label={`Aanbetaling (${props.payment.depositPercentage}%)`}
      />
      <DepositOption {...props} value="full" label="Volledig betalen" />
    </fieldset>
  );
}

function DiscountFeedback({ id, discount }: { id: string; discount: DiscountValidationState }) {
  const feedback = discount.discountError || discount.discountMessage;
  if (!feedback) {
    return null;
  }
  return (
    <p className="field__message discount__message" id={id}>
      <Icon name={discount.discountError ? 'alert' : 'check'} />
      <span>{feedback}</span>
    </p>
  );
}

function DiscountField({
  variant,
  discount,
}: {
  variant: SummaryVariant;
  discount: DiscountValidationState;
}) {
  const errorId = `discount-error-${variant}`;
  const hasFeedback = !!(discount.discountError || discount.discountMessage);
  return (
    <div
      className={discount.showDiscountInput ? 'discount step1-only is-open' : 'discount step1-only'}
    >
      <button
        className="btn-text discount__toggle"
        type="button"
        aria-expanded={discount.showDiscountInput}
        onClick={() => discount.setShowDiscountInput(true)}
      >
        <Icon name="plus" />
        <span>Heb je een kortingscode?</span>
      </button>
      <div className="discount__form">
        <div className="field-group">
          <label className={discount.discountError ? 'field field--error' : 'field'}>
            <span className="field__label">Kortingscode</span>
            <input
              className="field__input"
              type="text"
              autoComplete="off"
              value={discount.discountCode}
              aria-invalid={discount.discountError ? true : undefined}
              aria-describedby={hasFeedback ? errorId : undefined}
              onChange={(event) => discount.setDiscountCode(event.target.value.toUpperCase())}
            />
          </label>
        </div>
        <button
          className="btn btn--secondary"
          type="button"
          disabled={discount.isValidating || !discount.discountCode.trim()}
          onClick={() => discount.handleApplyDiscount()}
        >
          {discount.isValidating ? 'Bezig...' : 'Pas toe'}
        </button>
        <DiscountFeedback id={errorId} discount={discount} />
      </div>
    </div>
  );
}

function ContinueAction({ continuation }: DemoTravelsSummaryProps) {
  return (
    <div className="summary__actions step1-only">
      <button
        className="btn btn--primary btn--lg btn--block"
        type="button"
        disabled={!continuation.canContinue}
        onClick={continuation.onContinue}
      >
        Verder naar gegevens
      </button>
      {continuation.hint && <p className="summary__hint">{continuation.hint}</p>}
    </div>
  );
}

function SummaryContent(props: DemoTravelsSummaryProps) {
  return (
    <>
      <div className="summary__head">
        <h2 className="summary__title h3">Uw selectie</h2>
        <p className="summary__trip">{props.trip.tripName}</p>
      </div>
      <div className="summary__body">
        <SummaryGroup title="Reisdata" rows={tripRows(props)} />
        <SummaryGroup title="Personen" rows={personRows(props)} onEdit={props.onEdit} />
        <SummaryGroup title="Kamers" rows={roomRows(props)} onEdit={props.onEdit} />
        <SummaryGroup title="Extra's" rows={extraRows(props)} onEdit={props.onEdit} />
        <PriceBlock {...props} />
        <DepositChoice {...props} />
        {props.discount && <DiscountField variant={props.variant} discount={props.discount} />}
      </div>
      {props.bookingStep === 1 && <ContinueAction {...props} />}
    </>
  );
}

// "Uw selectie": what the visitor picked and what it costs. A navy panel in both themes.
export default function DemoTravelsSummary(props: DemoTravelsSummaryProps) {
  if (props.variant === 'sheet') {
    return (
      <div className="summary panel summary--sheet">
        <SummaryContent {...props} />
      </div>
    );
  }
  return (
    <div className="checkout__summary">
      <aside className="summary panel" aria-label="Uw selectie">
        <SummaryContent {...props} />
      </aside>
    </div>
  );
}
