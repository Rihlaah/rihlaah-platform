'use client';

import { useTranslations } from 'next-intl';

/** Card #766: why a Hajj trip shows no edit controls while the module is off. */
export default function HajjReadOnlyNotice({ trip }: { trip: { hajj_read_only?: boolean } }) {
  const translate = useTranslations('hajj.trips');

  if (!trip.hajj_read_only) {
    return null;
  }

  return (
    <p className="mb-6 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-yellow-800">
      {translate('readOnlyTrip')}
    </p>
  );
}
