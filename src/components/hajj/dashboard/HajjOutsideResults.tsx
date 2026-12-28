'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HAJJ_LIST_TABS } from '@/lib/services/hajj-dashboard/list-filters';
import { buildHajjListHref, type HajjListState } from '@/lib/utils/hajj-dashboard-paths';

import type { HajjViewCounts } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

/** Card #764: a search that also finds registrations outside the chosen tab says so. */
export default function HajjOutsideResults({
  state,
  counts,
}: {
  state: HajjListState;
  counts: HajjViewCounts;
}) {
  const translate = useTranslations('hajj.dashboard');
  const tab = HAJJ_LIST_TABS.find((view) => view === state.view);
  const found = (view: (typeof HAJJ_LIST_TABS)[number]) => counts[view]?.registrations ?? 0;
  const count = tab ? found('all') - found(tab) : 0;
  if (!state.search || !tab || count <= 0) {
    return null;
  }
  return (
    <Link
      href={buildHajjListHref({ ...state, view: 'all', page: 1 })}
      className="self-start text-sm font-medium text-gray-900 underline decoration-yellow-400 underline-offset-4"
    >
      {translate('search.outside', { count, view: translate(`views.${tab}`) })}
    </Link>
  );
}
