'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import type { PilgrimWithGroup } from '@/lib/types/pilgrim';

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

/**
 * #650: a booked pilgrim's "Verwijder" is greyed out and explains itself in a tooltip on
 * hover, focus or tap (no line under every button). Same pattern as OnlineBookableToggle.
 */
function BookedRemoveButton() {
  const translate = useTranslations('trips.detail.pilgrims');
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="group relative inline-block">
      <button
        type="button"
        aria-disabled={true}
        aria-describedby={tooltipId}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((wasOpen) => !wasOpen);
        }}
        onBlur={() => setOpen(false)}
        className="cursor-not-allowed rounded-lg border border-red-500 px-4 py-1.5 text-base text-red-700 opacity-50"
      >
        {translate('remove')}
      </button>
      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute end-0 bottom-full z-10 mb-2 w-72 rounded bg-gray-800 px-2 py-1 text-start text-xs whitespace-normal text-white group-focus-within:block group-hover:block ${open ? 'block' : 'hidden'}`}
      >
        {translate('bookedTooltip')}
      </span>
    </span>
  );
}

/** "Verwijder": greyed out with a tooltip for a booked pilgrim. */
export function TripPilgrimRemoveAction({
  pilgrim,
  isRemoving,
  onRemove,
}: TripPilgrimRemoveActionProps) {
  const translate = useTranslations('trips.detail.pilgrims');
  if (pilgrim.booking_pilgrim_id) {
    return <BookedRemoveButton />;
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
