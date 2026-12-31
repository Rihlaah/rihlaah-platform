'use client';

import { useCallback } from 'react';
import Link from 'next/link';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import {
  HAJJ_POTENTIAL_TABS,
  type HajjPotentialListResult,
} from '@/lib/services/hajj-potentials/potential-types';
import { HAJJ_NEW_SEASON_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';
import {
  buildHajjPotentialsHref,
  type HajjPotentialsState,
  parseHajjPotentialsParams,
} from '@/lib/utils/hajj-dashboard-paths';
import HajjListPagination from '@/components/hajj/dashboard/HajjListPagination';
import HajjPillTabs from '@/components/hajj/dashboard/HajjPillTabs';
import HajjSearchField from '@/components/hajj/dashboard/HajjSearchField';
import HajjSeasonPicker from '@/components/hajj/dashboard/HajjSeasonPicker';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjPotentials } from '@/hooks/queries/useHajjPotentials';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjPotentialsTable from './HajjPotentialsTable';

const HTTP_NOT_FOUND = 404;

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">{children}</div>;
}

interface ListProps {
  data: HajjPotentialListResult;
  state: Required<HajjPotentialsState>;
}

function Header({ data, state }: ListProps) {
  const translate = useTranslations('hajj.dashboard.potentials');
  const router = useRouter();
  const { season } = data;
  const subtitle = season
    ? translate('summary', { season: season.name, total: data.counts.all })
    : undefined;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <PageTitle className="!mb-0" title={translate('title')} subtitle={subtitle} />
        <p className="mt-1 text-gray-600">{translate('description')}</p>
      </div>
      {season && (
        <HajjSeasonPicker
          seasons={data.seasons}
          selectedSlug={season.slug}
          onSelect={(slug) =>
            router.push(buildHajjPotentialsHref({ ...state, season: slug, page: 1 }))
          }
        />
      )}
    </div>
  );
}

function StatusTabs({ data, state }: ListProps) {
  const translate = useTranslations('hajj.dashboard.potentials.views');
  const pills = HAJJ_POTENTIAL_TABS.map((tab) => ({
    key: tab,
    href: buildHajjPotentialsHref({ ...state, tab, page: 1 }),
    label: translate(tab),
    count: data.counts[tab],
    isChosen: state.tab === tab,
  }));
  return <HajjPillTabs label={translate('label')} pills={pills} />;
}

function emptyTextKey({ data, state }: ListProps) {
  if (state.search) {
    return 'noResults';
  }
  if (data.page > 1) {
    return 'emptyPage';
  }
  return data.counts.all ? 'noStatusResults' : 'noPotentials';
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-5 py-12 text-center text-base text-gray-500">{children}</div>;
}

function ListCard({ data, state }: ListProps) {
  const translate = useTranslations('hajj.dashboard.potentials');
  const router = useRouter();
  const { season, tab } = state;
  // Without the page: another search starts at the first one.
  const onSearch = useCallback(
    (search: string) => router.replace(buildHajjPotentialsHref({ season, tab, search })),
    [router, season, tab],
  );
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="p-5">
        <HajjSearchField
          value={state.search}
          onSearch={onSearch}
          label={translate('search.label')}
          placeholder={translate('search.placeholder')}
        />
      </div>
      {data.rows.length ? (
        <HajjPotentialsTable rows={data.rows} />
      ) : (
        <Empty>
          {translate(`empty.${emptyTextKey({ data, state })}`, { search: state.search })}
        </Empty>
      )}
    </div>
  );
}

function NoSeason() {
  const translate = useTranslations('hajj.dashboard');
  return (
    <Empty>
      <p>{translate('potentials.empty.noSeason')}</p>
      <Link
        href={HAJJ_NEW_SEASON_PATH}
        className="mt-4 inline-block rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
      >
        {translate('newSeason')}
      </Link>
    </Empty>
  );
}

function Status({ isPending }: { isPending: boolean }) {
  const translate = useTranslations('hajj');
  return (
    <Shell>
      {isPending ? (
        <div role="status" aria-label={translate('loading')} className="animate-pulse">
          <div className="mb-6 h-8 w-1/4 rounded bg-gray-200" />
          <div className="h-64 rounded-lg bg-gray-100" />
        </div>
      ) : (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{translate('dashboard.potentials.loadError')}</p>
        </div>
      )}
    </Shell>
  );
}

/** Card #860: the potentials of a season. */
export default function HajjPotentialsPage() {
  useDashboardGuard();
  const requested = parseHajjPotentialsParams(useSearchParams());
  const { data, isPending, error } = useHajjPotentials(requested);

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (!data) {
    return <Status isPending={isPending} />;
  }
  const state = { ...requested, season: data.season?.slug ?? requested.season };
  return (
    <Shell>
      <Header data={data} state={state} />
      {data.season ? (
        <>
          <StatusTabs data={data} state={state} />
          <ListCard data={data} state={state} />
          <HajjListPagination
            total={data.total}
            page={data.page}
            pageSize={data.pageSize}
            hrefOfPage={(page) => buildHajjPotentialsHref({ ...state, page })}
          />
        </>
      ) : (
        <NoSeason />
      )}
    </Shell>
  );
}
