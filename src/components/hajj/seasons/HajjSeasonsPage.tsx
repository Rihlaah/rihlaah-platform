'use client';

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { HAJJ_NEW_SEASON_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjSeasonList } from '@/hooks/queries/useHajjSeasons';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjSeasonRow from './HajjSeasonRow';
import HajjSeasonShell from './HajjSeasonShell';

const HTTP_NOT_FOUND = 404;

export default function HajjSeasonsPage() {
  useDashboardGuard();
  const translate = useTranslations('hajjSeasons.list');
  const { data, isPending, error } = useHajjSeasonList();

  if (error instanceof HajjSeasonApiError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return (
      <HajjSeasonShell>
        <div
          role="status"
          aria-label={translate('loading')}
          className="h-48 animate-pulse rounded-lg bg-gray-100"
        />
      </HajjSeasonShell>
    );
  }
  if (error || !data) {
    return (
      <HajjSeasonShell>
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {translate('loadError')}
        </p>
      </HajjSeasonShell>
    );
  }
  return (
    <HajjSeasonShell>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle title={translate('title')} />
        <Link
          href={HAJJ_NEW_SEASON_PATH}
          className="rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
        >
          {translate('newSeason')}
        </Link>
      </div>
      {data.length === 0 ? (
        <p className="py-12 text-center text-gray-500">{translate('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {data.map((season) => (
            <HajjSeasonRow key={season.id} season={season} />
          ))}
        </ul>
      )}
    </HajjSeasonShell>
  );
}
