import { formatNumber } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';

// Deposit shown in the "Betalen op kantoor" notice of the booking confirmation
// email. The precedence mirrors fetchDepositSettings in booking-create-service:
// the trip percentage wins over the organization default.

export interface OfficeDeposit {
  percentage: number;
  amount: number;
}

function isUsablePercentage(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function resolveDepositPercentage(params: {
  trip: number | null | undefined;
  organizationDefault: number | null | undefined;
}): number | null {
  const resolved = params.trip ?? params.organizationDefault;
  return isUsablePercentage(resolved) ? resolved : null;
}

export function formatDepositPercentage(percentage: number, locale: EnabledLocale = 'nl'): string {
  const formatted = formatNumber(percentage, locale, { maximumFractionDigits: 2 });
  return `${formatted}%`;
}

function roundToCents(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function calculateOfficeDeposit(params: {
  totalAmount: number;
  percentage: number | null;
}): OfficeDeposit | null {
  if (!isUsablePercentage(params.percentage)) {
    return null;
  }
  return {
    percentage: params.percentage,
    amount: roundToCents(params.totalAmount * (params.percentage / 100)),
  };
}
