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
        style={{ color: DT_COLORS.dark, borderColor: DT_COLORS.hairline }}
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
        {/* Global input token: creamPale bg, transparent border, 20px radius,
            gold border on focus (spec §3). */}
        <input
          type="text"
          value={discount.discountCode}
          onChange={(event) => discount.setDiscountCode(event.target.value)}
          placeholder="Kortingscode"
          className="w-full rounded-[20px] border border-transparent px-4 py-3 text-sm outline-none focus:border-[#D2B252]"
          style={{ backgroundColor: DT_COLORS.creamPale, color: DT_COLORS.dark }}
        />
        <button
          type="button"
          onClick={() => discount.handleApplyDiscount()}
          disabled={discount.isValidating}
          className="shrink-0 rounded-[15px] px-[25px] py-[15px] text-[16px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0"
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
  // The "Boek nu" submit button overrides the global button padding to a
  // uniform 17px on every side (spec §3), unlike the 15px/25px default.
  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      className={`mt-5 w-full rounded-[15px] p-[17px] text-[16px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5 sm:text-[18px] ${
        disabled ? 'cursor-not-allowed opacity-50 hover:translate-y-0' : ''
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

// h2 global token, unmodified by any widget override on the real site: 50px /
// weight 400 / line-height 1.1 / letter-spacing -0.05em, scaling down at the
// 1024px/767px breakpoints (spec §1), followed by the dashed pattern divider
// the real site draws with a repeating data-URI SVG background (spec §4).
function PanelHeading() {
  return (
    <>
      <h2
        className="text-[35px] leading-[1.1] font-normal tracking-[-0.05em] sm:text-[40px] lg:text-[50px]"
        style={{ color: DT_COLORS.dark }}
      >
        Uw selectie
      </h2>
      <div
        aria-hidden="true"
        className="my-4 h-[3px] w-full"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 30' fill='black' stroke='none'%3E%3Crect x='15' y='0' width='30' height='30'/%3E%3C/svg%3E\")",
          backgroundRepeat: 'repeat-x',
          backgroundSize: '24px 3px',
          opacity: 0.15,
        }}
      />
    </>
  );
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

  // "Uw selectie" panel container (spec §8.1): white, radius 20px,
  // box-shadow 4px 4px 93px 10px rgba(0,0,0,0.09), padding 30px -> 60px.
  return (
    <aside
      className="rounded-[20px] bg-white p-[30px] lg:sticky lg:top-6 lg:p-[60px]"
      style={{ boxShadow: '4px 4px 93px 10px rgba(0,0,0,0.09)' }}
    >
      <PanelHeading />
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
