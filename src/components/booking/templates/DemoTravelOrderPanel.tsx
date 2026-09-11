'use client';

import { buildPersonTypeLines, type PersonTypeLine } from '@/lib/services/booking/pricing';
import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';

import { DT_CHECKOUT_CARD_CLASS, DT_CHECKOUT_CARD_SHADOW, DT_COLORS } from './DemoTravelTheme';
import { formatRoomTypeName } from './DemoTravelUi';

import {
  buildUniqueExtrasMap,
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

export interface DemoTravelOrderPanelProps {
  tripName: string;
  personTypes: PersonTypeConfig[];
  travelers: Record<string, number>;
  roomtypes: RoomTypeItem[];
  selectedRooms: Record<string, number>;
  extras: ExtraItem[];
  selectedExtras: Record<string, number>;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentRegulation: 'full' | 'deposit';
  discountAmount: number;
}

// WooCommerce's own colours on the reference order review: the dt/dd rows
// are #444 / #222 and the "× 1" quantity is #555.
const ROW_LABEL_COLOR = '#444444';
const ROW_VALUE_COLOR = '#222222';
const QUANTITY_COLOR = '#555555';

interface OrderRow {
  label: string;
  value: string;
  bold?: boolean;
}

// The reference prints the amount due as "€2675.00" in the rows and as
// "€ 2.675,00" (Dutch WooCommerce formatting) in the cream totals box.
function formatRowAmount(amount: number): string {
  return `€${amount.toFixed(2)}`;
}

function formatWooPrice(amount: number): string {
  const digits = new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `€\u00a0${digits}`;
}

function isDeposit(props: DemoTravelOrderPanelProps): boolean {
  return props.paymentRegulation === 'deposit' && props.depositEnabled && !!props.depositPercentage;
}

function personRows(props: DemoTravelOrderPanelProps): OrderRow[] {
  return activePersonTypes(props.personTypes)
    .filter((person) => (props.travelers[person.name] || 0) > 0)
    .map((person) => ({ label: `${person.name}:`, value: String(props.travelers[person.name]) }));
}

function roomRows(props: DemoTravelOrderPanelProps): OrderRow[] {
  return props.roomtypes
    .filter((room) => (props.selectedRooms[room.id] || 0) > 0)
    .map((room) => ({
      label: `${formatRoomTypeName(room.room_type, 'plain')}:`,
      value: String(props.selectedRooms[room.id]),
    }));
}

function extraRows(props: DemoTravelOrderPanelProps): OrderRow[] {
  return buildUniqueExtrasMap(props.extras)
    .map(({ extra, originalIndex }) => {
      const key = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
      return { label: `${extra.name || 'Extra'}:`, value: String(props.selectedExtras[key] || 0) };
    })
    .filter((row) => row.value !== '0');
}

// Deposit split of the (discounted) total: the fraction due now and the rest.
function splitDeposit(props: DemoTravelOrderPanelProps, total: number) {
  const depositAmount = total * ((props.depositPercentage as number) / 100);
  return { depositAmount, remainingAmount: total - depositAmount };
}

// The reference prints the full price as "Totaal te betalen" and, for a
// deposit, adds the deposit and the remaining amount as two plain rows
// (card #228).
function depositRows(props: DemoTravelOrderPanelProps, total: number): OrderRow[] {
  if (!isDeposit(props)) {
    return [];
  }
  const { depositAmount, remainingAmount } = splitDeposit(props, total);
  return [
    { label: `Aanbetaling ${props.depositPercentage}%:`, value: formatRowAmount(depositAmount) },
    { label: 'Resterend bedrag:', value: formatRowAmount(remainingAmount) },
  ];
}

function paymentRows(props: DemoTravelOrderPanelProps, total: number): OrderRow[] {
  const deposit = isDeposit(props);
  return [
    {
      label: 'Betaaloptie:',
      value: deposit ? `Aanbetaling (${props.depositPercentage}%)` : 'Volledig betalen',
      bold: true,
    },
    { label: 'Totaal te betalen:', value: formatRowAmount(total), bold: true },
    ...depositRows(props, total),
  ];
}

function buildRows(props: DemoTravelOrderPanelProps, total: number): OrderRow[] {
  const travelerCount = Object.values(props.travelers).reduce((sum, count) => sum + count, 0);
  return [
    ...personRows(props),
    { label: 'Aantal reizigers:', value: String(travelerCount) },
    ...roomRows(props),
    ...extraRows(props),
    ...paymentRows(props, total),
  ];
}

// dt/dd rows of the reference: 16px on a 22px pitch, 600 label, the counts
// 400 and the payment option / amount due 700, values right-aligned.
function OrderRowLine({ row }: { row: OrderRow }) {
  return (
    <div className="flex h-[22px] items-center justify-between text-[16px] leading-[21px]">
      <span className="font-semibold" style={{ color: ROW_LABEL_COLOR }}>
        {row.label}
      </span>
      <span className={row.bold ? 'font-bold' : 'font-normal'} style={{ color: ROW_VALUE_COLOR }}>
        {row.value}
      </span>
    </div>
  );
}

// Cream totals box of the reference (20px radius, 20px / 40px padding):
// 16px / 700 dark rows, "Subtotaal" 60px tall, "Totaal" 42px.
function TotalsRow({
  label,
  value,
  tall = false,
}: {
  label: string;
  value: string;
  tall?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between pt-[18px] text-[16px] leading-[24px] font-bold tracking-[-0.36px] ${
        tall ? 'pb-[18px]' : ''
      }`}
      style={{ color: DT_COLORS.dark }}
    >
      <span>{label}</span>
      <span className="pr-3">{value}</span>
    </div>
  );
}

// With a deposit the reference's totals box holds what is charged now, so
// both amounts are scaled by the deposit fraction (card #228).
function totalsBoxAmounts(
  props: DemoTravelOrderPanelProps,
  subTotal: number,
  kortingAmount: number,
) {
  if (!isDeposit(props)) {
    return { subTotal, discountAmount: kortingAmount };
  }
  const fraction = (props.depositPercentage as number) / 100;
  return { subTotal: subTotal * fraction, discountAmount: kortingAmount * fraction };
}

// One muted line per discount-rule person type, directly under the Korting
// row (e.g. "Kind met bed: 1 × € 125,00") -- same treatment as the "Uw
// selectie" panel's PersonDiscountDetails (DemoTravelSummary.tsx), reusing
// this panel's own DT_COLORS.muted token rather than restructuring it.
function PersonDiscountDetails({ lines }: { lines: PersonTypeLine[] }) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <div className="-mt-2 space-y-0.5 pb-1">
      {lines.map((line) => (
        <div
          key={line.label}
          className="text-right text-[14px] leading-[18px] font-medium"
          style={{ color: DT_COLORS.muted }}
        >
          {line.label}: {line.quantity} × {formatWooPrice(line.unitAmount)}
        </div>
      ))}
    </div>
  );
}

function TotalsBox({
  subTotal,
  discountAmount,
  personDiscountLines,
}: {
  subTotal: number;
  discountAmount: number;
  personDiscountLines: PersonTypeLine[];
}) {
  return (
    <div
      className="mt-[30px] rounded-[20px] px-10 py-5"
      style={{ backgroundColor: DT_COLORS.cream }}
    >
      <TotalsRow label="Subtotaal" value={formatWooPrice(subTotal)} tall />
      {discountAmount > 0 && (
        <TotalsRow label="Korting" value={`-${formatWooPrice(discountAmount)}`} tall />
      )}
      {discountAmount > 0 && <PersonDiscountDetails lines={personDiscountLines} />}
      <TotalsRow label="Totaal" value={formatWooPrice(subTotal - discountAmount)} />
    </div>
  );
}

// "Je boeking" card of the reference checkout (card #225): the trip line
// with its "× 1" quantity, the dt/dd selection rows and the totals box.
export default function DemoTravelOrderPanel(props: DemoTravelOrderPanelProps) {
  const { subTotal, discount: personsDiscountAmount } = calculateBookingPrices({
    selectedRooms: props.selectedRooms,
    selectedExtras: props.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
    travelers: props.travelers,
    personTypes: props.personTypes,
  });
  // Korting = person-type discounts (e.g. "Kind met bed") + the promo-code
  // discount already carried in props.discountAmount; Totaal is Subtotaal
  // minus that combined Korting -- mirrors BookingSummary.tsx / DemoTravelSummary.tsx.
  const kortingAmount = personsDiscountAmount + props.discountAmount;
  const total = subTotal - kortingAmount;
  const personDiscountLines = buildPersonTypeLines(props.travelers, props.personTypes).filter(
    (line) => line.kind === 'discount',
  );

  return (
    <aside className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
      <h2
        className="mb-[26px] text-[23px] leading-[1.1] font-bold tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
        style={{ color: DT_COLORS.dark }}
      >
        Je boeking
      </h2>
      <p
        className="pt-[18px] pr-10 text-[16px] leading-[24px] tracking-[-0.36px]"
        style={{ color: DT_COLORS.dark }}
      >
        {props.tripName}
        <span className="ml-2" style={{ color: QUANTITY_COLOR }}>
          ×&nbsp;1
        </span>
      </p>
      <div className="mt-7 pr-10 pb-[18px]">
        {buildRows(props, total).map((row) => (
          <OrderRowLine key={row.label} row={row} />
        ))}
      </div>
      <TotalsBox
        {...totalsBoxAmounts(props, subTotal, kortingAmount)}
        personDiscountLines={personDiscountLines}
      />
    </aside>
  );
}
