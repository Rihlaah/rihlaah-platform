'use client';

import { buildPersonTypeLines, type PersonTypeLine } from '@/lib/services/booking/pricing';
import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';
import { formatBookingDateNumeric } from '@/lib/utils/booking-date-text';

import { CHH_COLORS, CHH_PANEL_SHADOW } from './CelebrityHolidaysHadjTheme';
import { CheckLine, formatEuro, formatRoomTypeName, GoldRadio } from './CelebrityHolidaysHadjUi';

import type { EventType } from '@/hooks/useBookingAnalytics';

import {
  buildUniqueExtrasMap,
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

export interface CelebrityHolidaysHadjSummaryProps {
  tripName: string;
  startDate: string | null;
  endDate: string | null;
  durationDays: number;
  personTypes: PersonTypeConfig[];
  travelers: Record<string, number>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  depositEnabled: boolean;
  depositPercentage: number | null;
  totalTravelers: number;
  totalBookedPlaces: number;
  totalSelectedSpots: number;
  bookingStep: 1 | 2;
  setBookingStep: (step: 1 | 2) => void;
  paymentRegulation: 'full' | 'deposit';
  setPaymentRegulation: (value: 'full' | 'deposit') => void;
  discountAmount: number;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

// Panel list row on the reference: 18px / 500 muted label AND value (card
// #209 -- the counts are not dark). Date rows sit on a 24px pitch; the
// person / room / extra rows carry 5px of vertical padding (28px pitch).
function SummaryRow({
  label,
  value,
  dense = false,
}: {
  label: string;
  value: string | number;
  dense?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between font-medium ${
        dense ? 'text-[18px] leading-[24px]' : 'py-[5px] text-[16px] leading-[18px] md:text-[18px]'
      }`}
      style={{ color: CHH_COLORS.muted }}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

// Group titles are the reference h3 token: 24px / 700 dark (card #210).
function SummaryGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <h3 className="text-[24px] leading-none font-bold" style={{ color: CHH_COLORS.dark }}>
        {title}
      </h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function TripDatesGroup(props: CelebrityHolidaysHadjSummaryProps) {
  return (
    <div className="mt-5">
      <h3 className="text-[24px] leading-[1.1] font-bold" style={{ color: CHH_COLORS.dark }}>
        Vertrekdatum
      </h3>
      <div className="mt-[21px] mb-7">
        <SummaryRow label="Aantal dagen:" value={props.durationDays} dense />
        <SummaryRow
          label="Heenreis:"
          value={formatBookingDateNumeric(props.startDate) || '-'}
          dense
        />
        <SummaryRow
          label="Terugreis:"
          value={formatBookingDateNumeric(props.endDate) || '-'}
          dense
        />
      </div>
    </div>
  );
}

function PersonsGroup(props: CelebrityHolidaysHadjSummaryProps) {
  const persons = activePersonTypes(props.personTypes);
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

function RoomsGroup(props: CelebrityHolidaysHadjSummaryProps) {
  if (props.roomtypes.length === 0) {
    return null;
  }
  return (
    <SummaryGroup title="Kamers">
      {props.roomtypes.map((room) => (
        <SummaryRow
          key={room.id}
          label={formatRoomTypeName(room.room_type, 'plain')}
          value={props.selectedRooms[room.id] || 0}
        />
      ))}
    </SummaryGroup>
  );
}

function ExtrasGroup(props: CelebrityHolidaysHadjSummaryProps) {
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

// Totals row on the reference (card #212): 24px / 700 muted label, 18px /
// 500 muted value written as "€0" / "- €0", 5px of vertical padding.
function TotalsRow({
  label,
  value,
  small = false,
}: {
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div
      className="flex items-center justify-between py-[5px] leading-[18px]"
      style={{ color: CHH_COLORS.muted }}
    >
      <span className={small ? 'text-[16px] font-medium md:text-[18px]' : 'text-[24px] font-bold'}>
        {label}
      </span>
      <span className="text-[16px] font-medium md:text-[18px]">{value}</span>
    </div>
  );
}

function handlePaymentRegulationChange(
  props: CelebrityHolidaysHadjSummaryProps,
  method: 'full' | 'deposit',
): void {
  props.setPaymentRegulation(method);
  if (props.trackEvent) {
    props.trackEvent('interaction_payment_schedule', { method }).catch(() => {});
  }
}

function PaymentOptionRow({
  label,
  checked,
  onSelect,
}: {
  label: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <div className="flex h-[23px] items-center justify-between">
      <span
        className="text-[16px] leading-[16px] md:text-[18px] md:leading-[18px]"
        style={{ color: CHH_COLORS.muted }}
      >
        {label}
      </span>
      <GoldRadio checked={checked} onChange={onSelect} label={label} />
    </div>
  );
}

// Deposit / full-payment choice inside the totals box, under a 2px grey
// rule, as two custom radio squares instead of toggles (card #212).
function PaymentRegulationOptions(props: CelebrityHolidaysHadjSummaryProps) {
  if (!props.depositEnabled || !props.depositPercentage) {
    return null;
  }
  return (
    <>
      <hr className="my-5 border-0 border-t-2" style={{ borderColor: CHH_COLORS.rule }} />
      <div className="space-y-3 py-[5px]">
        <PaymentOptionRow
          label={`Aanbetaling (${props.depositPercentage}%)`}
          checked={props.paymentRegulation === 'deposit'}
          onSelect={() => handlePaymentRegulationChange(props, 'deposit')}
        />
        <PaymentOptionRow
          label="Volledig betalen"
          checked={props.paymentRegulation === 'full'}
          onSelect={() => handlePaymentRegulationChange(props, 'full')}
        />
      </div>
    </>
  );
}

function useBookNowHandler(props: CelebrityHolidaysHadjSummaryProps, isIncomplete: boolean) {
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

// "Boek nu" is pinned to the bottom edge of the totals box on the reference:
// full box width, 57px tall, 15px radius (card #212).
function BookNowButton(props: CelebrityHolidaysHadjSummaryProps) {
  const isIncomplete =
    props.totalTravelers === 0 || props.totalSelectedSpots !== props.totalBookedPlaces;
  const disabled = props.isSoldOut || isIncomplete;
  const handleClick = useBookNowHandler(props, isIncomplete);

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      className={`absolute inset-x-0 bottom-0 h-[54px] rounded-[15px] text-[16px] font-medium tracking-[0.01em] text-white transition-transform duration-200 hover:-translate-y-0.5 md:h-[57px] md:text-[18px] ${
        disabled ? 'cursor-not-allowed opacity-50 hover:translate-y-0' : ''
      }`}
      style={{ backgroundColor: CHH_COLORS.gold }}
    >
      {props.isSoldOut ? 'Uitverkocht' : 'Boek nu'}
    </button>
  );
}

function buildDepositRow(
  props: CelebrityHolidaysHadjSummaryProps,
  total: number,
): { label: string; amount: number } | null {
  const showDeposit =
    props.paymentRegulation === 'deposit' && props.depositEnabled && !!props.depositPercentage;
  if (!showDeposit) {
    return null;
  }
  return {
    label: `Aanbetaling (${props.depositPercentage}%)`,
    amount: total * ((props.depositPercentage as number) / 100),
  };
}

// One muted line per discount-rule person type, directly under the Korting
// row (e.g. "Kind met bed: 1 × €125").
function PersonDiscountDetails({ lines }: { lines: PersonTypeLine[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <div className="space-y-0.5 pb-[5px]">
      {lines.map((line) => (
        <div
          key={line.label}
          className="text-right text-[14px] leading-[18px] font-medium"
          style={{ color: CHH_COLORS.muted }}
        >
          {line.label}: {line.quantity} × €{formatEuro(line.unitAmount)}
        </div>
      ))}
    </div>
  );
}

// Cream totals box (card #212): 20px radius, 40px padding with 80px at the
// bottom to make room for the pinned "Boek nu" button on step 1.
function TotalsBox(
  props: CelebrityHolidaysHadjSummaryProps & {
    subTotal: number;
    personDiscountLines: PersonTypeLine[];
  },
) {
  const total = props.subTotal - props.discountAmount;
  const depositRow = buildDepositRow(props, total);
  const showButton = props.bookingStep === 1;
  return (
    <div
      className={`relative mt-[30px] rounded-[20px] px-10 pt-10 ${showButton ? 'pb-20' : 'pb-10'}`}
      style={{ backgroundColor: CHH_COLORS.cream }}
    >
      <TotalsRow label="Subtotaal" value={`€${formatEuro(props.subTotal)}`} />
      <TotalsRow label="Korting" value={`- €${formatEuro(props.discountAmount)}`} />
      <PersonDiscountDetails lines={props.personDiscountLines} />
      <TotalsRow label="Totaal" value={`€${formatEuro(total)}`} />
      {depositRow && (
        <TotalsRow label={depositRow.label} value={`€${formatEuro(depositRow.amount)}`} small />
      )}
      <PaymentRegulationOptions {...props} />
      {showButton && <BookNowButton {...props} />}
    </div>
  );
}

// Elementor "rectangles" pattern divider: 1.1px tall black dashes on a
// 26.7px period, drawn through a mask -- a dashed rule, not dots (card #208).
// The SVG must carry preserveAspectRatio='none' (as Elementor's does): the
// 60x30 viewBox is painted into a 26.7x1.1px tile, and the default "meet"
// scaling shrinks each 30-wide dash to a ~1px dot. The tile repeats with
// `round` (Elementor's bg-round) so whole dashes fit the panel width.
const DASH_PATTERN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' preserveAspectRatio='none' overflow='visible' height='100%25' viewBox='0 0 60 30' fill='black' stroke='none'%3E%3Crect x='15' y='0' width='30' height='30'/%3E%3C/svg%3E\")";

// h2 global token, unmodified by any widget override on the real site: 50px /
// weight 400 / line-height 1.1 / letter-spacing -0.05em, scaling down at the
// 1024px/767px breakpoints (spec §1), followed by the dashed pattern divider.
function PanelHeading() {
  return (
    <>
      <h2
        className="text-[35px] leading-[1.1] font-normal tracking-[-0.05em] sm:text-[40px] lg:text-[50px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Uw selectie
      </h2>
      <div aria-hidden="true" className="mt-5 py-[2px]">
        <div
          className="h-[1.1px] w-full bg-black"
          style={{
            WebkitMaskImage: DASH_PATTERN,
            maskImage: DASH_PATTERN,
            WebkitMaskSize: '26.7px 100%',
            maskSize: '26.7px 100%',
            WebkitMaskRepeat: 'round',
            maskRepeat: 'round',
          }}
        />
      </div>
    </>
  );
}

export default function CelebrityHolidaysHadjSummary(props: CelebrityHolidaysHadjSummaryProps) {
  const { subTotal, discount: personsDiscountAmount } = calculateBookingPrices({
    selectedRooms: props.selectedRooms,
    selectedExtras: props.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
    travelers: props.travelers,
    personTypes: props.personTypes,
  });
  const personDiscountLines = buildPersonTypeLines(props.travelers, props.personTypes).filter(
    (line) => line.kind === 'discount',
  );

  // "Uw selectie" panel container (spec §8.1): white, radius 20px, 60px
  // padding, box-shadow 4px 4px 93px 10px rgba(0,0,0,0.09). The trip name
  // under the divider is 21px / 500 muted (card #208).
  return (
    <aside
      className="rounded-[20px] bg-white p-[30px] lg:p-[60px]"
      style={{ boxShadow: CHH_PANEL_SHADOW }}
    >
      <PanelHeading />
      <p
        className="mt-5 text-[21px] leading-[26px] font-medium"
        style={{ color: CHH_COLORS.muted }}
      >
        {props.tripName}
      </p>
      <TripDatesGroup {...props} />
      <PersonsGroup {...props} />
      <RoomsGroup {...props} />
      <ExtrasGroup {...props} />
      <TotalsBox
        {...props}
        subTotal={subTotal}
        discountAmount={personsDiscountAmount + props.discountAmount}
        personDiscountLines={personDiscountLines}
      />
      <div className="mt-5 space-y-2">
        <CheckLine text="Betaal contant of online" variant="muted" />
        <CheckLine text="Aangesloten bij ministerie van hadj" variant="muted" />
      </div>
    </aside>
  );
}
