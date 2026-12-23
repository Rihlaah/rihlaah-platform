'use client';

import { useTranslations } from 'next-intl';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { useIsAdminEnteredBooking, useTripHotelNames } from '@/hooks/queries/useBookedExtras';

import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

/** Card #804: the notices of a hotel upgrade on the booking page. */

export interface UpgradePilgrim {
  id: string;
  name: string;
  /** False for a person without a room place. */
  hasBed?: boolean;
  isMain?: boolean;
}

type UpgradeRow = BookingExtrasAssignmentRow & { trip_accommodation_id?: string | null };

const WARNING_CLASSES = 'rounded bg-amber-50 p-3 text-sm text-amber-800';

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
          <p key={pilgrim.id}>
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

function AdminBadge({ bookingId }: { bookingId: string }) {
  const translate = useTranslations('pilgrims.bookingExtras.upgrade');
  if (!useIsAdminEnteredBooking(bookingId)) {
    return null;
  }
  return (
    <span className="inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">
      {translate('adminEntered')}
    </span>
  );
}

export function unassignedUpgradeCount(
  extras: BookingExtrasAssignmentRow[],
  quantities: Record<string, Record<string, number>>,
): number {
  return extras.filter(isUpgradeExtra).reduce((total, extra) => {
    const assigned = Object.values(quantities[extra.extra_code] ?? {}).reduce(
      (sum, quantity) => sum + quantity,
      0,
    );
    return total + Math.max(extra.booked_quantity - assigned, 0);
  }, 0);
}

export function UnassignedUpgradeWarning({
  bookingId,
  count,
}: {
  bookingId: string;
  count: number;
}) {
  const translate = useTranslations('pilgrims.bookingExtras.upgrade');
  if (count === 0) {
    return null;
  }
  return (
    <div className="mb-4 space-y-2">
      <AdminBadge bookingId={bookingId} />
      <p data-testid="upgrade-unassigned" className={WARNING_CLASSES}>
        {translate('unassigned', { count })}
      </p>
      <p className="text-sm text-gray-600">{translate('recheck')}</p>
    </div>
  );
}

export function RoomReleaseNote({ isShown }: { isShown: boolean }) {
  const translate = useTranslations('pilgrims.bookingExtras.upgrade');
  return isShown ? (
    <p data-testid="upgrade-release" className={`mt-4 ${WARNING_CLASSES}`}>
      {translate('release')}
    </p>
  ) : null;
}
