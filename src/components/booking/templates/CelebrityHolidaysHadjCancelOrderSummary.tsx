import { formatWooPrice } from './CelebrityHolidaysHadjOrderPanel';
import { CHH_COLORS } from './CelebrityHolidaysHadjTheme';

export interface CelebrityHolidaysHadjCancelOrderSummaryProps {
  packageDescription: string;
  amountDue: number;
  paymentMethodLabel: string;
}

function SummaryHeaderRow() {
  return (
    <div
      className="flex items-baseline justify-between border-b pb-4 text-[16px] font-bold"
      style={{ color: CHH_COLORS.dark, borderColor: CHH_COLORS.hairline }}
    >
      <span>Aantal</span>
      <span>Totalen</span>
    </div>
  );
}

function LineItemRow({
  packageDescription,
  amountDue,
}: {
  packageDescription: string;
  amountDue: number;
}) {
  return (
    <div
      className="flex items-start justify-between border-b py-5 text-[16px] leading-[24px]"
      style={{ color: CHH_COLORS.dark, borderColor: CHH_COLORS.hairline }}
    >
      <span>
        {packageDescription}
        <span className="ml-2" style={{ color: CHH_COLORS.muted }}>
          ×&nbsp;1
        </span>
      </span>
      <span className="pl-4 whitespace-nowrap">{formatWooPrice(amountDue)}</span>
    </div>
  );
}

function TotalsRow({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-[14px] text-[16px] ${bold ? 'font-bold' : 'font-medium'}`}
      style={{ color: CHH_COLORS.dark }}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

// Left cream card of the booking-failed page (card #270 reference
// screenshot): "Aantal"/"Totalen" header, the trip line, then Subtotaal /
// Totaal / Betaalmethode rows. No shadow — contrasts with the white, shadowed
// payment card on the right.
export default function CelebrityHolidaysHadjCancelOrderSummary(
  props: CelebrityHolidaysHadjCancelOrderSummaryProps,
) {
  return (
    <aside
      className="rounded-[10px] p-5 md:px-10 md:py-9"
      style={{ backgroundColor: CHH_COLORS.creamPale }}
    >
      <SummaryHeaderRow />
      <LineItemRow packageDescription={props.packageDescription} amountDue={props.amountDue} />
      <TotalsRow label="Subtotaal:" value={formatWooPrice(props.amountDue)} />
      <TotalsRow label="Totaal:" value={formatWooPrice(props.amountDue)} bold />
      <TotalsRow label="Betaalmethode:" value={props.paymentMethodLabel} />
    </aside>
  );
}
