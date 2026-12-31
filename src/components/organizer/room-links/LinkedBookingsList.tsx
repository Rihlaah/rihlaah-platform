'use client';

import { useTranslations } from 'next-intl';

import BookingLine, { useBookingText } from './BookingLine';

import type { BookingRoomLinks } from '@/hooks/useBookingRoomLinks';
import type { LinkedBooking, RoomLinks } from '@/lib/types/room-links';

interface LinkedBookingsListProps {
  bookingId: string;
  links: RoomLinks | null;
  changes: BookingRoomLinks;
  readOnly: boolean;
}

/** The other bookings of the group, and leaving the group. */
export default function LinkedBookingsList(props: LinkedBookingsListProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { bookingId, links, changes, readOnly } = props;
  const linked = links?.bookings ?? [];
  return (
    <div className="mb-6">
      <h3 className="font-medium text-gray-900">{translate('linkedTitle')}</h3>
      {linked.length === 0 ? (
        <p className="text-sm text-gray-600">{translate('noLinked')}</p>
      ) : (
        <ul className="mt-1">
          {linked.map((other) => (
            <LinkedRow key={other.booking_id} other={other} changes={changes} readOnly={readOnly} />
          ))}
        </ul>
      )}
      {links && !readOnly && (
        <button
          type="button"
          onClick={() => changes.unlink(bookingId)}
          disabled={changes.isSaving}
          className="mt-2 text-sm font-medium text-gray-700 underline disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('unlinkSelf')}
        </button>
      )}
    </div>
  );
}

interface LinkedRowProps {
  other: LinkedBooking;
  changes: BookingRoomLinks;
  readOnly: boolean;
}

function LinkedRow({ other, changes, readOnly }: LinkedRowProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { named } = useBookingText();
  return (
    <BookingLine booking={other}>
      {!readOnly && (
        <button
          type="button"
          onClick={() => changes.unlink(other.booking_id)}
          disabled={changes.isSaving}
          aria-label={translate('unlinkBookingNamed', named(other))}
          className="shrink-0 rounded-lg border border-gray-300 px-3 py-1 text-sm font-medium text-gray-900 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('unlinkBooking')}
        </button>
      )}
    </BookingLine>
  );
}
