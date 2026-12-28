'use client';

import { useTranslations } from 'next-intl';

import { useLeftToRight } from '@/hooks/useMoney';

/** Card #802: says on a stay of the timeline that an upgrade hotel can be booked. */
export default function UpgradeHotelBadge({
  hotel,
  className,
}: {
  /** Absent: the stay has no upgrade hotel and nothing is shown. */
  hotel?: string;
  className: string;
}) {
  const translate = useTranslations('public.booking.timeline');
  const isolate = useLeftToRight();
  if (!hotel) {
    return null;
  }
  return (
    <span className={`rounded-[5px] bg-[#fdc700] font-bold text-black ${className}`}>
      {translate('upgradePossible', { hotel: isolate(hotel) })}
    </span>
  );
}
