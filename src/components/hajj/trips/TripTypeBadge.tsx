'use client';

import { useTranslations } from 'next-intl';

import { isHajjTrip } from '@/lib/utils/trip-type';

/** Card #766: marks a Hajj trip next to its name. An Umrah trip gets no badge. */
export default function TripTypeBadge({ trip }: { trip: { type?: string | null } | null }) {
  const translate = useTranslations('trips.create.tripType');

  if (!isHajjTrip(trip)) {
    return null;
  }

  return (
    <span className="rounded-full bg-yellow-100 px-3 py-1 text-sm font-medium text-yellow-800">
      {translate('hajj')}
    </span>
  );
}
