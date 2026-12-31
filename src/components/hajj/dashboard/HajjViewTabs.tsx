'use client';

import { useTranslations } from 'next-intl';

import { HAJJ_LIST_TABS } from '@/lib/services/hajj-dashboard/list-filters';
import { buildHajjListHref, type HajjListState } from '@/lib/utils/hajj-dashboard-paths';

import HajjPillTabs from './HajjPillTabs';

import type { HajjViewCounts } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjViewTabsProps {
  state: HajjListState;
  counts: HajjViewCounts;
}

/** Card #764: one pill per status with how many there are. */
export default function HajjViewTabs({ state, counts }: HajjViewTabsProps) {
  const translate = useTranslations('hajj.dashboard.views');
  const pills = HAJJ_LIST_TABS.map((view) => ({
    key: view,
    href: buildHajjListHref({ ...state, view, page: 1 }),
    label: translate(view),
    count: counts[view]?.registrations ?? 0,
    isChosen: state.view === view,
  }));
  return <HajjPillTabs label={translate('label')} pills={pills} />;
}
