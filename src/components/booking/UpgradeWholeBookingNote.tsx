'use client';

import { useTranslations } from 'next-intl';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

interface UpgradeWholeBookingNoteProps {
  extra: { category?: string | null };
  className?: string;
  style?: React.CSSProperties;
}

function NoteText({ className, style }: Omit<UpgradeWholeBookingNoteProps, 'extra'>) {
  const translate = useTranslations('public.booking.extras');
  return (
    <p className={className ?? 'text-sm'} style={style}>
      {translate('upgradeWholeBooking')}
    </p>
  );
}

/** Card #811: a hotel upgrade is for everyone with a bed in the booking, never for some. */
export default function UpgradeWholeBookingNote({ extra, ...text }: UpgradeWholeBookingNoteProps) {
  return isUpgradeExtra(extra) ? <NoteText {...text} /> : null;
}
