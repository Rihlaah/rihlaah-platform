'use client';

import { useTranslations } from 'next-intl';

/** At a traveller who was removed from the trip the registration is assigned to. */
export default function HajjOffTripBadge() {
  const translate = useTranslations('hajj.dashboard');
  return (
    <span className="ms-2 inline-block rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-800">
      {translate('offTrip')}
    </span>
  );
}
