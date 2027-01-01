'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useLinkableBookings } from '@/hooks/useLinkableBookings';

import BookingLine, { useBookingText } from './BookingLine';

import type { BookingRoomLinks } from '@/hooks/useBookingRoomLinks';
import type { LinkableBooking } from '@/lib/types/room-links';

interface BookingLinkSearchProps {
  bookingId: string;
  changes: BookingRoomLinks;
}

/** Finds a booking of the same trip by name or number and links it. */
export default function BookingLinkSearch({ bookingId, changes }: BookingLinkSearchProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const inputId = useId();
  const [query, setQuery] = useState('');
  const search = useLinkableBookings(bookingId, query);
  return (
    <div>
      <h3 className="font-medium text-gray-900">{translate('searchTitle')}</h3>
      <label htmlFor={inputId} className="mt-1 block text-sm text-gray-700">
        {translate('searchLabel')}
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="mt-1 h-9 w-full rounded border border-gray-300 bg-white px-2 py-1 text-gray-900 sm:w-96"
      />
      <SearchResults search={search} changes={changes} />
    </div>
  );
}

type Search = ReturnType<typeof useLinkableBookings>;

function SearchResults({ search, changes }: { search: Search; changes: BookingRoomLinks }) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { answer, isSearching, hasFailed } = search;
  const found = answer?.ok ? answer.bookings : null;
  const error = hasFailed ? translate('searchFailed') : answer && !answer.ok && answer.error;
  const count = found ? translate('results', { count: found.length }) : '';
  return (
    <>
      <p role="status" className="mt-2 text-sm text-gray-600">
        {isSearching ? translate('searching') : count}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <ul>
        {found?.map((booking) => (
          <Result key={booking.booking_id} booking={booking} changes={changes} />
        ))}
      </ul>
    </>
  );
}

function Result({ booking, changes }: { booking: LinkableBooking; changes: BookingRoomLinks }) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { named } = useBookingText();
  return (
    <BookingLine booking={booking} note={booking.group_id ? translate('inOtherGroup') : undefined}>
      <button
        type="button"
        onClick={() => changes.link(booking.booking_id)}
        disabled={changes.isSaving}
        aria-label={translate('linkNamed', named(booking))}
        className="shrink-0 rounded-lg bg-yellow-400 px-3 py-1 text-sm font-medium text-black hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('link')}
      </button>
    </BookingLine>
  );
}
