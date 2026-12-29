import { discountCodeDay, dutchToday } from '@/lib/helpers/discount-code-day';
import { dutchText } from '@/lib/i18n/dutch-text';
import { DEFAULT_ORGANIZATION_TIME_ZONE, formatDateNumeric } from '@/lib/utils/date-time';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { DiscountCodeWithTrips } from '@/lib/types';

export interface DiscountStatusBadge {
  label: string;
  color: string;
}

/** `translate` reads the `bookings.discounts` namespace; it defaults to the Dutch catalog. */
export function buildDiscountStatusBadge(
  code: DiscountCodeWithTrips,
  now: Date,
  translate: Translate = dutchText('bookings.discounts'),
): DiscountStatusBadge {
  // Whole Dutch days, as fn_apply_discount_code decides (card #681, bug 10).
  const today = dutchToday(now);
  const startsOn = discountCodeDay(code.starts_at);
  const expiresOn = discountCodeDay(code.expires_at);

  if (code.is_active === false) {
    return { label: translate('status.deactivated'), color: 'bg-gray-200 text-gray-700' };
  }
  if (expiresOn && today > expiresOn) {
    return { label: translate('status.expired'), color: 'bg-gray-100 text-gray-800' };
  }
  if (code.max_uses !== null && code.used_count >= code.max_uses) {
    return { label: translate('status.limitReached'), color: 'bg-red-100 text-red-800' };
  }
  if (startsOn && today < startsOn) {
    return { label: translate('status.scheduled'), color: 'bg-blue-100 text-blue-800' };
  }
  return { label: translate('status.active'), color: 'bg-green-100 text-green-800' };
}

/** `dd-mm-yyyy`, or `-` when the code has no date. */
export function formatDiscountCodeDate(
  dateString: string | null,
  locale: EnabledLocale = 'nl',
): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumeric(dateString, DEFAULT_ORGANIZATION_TIME_ZONE, locale);
}
