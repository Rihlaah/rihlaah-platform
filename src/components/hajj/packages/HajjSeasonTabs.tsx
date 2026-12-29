'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import {
  hajjSeasonEditPath,
  hajjSeasonPackagesPath,
} from '@/lib/services/hajj-seasons/hajj-season-paths';

// Card #765: the tabs of one season, under its title. A season that is not created yet has none.

const TABS = [
  { key: 'season', hrefOf: hajjSeasonEditPath },
  { key: 'packages', hrefOf: hajjSeasonPackagesPath },
] as const;

export type HajjSeasonTab = (typeof TABS)[number]['key'];

function tabClass(active: boolean): string {
  const base = 'border-b-2 px-1 py-2 font-medium transition-colors';
  return active
    ? `${base} border-yellow-500 text-gray-900`
    : `${base} border-transparent text-gray-600 hover:border-gray-300 hover:text-gray-900`;
}

export default function HajjSeasonTabs({
  seasonId,
  active,
}: {
  seasonId: string | null;
  active: HajjSeasonTab;
}) {
  const translate = useTranslations('hajjSeasons.tabs');
  if (!seasonId) {
    return null;
  }
  return (
    <nav aria-label={translate('label')} className="mb-6 flex gap-6 border-b border-gray-200">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.hrefOf(seasonId)}
          aria-current={tab.key === active ? 'page' : undefined}
          className={tabClass(tab.key === active)}
        >
          {translate(tab.key)}
        </Link>
      ))}
    </nav>
  );
}
