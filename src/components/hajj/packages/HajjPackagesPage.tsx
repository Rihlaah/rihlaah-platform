'use client';

import { notFound } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjSeasonShell from '@/components/hajj/seasons/HajjSeasonShell';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjPackages } from '@/hooks/queries/useHajjPackages';
import { useHajjSeason } from '@/hooks/queries/useHajjSeasons';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjPackagePanel from './HajjPackagePanel';
import HajjSeasonTabs from './HajjSeasonTabs';

// Card #765: the "Pakketten" tab of a season.

const HTTP_NOT_FOUND = 404;

function isNotFound(error: unknown): boolean {
  return error instanceof HajjSeasonApiError && error.status === HTTP_NOT_FOUND;
}

function PackagesBody({ seasonId }: { seasonId: string }) {
  const translate = useTranslations('hajjSeasons.packages');
  const { data, error } = useHajjPackages(seasonId);
  if (isNotFound(error)) {
    notFound();
  }
  if (data) {
    return <HajjPackagePanel seasonId={seasonId} list={data} />;
  }
  return error ? (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
      {translate('loadError')}
    </p>
  ) : (
    <div
      role="status"
      aria-label={translate('loading')}
      className="h-64 animate-pulse rounded-lg bg-gray-100"
    />
  );
}

export default function HajjPackagesPage({ seasonId }: { seasonId: string }) {
  useDashboardGuard();
  const translate = useTranslations('hajj.seasonForm');
  const { data: season, error } = useHajjSeason(seasonId);
  if (isNotFound(error)) {
    notFound();
  }
  return (
    <HajjSeasonShell>
      <PageTitle title={season?.name ?? translate('titleSeason')} />
      <HajjSeasonTabs seasonId={seasonId} active="packages" />
      <PackagesBody seasonId={seasonId} />
    </HajjSeasonShell>
  );
}
