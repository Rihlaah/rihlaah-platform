'use client';

import { useTranslations } from 'next-intl';

/** Marks a staff pilgrim in the room assignment (card #869), in the style of GuideBadge. */
export default function StaffBadge() {
  const translate = useTranslations('trips.rooms.edit.staff');
  return (
    <span className="ms-2 inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">
      {translate('badge')}
    </span>
  );
}
