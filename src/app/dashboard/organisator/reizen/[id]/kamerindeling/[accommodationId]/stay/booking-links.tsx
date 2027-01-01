import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';

import { useQuery } from '@tanstack/react-query';

import { getRoomBookingLinksAction } from '@/lib/actions/room-booking-links';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatList } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

import type {
  BookingLinkBadgeData,
  BookingLinkBadges,
} from '@/lib/services/room-assignment/booking-links';
import type { ReactNode } from 'react';

/** Card #867: the linked bookings of the trip, read once for all columns of the page. */

const BookingLinksContext = createContext<BookingLinkBadges>({});

export function BookingLinksProvider({
  tripId,
  children,
}: {
  tripId: string;
  children: ReactNode;
}) {
  // Linking happens on the booking page, so every visit reads the links again.
  const { data } = useQuery({
    queryKey: ['room-booking-links', tripId],
    queryFn: () => getRoomBookingLinksAction(tripId),
    refetchOnMount: 'always',
  });
  return <BookingLinksContext.Provider value={data ?? {}}>{children}</BookingLinksContext.Provider>;
}

function Badge({ link }: { link: BookingLinkBadgeData }) {
  const translate = useTranslations('trips.rooms.links');
  const locale = useAppLocale();
  const numbers = link.bookingNumbers.map((number) => isolateLeftToRight(number, locale));
  const badge = translate('badge', { number: link.groupNumber });
  const description = translate('description', { bookings: formatList(numbers, locale) });
  return (
    <span
      role="img"
      aria-label={translate('label', { badge, description })}
      title={description}
      className="ms-2 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800"
    >
      {badge}
    </span>
  );
}

/** "Gekoppeld {n}" behind a pilgrim of a linked booking; nothing for everybody else. */
export default function BookingLinkBadge({ pilgrimId }: { pilgrimId: string }) {
  const link = useContext(BookingLinksContext)[pilgrimId];
  return link ? <Badge link={link} /> : null;
}
