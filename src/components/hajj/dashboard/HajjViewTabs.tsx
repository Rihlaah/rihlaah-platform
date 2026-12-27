'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HAJJ_LIST_TABS } from '@/lib/services/hajj-dashboard/list-filters';
import { buildHajjListHref, type HajjListState } from '@/lib/utils/hajj-dashboard-paths';

import type { HajjViewCounts } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjViewTabsProps {
  state: HajjListState;
  counts: HajjViewCounts;
}

const PILL =
  'inline-flex items-center gap-2 rounded-full border px-4 py-2 font-medium whitespace-nowrap';
const CHOSEN = 'border-gray-900 bg-gray-900 text-white';
const OTHER = 'border-gray-200 bg-white text-gray-900 hover:bg-gray-50';

/** Card #764: one pill per status with how many there are. */
export default function HajjViewTabs({ state, counts }: HajjViewTabsProps) {
  const translate = useTranslations('hajj.dashboard.views');
  return (
    <nav aria-label={translate('label')} className="mb-6 flex flex-wrap gap-2">
      {HAJJ_LIST_TABS.map((view) => {
        const isChosen = state.view === view;
        return (
          <Link
            key={view}
            href={buildHajjListHref({ ...state, view, page: 1 })}
            aria-current={isChosen ? 'page' : undefined}
            className={`${PILL} ${isChosen ? CHOSEN : OTHER}`}
          >
            {translate(view)}
            <span
              className={`min-w-6 rounded-full px-1.5 text-center text-sm ${isChosen ? 'text-on-brand bg-yellow-400' : 'bg-gray-100 text-gray-700'}`}
            >
              {counts[view]?.registrations ?? 0}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
