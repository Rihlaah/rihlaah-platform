'use client';

import { useTranslations } from 'next-intl';

import { isBookableExtra, isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

import type { UpgradeExtraFields } from '@/lib/booking-settings/booking-categories';

/** Whether an organisation extra can be booked (card #801). */
export function ExtraTemplateBadge(props: { extra: UpgradeExtraFields; show?: boolean }) {
  const { extra, show = true } = props;
  const translate = useTranslations('trips.upgradeHotel');
  if (!show) {
    return null;
  }
  const bookable = isBookableExtra(extra);
  return (
    <span
      className={`ms-2 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
        bookable ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
      }`}
    >
      {translate(bookable ? 'bookable' : 'notBookable')}
    </span>
  );
}

/** Explains the template when the organisation has a Hotel-upgrade extra. */
export function ExtraTemplateHint({ extras }: { extras: UpgradeExtraFields[] }) {
  const translate = useTranslations('trips.upgradeHotel');
  return extras.some(isUpgradeExtra) ? (
    <p className="mt-2 text-sm text-gray-600">{translate('templateHint')}</p>
  ) : null;
}

/** Card #812: a hotel upgrade is charged to everyone with a bed, whoever the booking gives it to. */
export function UpgradeWholeBookingHint({ extra }: { extra: UpgradeExtraFields }) {
  const translate = useTranslations('trips.upgradeHotel');
  return isUpgradeExtra(extra) ? (
    <p data-testid="upgrade-whole-booking-hint" className="mt-1 max-w-xs text-xs text-gray-600">
      {translate('wholeBooking')}
    </p>
  ) : null;
}
