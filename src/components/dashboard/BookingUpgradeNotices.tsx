'use client';

import { useTranslations } from 'next-intl';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { useTripHotelNames } from '@/hooks/queries/useBookedExtras';

import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

/** Card #804: the notices of a hotel upgrade on the booking page; card #812 made it read-only. */

export interface UpgradePilgrim {
  id: string;
  name: string;
  /** False for a person without a room place. */
  hasBed?: boolean;
  isMain?: boolean;
}

type UpgradeRow = BookingExtrasAssignmentRow & { trip_accommodation_id?: string | null };

interface RoomlessProps {
  tripId: string | undefined;
  extras: UpgradeRow[];
  pilgrims: UpgradePilgrim[];
  quantities: Record<string, Record<string, number>>;
}

function RoomlessList({ tripId, extras, pilgrims, quantities }: RoomlessProps) {
  const translate = useTranslations('pilgrims.bookingExtras.upgrade');
  const hotelNames = useTripHotelNames(tripId);
  const main = pilgrims.find((pilgrim) => pilgrim.isMain) ?? pilgrims[0];
  const held = extras.find((extra) => (quantities[extra.extra_code]?.[main.id] ?? 0) > 0);
  const hotel = hotelNames.get(held?.trip_accommodation_id ?? '') || 'none';
  return (
    <div data-testid="upgrade-roomless" className="rounded bg-red-50 p-3 text-sm text-red-700">
      {pilgrims
        .filter((pilgrim) => pilgrim.hasBed === false)
        .map((pilgrim) => (
          <p key={pilgrim.id} data-ph-mask>
            {translate('roomless', { name: pilgrim.name, main: main.name, hotel })}
          </p>
        ))}
    </div>
  );
}

export function RoomlessUpgradeNote(props: RoomlessProps) {
  const extras = props.extras.filter(isUpgradeExtra);
  if (extras.length === 0 || props.pilgrims.every((pilgrim) => pilgrim.hasBed !== false)) {
    return null;
  }
  return <RoomlessList {...props} extras={extras} />;
}

/** Card #812: a hotel upgrade is for the whole booking, so the booking page only shows it. */
export function UpgradeChangeViaAmendmentNote() {
  const translate = useTranslations('pilgrims.bookingExtras.upgrade');
  return (
    <p data-testid="upgrade-whole-booking" className="text-sm text-gray-600">
      {translate('wholeBooking')}
    </p>
  );
}
