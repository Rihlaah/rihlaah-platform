'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import type { Translate } from '@/lib/i18n/translate';
import type { PilgrimWithGroup } from '@/lib/types/pilgrim';

type TripPilgrimBookingFields = Pick<
  PilgrimWithGroup,
  'booking_pilgrim_id' | 'booking_number' | 'booking_id'
>;

function bookedMessage(bookingNumber: string | null | undefined, translate: Translate): string {
  return bookingNumber
    ? translate('bookedMessage', { bookingNumber })
    : translate('bookedMessageNoNumber');
}

function bookingHref(bookingId: string): string {
  return `/dashboard/organisator/boekingen/${bookingId}`;
}

function BookingLink({ pilgrim, label }: { pilgrim: TripPilgrimBookingFields; label: string }) {
  if (!pilgrim.booking_id) {
    return <span>{label}</span>;
  }
  return (
    <Link
      href={bookingHref(pilgrim.booking_id)}
      onClick={(event) => event.stopPropagation()}
      className="text-yellow-700 underline hover:text-yellow-800"
    >
      {label}
    </Link>
  );
}

/** Booking column: the booking a pilgrim is on the trip through, or a grey "zonder boeking". */
export function TripPilgrimBookingCell({ pilgrim }: { pilgrim: TripPilgrimBookingFields }) {
  const translate = useTranslations('trips.detail.pilgrims');
  if (!pilgrim.booking_pilgrim_id) {
    return <span className="text-gray-500">{translate('withoutBooking')}</span>;
  }
  return (
    <BookingLink pilgrim={pilgrim} label={pilgrim.booking_number ?? translate('bookingFallback')} />
  );
}

interface TripPilgrimRemoveActionProps {
  pilgrim: TripPilgrimBookingFields;
  isRemoving: boolean;
  onRemove: () => void;
}

/** "Verwijder": disabled with the booking message and link for a booked pilgrim. */
export function TripPilgrimRemoveAction({
  pilgrim,
  isRemoving,
  onRemove,
}: TripPilgrimRemoveActionProps) {
  const translate = useTranslations('trips.detail.pilgrims');
  if (pilgrim.booking_pilgrim_id) {
    const message = bookedMessage(pilgrim.booking_number, translate);
    return (
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          disabled
          title={message}
          className="cursor-not-allowed rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 opacity-50"
        >
          {translate('remove')}
        </button>
        <span className="text-sm whitespace-normal text-gray-600">
          <BookingLink pilgrim={pilgrim} label={message} />
        </span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onRemove();
      }}
      disabled={isRemoving}
      className="rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {isRemoving ? translate('removing') : translate('remove')}
    </button>
  );
}
