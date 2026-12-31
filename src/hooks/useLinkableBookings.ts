'use client';

import { useQuery } from '@tanstack/react-query';

import { searchLinkableBookingsAction } from '@/lib/actions/booking';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

const SEARCH_DELAY_MS = 300;
const MIN_QUERY_LENGTH = 2;

/** Card #867: the bookings matching what the organizer typed, once they stop typing. */
export function useLinkableBookings(bookingId: string, query: string) {
  const term = useDebouncedValue(query.trim(), SEARCH_DELAY_MS);
  const enabled = query.trim().length >= MIN_QUERY_LENGTH && term.length >= MIN_QUERY_LENGTH;
  const search = useQuery({
    queryKey: queryKeys.bookings.linkable(bookingId, term),
    queryFn: () => searchLinkableBookingsAction(bookingId, term),
    enabled,
    staleTime: staleTimes.volatile,
  });
  return {
    answer: enabled ? search.data : undefined,
    isSearching: enabled && search.isFetching,
    hasFailed: enabled && search.isError,
  };
}
