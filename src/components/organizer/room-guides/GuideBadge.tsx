'use client';

import { useTranslations } from 'next-intl';

/** Marks a person in a hotel room as a guide of the trip (card #680). */
export default function GuideBadge() {
  const translate = useTranslations('trips.rooms.edit.guides');
  return (
    <span className="ms-2 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
      {translate('badge')}
    </span>
  );
}
