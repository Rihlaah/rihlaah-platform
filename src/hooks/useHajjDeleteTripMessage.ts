'use client';

import { useTranslations } from 'next-intl';

import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { countConvertedHajjRegistrations } from '@/lib/repositories/hajj-trip-conversions-repository';

// Card #773: deleting a hajj trip puts its converted registrations back to "package bought" (the
// database does that). The confirmation says so.

/** `hajjTripId` is null unless the confirmation of a hajj trip is open. */
export function useHajjDeleteTripMessage(hajjTripId: string | null, message: string): string {
  const translate = useTranslations('hajj.dashboard.removal');
  const { data } = useQuery({
    queryKey: queryKeys.hajjDashboard.tripConversions(hajjTripId ?? ''),
    queryFn: () => countConvertedHajjRegistrations(hajjTripId ?? ''),
    enabled: Boolean(hajjTripId),
    gcTime: 0,
    retry: false,
  });
  return data ? `${message} ${translate('deleteTrip', { count: data })}` : message;
}
