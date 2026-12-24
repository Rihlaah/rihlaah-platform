'use client';

import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';

import {
  CHH_CHECKOUT_CARD_CLASS,
  CHH_CHECKOUT_CARD_SHADOW,
  CHH_COLORS,
} from './CelebrityHolidaysHadjTheme';
import { formatRoomTypeName } from './CelebrityHolidaysHadjUi';

import {
  buildUniqueExtrasMap,
  calculateBookingPrices,
  type ExtraItem,
  type RoomTypeItem,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

export interface CelebrityHolidaysHadjOrderPanelProps {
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

// Exported for CelebrityHolidaysHadjCancelOrderSummary.tsx (card #270), which prints
// amounts with the same Dutch WooCommerce-style formatting.
export function formatWooPrice(amount: number): string {
  const digits = new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `€\u00a0${digits}`;
}

function isDeposit(props: CelebrityHolidaysHadjOrderPanelProps): boolean {
  return props.paymentRegulation === 'deposit' && props.depositEnabled && !!props.depositPercentage;
}

function personRows(props: CelebrityHolidaysHadjOrderPanelProps): OrderRow[] {
  return activePersonTypes(props.personTypes)
    .filter((person) => (props.travelers[person.name] || 0) > 0)
    .map((person) => ({ label: `${person.name}:`, value: String(props.travelers[person.name]) }));
}

function roomRows(props: CelebrityHolidaysHadjOrderPanelProps): OrderRow[] {
  return props.roomtypes
    .filter((room) => (props.selectedRooms[room.id] || 0) > 0)
    .map((room) => ({
      label: `${formatRoomTypeName(room.room_type, 'plain')}:`,
      value: String(props.selectedRooms[room.id]),
    }));
}

function extraRows(props: CelebrityHolidaysHadjOrderPanelProps): OrderRow[] {
  return buildUniqueExtrasMap(props.extras)
    .map(({ extra, originalIndex }) => {
      const key = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`;
      return { label: `${extra.name || 'Extra'}:`, value: String(props.selectedExtras[key] || 0) };
    })
    .filter((row) => row.value !== '0');
}

// Deposit split of the (discounted) total: the fraction due now and the rest.
function splitDeposit(props: CelebrityHolidaysHadjOrderPanelProps, total: number) {
  const depositAmount = total * ((props.depositPercentage as number) / 100);
  return { depositAmount, remainingAmount: total - depositAmount };
}

// What is charged now: the deposit share of the discounted total, or all of
// it when paying in full.
function amountDueNow(props: CelebrityHolidaysHadjOrderPanelProps, total: number): number {
  return isDeposit(props) ? splitDeposit(props, total).depositAmount : total;
}

// The reference prints the full price as "Totaal te betalen" and, for a
// deposit, adds the deposit and the remaining amount as two plain rows
// (card #228).
function depositRows(props: CelebrityHolidaysHadjOrderPanelProps, total: number): OrderRow[] {
  if (!isDeposit(props)) {
    return [];
  }
  const { depositAmount, remainingAmount } = splitDeposit(props, total);
  return [
    { label: `Aanbetaling ${props.depositPercentage}%:`, value: formatRowAmount(depositAmount) },
    { label: 'Resterend bedrag:', value: formatRowAmount(remainingAmount) },
  ];
}

function paymentRows(props: CelebrityHolidaysHadjOrderPanelProps, total: number): OrderRow[] {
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

// The reference lists the discount as one "Korting:" row after the extras --
// the person-type discount (e.g. "Kind met bed") plus the promo code --
// printing a whole amount without decimals ("€125"). It is the only place
// the discount shows; the cream box below holds the amount due (card #241).
function formatDiscountRowAmount(amount: number): string {
  return Number.isInteger(amount) ? `€${amount}` : formatRowAmount(amount);
}

function discountRows(discountTotal: number): OrderRow[] {
  if (discountTotal <= 0) {
    return [];
  }
  return [{ label: 'Korting:', value: formatDiscountRowAmount(discountTotal) }];
}

interface OrderAmounts {
  discountTotal: number;
  total: number;
}

function buildRows(props: CelebrityHolidaysHadjOrderPanelProps, amounts: OrderAmounts): OrderRow[] {
  const travelerCount = Object.values(props.travelers).reduce((sum, count) => sum + count, 0);
  return [
    ...personRows(props),
    { label: 'Aantal reizigers:', value: String(travelerCount) },
    ...roomRows(props),
    ...extraRows(props),
    ...discountRows(amounts.discountTotal),
    ...paymentRows(props, amounts.total),
  ];
}

// dt/dd rows of the reference: 16px on a 22px pitch, 600 label, the counts
// 400 and the payment option / amount due 700, values right-aligned.
function OrderRowLine({ row }: { row: OrderRow }) {
  return (
    <div className="flex min-h-[22px] items-center justify-between gap-3 text-[16px] leading-[21px]">
      <span className="font-semibold" style={{ color: ROW_LABEL_COLOR }}>
        {row.label}
      </span>
      <span
        className={`shrink-0 ${row.bold ? 'font-bold' : 'font-normal'}`}
        style={{ color: ROW_VALUE_COLOR }}
      >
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
      style={{ color: CHH_COLORS.dark }}
    >
      <span>{label}</span>
      <span className="pr-3">{value}</span>
    </div>
  );
}

// Cream totals box: the reference prints the amount that is charged now --
// the deposit for a deposit booking, the whole discounted total otherwise --
// as both Subtotaal and Totaal. The discount is already listed in the
// "Korting:" row above, so the box carries no Korting line (card #241).
function TotalsBox({ amountDue }: { amountDue: number }) {
  return (
    <div
      className="mt-[30px] rounded-[20px] px-10 py-5"
      style={{ backgroundColor: CHH_COLORS.cream }}
    >
      <TotalsRow label="Subtotaal" value={formatWooPrice(amountDue)} tall />
      <TotalsRow label="Totaal" value={formatWooPrice(amountDue)} />
    </div>
  );
}

// "Je boeking" card of the reference checkout (card #225): the trip line
// with its "× 1" quantity, the dt/dd selection rows and the totals box.
export default function CelebrityHolidaysHadjOrderPanel(
  props: CelebrityHolidaysHadjOrderPanelProps,
) {
  const { subTotal: grossSubTotal, discount: personsDiscountAmount } = calculateBookingPrices({
    selectedRooms: props.selectedRooms,
    selectedExtras: props.selectedExtras,
    roomtypes: props.roomtypes,
    extras: props.extras,
    travelers: props.travelers,
    personTypes: props.personTypes,
  });
  // The promo code (props.discountAmount, validated in CelebrityHolidaysHadjBookingPage
  // against the subtotal net of the person-type discounts) joins them in the
  // single Korting row.
  const discountTotal = personsDiscountAmount + props.discountAmount;
  const total = grossSubTotal - discountTotal;

  return (
    <aside className={CHH_CHECKOUT_CARD_CLASS} style={{ boxShadow: CHH_CHECKOUT_CARD_SHADOW }}>
      <h2
        className="mb-[26px] text-[23px] leading-[1.1] font-bold tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Je boeking
      </h2>
      <p
        className="pt-[18px] pr-10 text-[16px] leading-[24px] tracking-[-0.36px]"
        style={{ color: CHH_COLORS.dark }}
      >
        {props.tripName}
        <span className="ml-2" style={{ color: QUANTITY_COLOR }}>
          ×&nbsp;1
        </span>
      </p>
      <div className="mt-7 pr-10 pb-[18px]">
        {buildRows(props, { discountTotal, total }).map((row) => (
          <OrderRowLine key={row.label} row={row} />
        ))}
      </div>
      <TotalsBox amountDue={amountDueNow(props, total)} />
    </aside>
  );
}
