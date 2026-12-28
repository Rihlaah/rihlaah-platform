'use client';

import { useTranslations } from 'next-intl';

/** Card #819: the pilgrim is on the trip, but their app has no pages for an activation mail. */
export default function NoAccountPagesNotice() {
  const translate = useTranslations('trips.detail.modals.addPilgrim');
  return (
    <p
      role="status"
      className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-start text-sm text-amber-900"
    >
      {translate('noAccountPages')}
    </p>
  );
}
