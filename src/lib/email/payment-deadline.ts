export type PaymentDeadlineUnit = 'dagen' | 'uur' | 'weken';

const SINGULAR_LABEL: Record<PaymentDeadlineUnit, string> = {
  dagen: 'dag',
  uur: 'uur',
  weken: 'week',
};

export const MAX_DEADLINE_AMOUNT: Record<PaymentDeadlineUnit, number> = {
  dagen: 90,
  uur: 168,
  weken: 12,
};

/** Dutch term text such as "1 dag", "5 dagen", "1 uur", "1 week", "3 weken". No unit conversion. */
export function formatPaymentDeadline(amount: number, unit: PaymentDeadlineUnit): string {
  return amount === 1 ? `1 ${SINGULAR_LABEL[unit]}` : `${amount} ${unit}`;
}

/** Returns a Dutch error message for an invalid custom amount, or null when it is valid. */
export function validateCustomDeadlineAmount(
  rawAmount: string,
  unit: PaymentDeadlineUnit,
): string | null {
  const trimmed = rawAmount.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
    return 'Vul een geheel getal van minimaal 1 in.';
  }
  const maximum = MAX_DEADLINE_AMOUNT[unit];
  if (Number(trimmed) > maximum) {
    return `Kies maximaal ${maximum} ${unit}.`;
  }
  return null;
}
