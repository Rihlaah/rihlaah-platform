'use client';

import { useCallback } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { buildHajjListHref, parseHajjListParams } from '@/lib/utils/hajj-dashboard-paths';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjRegistrations } from '@/hooks/queries/useHajjDashboard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import HajjExportButton from './HajjExportButton';
import HajjListPagination from './HajjListPagination';
import HajjRegistrationsEmptyState, { type HajjEmptyKind } from './HajjRegistrationsEmptyState';
import HajjRegistrationsTable from './HajjRegistrationsTable';
import HajjSearchField from './HajjSearchField';
import HajjSeasonPicker from './HajjSeasonPicker';

import type { HajjRegistrationListResult } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const HTTP_NOT_FOUND = 404;
const PAGE_CLASS = 'mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8';

function emptyKindOf(result: HajjRegistrationListResult, search: string): HajjEmptyKind | null {
  if (!result.season) {
    return 'no-season';
  }
  if (result.rows.length > 0) {
    return null;
  }
  if (search) {
    return 'no-results';
  }
  return result.page > 1 ? 'empty-page' : 'no-registrations';
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className={PAGE_CLASS}>{children}</div>;
}

function LoadingSkeleton() {
  const translate = useTranslations('hajj');
  return (
    <Shell>
      <div role="status" aria-label={translate('loading')} className="animate-pulse">
        <div className="mb-6 h-8 w-1/4 rounded bg-gray-200" />
        <div className="h-64 rounded-lg bg-gray-100" />
      </div>
    </Shell>
  );
}

function LoadError() {
  const translate = useTranslations('hajj.dashboard');
  return (
    <Shell>
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-red-800">{translate('loadError')}</p>
      </div>
    </Shell>
  );
}

interface ListToolbarProps {
  data: HajjRegistrationListResult;
  search: string;
  onSelectSeason: (slug: string) => void;
  onSearch: (term: string) => void;
}

function ListToolbar({ data, search, onSelectSeason, onSearch }: ListToolbarProps) {
  if (!data.season) {
    return null;
  }
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <HajjSeasonPicker
        seasons={data.seasons}
        selectedSlug={data.season.slug}
        onSelect={onSelectSeason}
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <HajjSearchField value={search} onSearch={onSearch} />
        <HajjExportButton seasonSlug={data.season.slug} search={search} total={data.total} />
      </div>
    </div>
  );
}

export default function HajjRegistrationsPage() {
  useDashboardGuard();
  const translate = useTranslations('hajj.dashboard');
  const router = useRouter();
  const state = parseHajjListParams(useSearchParams());
  const { data, isPending, error } = useHajjRegistrations(state);
  const searchTo = useCallback(
    (search: string) => router.replace(buildHajjListHref({ season: state.season, search })),
    [router, state.season],
  );

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return <LoadingSkeleton />;
  }
  if (!data) {
    return <LoadError />;
  }
  const emptyKind = emptyKindOf(data, state.search);
  const listState = { season: data.season?.slug ?? state.season, search: state.search };
  return (
    <Shell>
      <PageTitle
        title={translate('title')}
        subtitle={data.season ? translate('count', { count: data.total }) : undefined}
      />
      <ListToolbar
        data={data}
        search={state.search}
        onSelectSeason={(slug) =>
          router.push(buildHajjListHref({ season: slug, search: state.search }))
        }
        onSearch={searchTo}
      />
      {emptyKind ? (
        <HajjRegistrationsEmptyState kind={emptyKind} search={state.search} />
      ) : (
        <HajjRegistrationsTable rows={data.rows} />
      )}
      <HajjListPagination
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        state={listState}
      />
    </Shell>
  );
}
