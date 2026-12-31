'use client';

import { type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { LinkedBooking } from '@/lib/types/room-links';

/** Number and main booker of a booking, ready for a message placeholder. */
export function useBookingText() {
  const translate = useTranslations('bookings.detail.roomLinks');
  const locale = useAppLocale();
  const named = (booking: LinkedBooking) => ({
    number: isolateLeftToRight(booking.booking_number, locale),
    name: isolateLeftToRight(booking.main_booker_name || translate('noName'), locale),
  });
  return { named };
}

interface BookingLineProps {
  booking: LinkedBooking;
  note?: string;
  /** The button of the line. */
  children?: ReactNode;
}

export default function BookingLine({ booking, note, children }: BookingLineProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { named } = useBookingText();
  return (
    <li className="flex flex-col gap-2 border-t border-gray-100 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-gray-800" data-ph-mask>
          {translate('bookingLine', named(booking))}
        </p>
        {note && <p className="text-sm text-gray-500">{note}</p>}
      </div>
      {children}
    </li>
  );
}
