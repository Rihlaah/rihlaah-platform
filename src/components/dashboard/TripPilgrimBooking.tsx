'use client';

import Link from 'next/link';

import { tripPilgrimBookedMessage } from '@/lib/services/trip/trip-refusals';

import type { PilgrimWithGroup } from '@/lib/types/pilgrim';

export const WITHOUT_BOOKING_LABEL = 'zonder boeking';

type TripPilgrimBookingFields = Pick<
  PilgrimWithGroup,
  'booking_pilgrim_id' | 'booking_number' | 'booking_id'
>;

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
  if (!pilgrim.booking_pilgrim_id) {
    return <span className="text-gray-500">{WITHOUT_BOOKING_LABEL}</span>;
  }
  return <BookingLink pilgrim={pilgrim} label={pilgrim.booking_number ?? 'Boeking'} />;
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
  if (pilgrim.booking_pilgrim_id) {
    const message = tripPilgrimBookedMessage(pilgrim.booking_number);
    return (
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          disabled
          title={message}
          className="cursor-not-allowed rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 opacity-50"
        >
          Verwijder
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
      {isRemoving ? 'Verwijderen...' : 'Verwijder'}
    </button>
  );
}
