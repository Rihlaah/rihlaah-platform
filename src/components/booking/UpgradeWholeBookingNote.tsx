'use client';

import { useTranslations } from 'next-intl';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

interface UpgradeWholeBookingNoteProps {
  extra: { category?: string | null };
  className?: string;
  style?: React.CSSProperties;
}

/** Card #811: a hotel upgrade is for everyone with a bed in the booking, never for some. */
export default function UpgradeWholeBookingNote({
  extra,
  className,
  style,
}: UpgradeWholeBookingNoteProps) {
  const translate = useTranslations('public.booking.extras');
  if (!isUpgradeExtra(extra)) {
    return null;
  }
  return (
    <p className={className ?? 'text-sm'} style={style}>
      {translate('upgradeWholeBooking')}
    </p>
  );
}
