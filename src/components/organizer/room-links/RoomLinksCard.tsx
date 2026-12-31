'use client';

import { useTranslations } from 'next-intl';

import { isTripArchived } from '@/lib/helpers/trip-archive';
import { byDisplayNumber } from '@/lib/services/booking/booked-rooms';
import { showsRoomsPart } from '@/lib/services/booking/room-links-view';
import SectionTitle from '@/components/layout/SectionTitle';
import { type BookingRoomLinks, useBookingRoomLinks } from '@/hooks/useBookingRoomLinks';

import BookingLinkSearch from './BookingLinkSearch';
import BookingRoomsList from './BookingRoomsList';
import LinkedBookingsList from './LinkedBookingsList';

import type { RoomChoicesBooking } from '@/components/organizer/room-choices/RoomChoicesCard';
import type { RoomChoicePilgrim } from '@/lib/services/booking/room-choices-view';
import type { RoomLinks } from '@/lib/types/room-links';

export interface RoomLinksBooking extends Omit<RoomChoicesBooking, 'pilgrims'> {
  pilgrims: Array<RoomChoicePilgrim & { room_unlinked?: boolean | null }>;
  /** Absent on a backend that predates card #867: the block is then left out. */
  room_links?: RoomLinks | null;
}

/** Card #867: which rooms of this booking and of linked bookings stay close together. */
export default function RoomLinksCard({ booking }: { booking: RoomLinksBooking }) {
  if (booking.room_links === undefined) {
    return null;
  }
  return <RoomLinksContent booking={booking} links={booking.room_links} />;
}

interface ContentProps {
  booking: RoomLinksBooking;
  links: RoomLinks | null;
}

function RoomLinksContent({ booking, links }: ContentProps) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const changes = useBookingRoomLinks(booking.id);
  const readOnly = booking.booking_status === 'cancelled' || isTripArchived(booking.trip);
  const rooms = byDisplayNumber(booking.room_inventory ?? []);
  return (
    <section className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} />
      <p className="mb-4 text-sm text-gray-600">{translate('explanation')}</p>
      {showsRoomsPart(rooms.length, links?.bookings.length ?? 0) && (
        <BookingRoomsList booking={booking} rooms={rooms} changes={changes} readOnly={readOnly} />
      )}
      <LinkedBookingsList
        bookingId={booking.id}
        links={links}
        changes={changes}
        readOnly={readOnly}
      />
      {!readOnly && <BookingLinkSearch bookingId={booking.id} changes={changes} />}
      <ChangeStatus changes={changes} />
    </section>
  );
}

/** What the last change did; both regions are announced. */
function ChangeStatus({ changes }: { changes: BookingRoomLinks }) {
  const translate = useTranslations('bookings.detail.roomLinks');
  const { result, hasFailed, isSaving } = changes;
  const error = hasFailed ? translate('errors.INTERNAL') : result && !result.ok && result.error;
  const progress = result?.ok ? translate('saved') : '';
  return (
    <div className="mt-4">
      <p role="status" className="text-sm text-green-700">
        {isSaving ? translate('saving') : progress}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
