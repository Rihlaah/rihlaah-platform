import { discountCodeDay, dutchToday } from '@/lib/helpers/discount-code-day';
import { formatDateNumericDutch } from '@/lib/utils/date-utils';

import type { DiscountCodeWithTrips } from '@/lib/types';

export interface DiscountStatusBadge {
  label: string;
  color: string;
}

export function buildDiscountStatusBadge(
  code: DiscountCodeWithTrips,
  now: Date,
): DiscountStatusBadge {
  // Whole Dutch days, as fn_apply_discount_code decides (card #681, bug 10).
  const today = dutchToday(now);
  const startsOn = discountCodeDay(code.starts_at);
  const expiresOn = discountCodeDay(code.expires_at);

  if (code.is_active === false) {
    return { label: 'Gedeactiveerd', color: 'bg-gray-200 text-gray-700' };
  }
  if (expiresOn && today > expiresOn) {
    return { label: 'Verlopen', color: 'bg-gray-100 text-gray-800' };
  }
  if (code.max_uses !== null && code.used_count >= code.max_uses) {
    return { label: 'Limiet bereikt', color: 'bg-red-100 text-red-800' };
  }
  if (startsOn && today < startsOn) {
    return { label: 'Ingepland', color: 'bg-blue-100 text-blue-800' };
  }
  return { label: 'Actief', color: 'bg-green-100 text-green-800' };
}

/** `dd-mm-yyyy`, or `-` when the code has no date. */
export function formatDiscountCodeDate(dateString: string | null): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumericDutch(dateString);
}
