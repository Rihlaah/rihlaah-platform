'use client';

import { useDiscountValidation } from '@/hooks/useDiscountValidation';

import { DT_COLORS } from './DemoTravelTheme';
import { CheckLine, formatEuro, ToggleSwitch } from './DemoTravelUi';

import type { PersonConfig } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';
import type { EventType } from '@/hooks/useBookingAnalytics';

import {
  buildUniqueExtrasMap,
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

export interface DemoTravelSummaryProps {
  tripName: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  personsConfig: PersonConfig[] | string | null;
  travelers: Record<string, number>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  depositEnabled: boolean;
  depositPercentage: number | null;
  totalTravelers: number;
  totalSelectedSpots: number;
  bookingStep: 1 | 2;
  setBookingStep: (step: 1 | 2) => void;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (value: 'full' | 'deposit') => void;
  tripId: string;
  organizationId: string;
  discountCodeId: string | null;
  discountAmount: number;
  setDiscountCodeId: (id: string | null) => void;
  setDiscountAmount: (amount: number) => void;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

function parseActivePersons(personsConfig: PersonConfig[] | string | null): PersonConfig[] {
  if (!personsConfig) {
    return [{ name: 'Volwassenen' }, { name: 'Kinderen' }, { name: "Baby's" }];
  }
  let parsed: unknown = personsConfig;
  if (typeof personsConfig === 'string') {
    try {
      parsed = JSON.parse(personsConfig);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return (parsed as PersonConfig[])
    .filter((person) => person.active !== false)
    .sort((personA, personB) => {
      const orderA = personA.sortOrder ?? personA.order ?? 999;
      const orderB = personB.sortOrder ?? personB.order ?? 999;
      return orderA - orderB;
    });
}

// Price-list row (spec: sub-items in the "Uw selectie" panel render at
// 18px / weight 500 -- e.g. day count / dates).
function SummaryRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div
      className="flex items-center justify-between text-[18px] font-medium"
      style={{ color: DT_COLORS.dark }}
    >
      <span className="opacity-70">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function SummaryGroup({
  title,
  large = false,
  children,
}: {
  title: string;
  large?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-5">
      <div
        className={large ? 'mb-2 text-[24px] font-bold' : 'mb-2 text-sm font-bold'}
        style={{ color: DT_COLORS.dark }}
      >
        {title}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

// The "Vertrekdatum" sub-heading inside this panel is deliberately bolder +
// smaller than the outer "1. Vertrekdatum" section heading: 24px / weight 700
// vs. the outer heading's 20px / weight 500 (spec §1).
function TripDatesGroup(props: DemoTravelSummaryProps) {
  return (
    <SummaryGroup title="Vertrekdatum" large>
      <SummaryRow label="Aantal dagen:" value={props.durationDays} />
      <SummaryRow label="Heenreis:" value={props.startDate ?? '-'} />
      <SummaryRow label="Terugreis:" value={props.endDate ?? '-'} />
    </SummaryGroup>
  );
}

function PersonsGroup(props: DemoTravelSummaryProps) {
  const persons = parseActivePersons(props.personsConfig);
  if (persons.length === 0) {
    return null;
  }
  return (
    <SummaryGroup title="Personen">
      {persons.map((person) => (
        <SummaryRow
          key={person.name}
          label={`${person.name}:`}
          value={props.travelers[person.name] || 0}
        />
      ))}
    </SummaryGroup>
  );
}

function RoomsGroup(props: DemoTravelSummaryProps) {
  if (props.roomtypes.length === 0) {
    return null;
  }
  return (
    <SummaryGroup title="Kamers">
      {props.roomtypes.map((room) => (
        <SummaryRow
          key={room.id}
          label={room.room_type || 'Kamer'}
          value={props.selectedRooms[room.id] || 0}
        />
      ))}
    </SummaryGroup>
  );
}

function ExtrasGroup(props: DemoTravelSummaryProps) {
  const uniqueExtras = buildUniqueExtrasMap(props.extras);
  if (uniqueExtras.length === 0) {
    return null;
  }
  return (
    <SummaryGroup title="Extra's">
      {uniqueExtras.map(({ extra, originalIndex }) => {
        const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
        return (
          <SummaryRow
            key={extraKey}
            label={extra.name || 'Extra'}
            value={props.selectedExtras[extraKey] || 0}
          />
        );
      })}
    </SummaryGroup>
  );
}

function TotalsBox({
  subTotal,
  discountAmount,
  depositRow,
}: {
  subTotal: number;
  discountAmount: number;
  depositRow: { label: string; amount: number } | null;
}) {
  const total = subTotal - discountAmount;
  return (
    <div className="mt-5 rounded-xl p-4" style={{ backgroundColor: DT_COLORS.cream }}>
      <div className="flex justify-between text-sm" style={{ color: DT_COLORS.dark }}>
        <span className="font-bold">Subtotaal</span>
        <span>€ {formatEuro(subTotal)}</span>
      </div>
      <div className="mt-1 flex justify-between text-sm" style={{ color: DT_COLORS.dark }}>
        <span className="font-bold">Korting</span>
        <span>- € {formatEuro(discountAmount)}</span>
      </div>
      <div
        className="mt-2 flex justify-between border-t pt-2 text-base font-bold"
        style={{ color: DT_COLORS.dark, borderColor: DT_COLORS.goldLight }}
      >
        <span>Totaal</span>
        <span>€ {formatEuro(total)}</span>
      </div>
      {depositRow && (
        <div className="mt-1 flex justify-between text-sm" style={{ color: DT_COLORS.dark }}>
          <span>{depositRow.label}</span>
          <span>€ {formatEuro(depositRow.amount)}</span>
        </div>
      )}
    </div>
  );
}

function handlePaymentRegulationChange(
  props: DemoTravelSummaryProps,
  method: 'full' | 'deposit',
): void {
  props.setPaymentRegulation(method);
  if (props.trackEvent) {
    props.trackEvent('interaction_payment_schedule', { method }).catch(() => {});
  }
}

function PaymentRegulationToggles(props: DemoTravelSummaryProps) {
  if (!props.depositEnabled || !props.depositPercentage) {
    return null;
  }
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm" style={{ color: DT_COLORS.dark }}>
          Aanbetaling ({props.depositPercentage}%)
        </span>
        <ToggleSwitch
          checked={props.paymentRegulation === 'deposit'}
          onChange={(checked) => handlePaymentRegulationChange(props, checked ? 'deposit' : 'full')}
          label={`Aanbetaling (${props.depositPercentage}%)`}
        />
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm" style={{ color: DT_COLORS.dark }}>
          Volledig betalen
        </span>
        <ToggleSwitch
          checked={props.paymentRegulation === 'full'}
          onChange={(checked) => handlePaymentRegulationChange(props, checked ? 'full' : 'deposit')}
          label="Volledig betalen"
        />
      </div>
    </div>
  );
}

function DiscountCodeField({ discount }: { discount: ReturnType<typeof useDiscountValidation> }) {
  if (!discount.showDiscountInput) {
    return (
      <button
        type="button"
        onClick={() => discount.setShowDiscountInput(true)}
        className="mt-4 text-xs underline underline-offset-2 opacity-70 transition-opacity hover:opacity-100"
        style={{ color: DT_COLORS.dark }}
      >
        Heb je een kortingscode?
      </button>
    );
  }
  return (
    <div className="mt-4">
      <div className="flex gap-2">
        <input
          type="text"
          value={discount.discountCode}
          onChange={(event) => discount.setDiscountCode(event.target.value)}
          placeholder="Kortingscode"
          className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
          style={{ borderColor: DT_COLORS.goldLight, color: DT_COLORS.dark }}
        />
        <button
          type="button"
          onClick={() => discount.handleApplyDiscount()}
          disabled={discount.isValidating}
          className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: DT_COLORS.gold }}
        >
          {discount.isValidating ? 'Bezig...' : 'Toepassen'}
        </button>
      </div>
      {discount.discountMessage && (
        <p className="mt-2 text-xs" style={{ color: DT_COLORS.gold }}>
          {discount.discountMessage}
        </p>
      )}
      {discount.discountError && (
        <p className="mt-2 text-xs text-red-500">{discount.discountError}</p>
      )}
    </div>
  );
}

function useBookNowHandler(props: DemoTravelSummaryProps, isIncomplete: boolean) {
  return () => {
    if (props.bookingStep !== 1 || isIncomplete) {
      return;
    }
    if (props.trackEvent) {
      props
        .trackEvent('step_1_completed', {
          totalTravelers: props.totalTravelers,
          totalSelectedSpots: props.totalSelectedSpots,
        })
        .catch(() => {});
    }
    props.setBookingStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

function BookNowButton(props: DemoTravelSummaryProps) {
  const isIncomplete =
    props.totalTravelers === 0 || props.totalSelectedSpots !== props.totalTravelers;
  const disabled = props.isSoldOut || isIncomplete;
  const handleClick = useBookNowHandler(props, isIncomplete);

  if (props.bookingStep !== 1) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      className={`mt-5 w-full rounded-full py-3 text-sm font-bold text-white transition-transform active:scale-[0.98] ${
        disabled ? 'cursor-not-allowed opacity-50' : ''
      }`}
      style={{ backgroundColor: DT_COLORS.gold }}
    >
      {props.isSoldOut ? 'Uitverkocht' : 'Boek nu'}
    </button>
  );
}

function buildDepositRow(
  props: DemoTravelSummaryProps,
  subTotal: number,
): { label: string; amount: number } | null {
  const showDeposit =
    props.paymentRegulation === 'deposit' && props.depositEnabled && !!props.depositPercentage;
  if (!showDeposit) {
    return null;
  }
  return {
    label: `Aanbetaling (${props.depositPercentage}%)`,
    amount: (subTotal - props.discountAmount) * ((props.depositPercentage as number) / 100),
  };
}

export default function DemoTravelSummary(props: DemoTravelSummaryProps) {
  const { subTotal } = calculateBookingPrices({
    selectedRooms: props.selectedRooms,
    selectedExtras: props.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
  });
  const discount = useDiscountValidation({
    organizationId: props.organizationId,
    tripId: props.tripId,
    subTotal,
    paxCount: props.totalTravelers,
    discountCodeId: props.discountCodeId,
    setDiscountCodeId: props.setDiscountCodeId,
    setDiscountAmount: props.setDiscountAmount,
  });
  const depositRow = buildDepositRow(props, subTotal);

  return (
    <aside className="rounded-2xl bg-white p-6 shadow-sm lg:sticky lg:top-6">
      {/* h2 global token, unmodified by any widget override on the real site:
          50px / weight 400 / line-height 1.1 / letter-spacing -0.05em,
          scaling down at the 1024px/767px breakpoints (spec §1). */}
      <h2
        className="border-b border-dashed pb-3 text-[35px] leading-[1.1] font-normal tracking-[-0.05em] sm:text-[40px] lg:text-[50px]"
        style={{ color: DT_COLORS.dark, borderColor: DT_COLORS.goldLight }}
      >
        Uw selectie
      </h2>
      <p className="mt-3 text-sm font-medium" style={{ color: DT_COLORS.dark }}>
        {props.tripName}
      </p>
      <TripDatesGroup {...props} />
      <PersonsGroup {...props} />
      <RoomsGroup {...props} />
      <ExtrasGroup {...props} />
      <TotalsBox
        subTotal={subTotal}
        discountAmount={props.discountAmount}
        depositRow={depositRow}
      />
      <PaymentRegulationToggles {...props} />
      <DiscountCodeField discount={discount} />
      <BookNowButton {...props} />
      <div className="mt-5 space-y-2">
        <CheckLine text="Betaal contant of online" />
        <CheckLine text="Aangesloten bij ministerie van hadj" />
      </div>
    </aside>
  );
}
