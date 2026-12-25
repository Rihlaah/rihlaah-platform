'use client';

import { useCallback } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import {
  buildHajjListHref,
  type HajjListState,
  parseHajjListParams,
} from '@/lib/utils/hajj-dashboard-paths';
import HajjBulkConvert from '@/components/hajj/conversion/HajjBulkConvert';
import HajjBulkPackageRequest from '@/components/hajj/package-request/HajjBulkPackageRequest';
import HajjAddRegistration from '@/components/hajj/registration-add/HajjAddRegistration';
import PageTitle from '@/components/layout/PageTitle';
import { useHajjRegistrations } from '@/hooks/queries/useHajjDashboard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjSelection } from '@/hooks/useHajjSelection';

import HajjExportButton from './HajjExportButton';
import HajjListPagination from './HajjListPagination';
import HajjRegistrationsEmptyState, { type HajjEmptyKind } from './HajjRegistrationsEmptyState';
import HajjRegistrationsTable from './HajjRegistrationsTable';
import HajjSearchField from './HajjSearchField';
import HajjSeasonPicker from './HajjSeasonPicker';
import HajjStatusFilter from './HajjStatusFilter';

import type { HajjRegistrationListResult } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

const HTTP_NOT_FOUND = 404;
const PAGE_CLASS = 'mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8';

function emptyKindOf(
  result: HajjRegistrationListResult,
  { search, status }: Required<HajjListState>,
): HajjEmptyKind | null {
  if (!result.season) {
    return 'no-season';
  }
  if (result.rows.length > 0) {
    return null;
  }
  if (search) {
    return 'no-results';
  }
  if (status) {
    return 'no-status-results';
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
  state: Required<HajjListState>;
  onSelectSeason: (slug: string) => void;
  onSelectStatus: (status: HajjRegistrationStatus | null) => void;
  onSearch: (term: string) => void;
}

function ListToolbar(props: ListToolbarProps) {
  const { data, state, onSelectSeason, onSelectStatus, onSearch } = props;
  if (!data.season) {
    return null;
  }
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <HajjSeasonPicker
          seasons={data.seasons}
          selectedSlug={data.season.slug}
          onSelect={onSelectSeason}
        />
        <HajjStatusFilter value={state.status} onSelect={onSelectStatus} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <HajjSearchField value={state.search} onSearch={onSearch} />
        <HajjExportButton
          seasonSlug={data.season.slug}
          search={state.search}
          status={state.status}
          total={data.total}
        />
        <HajjAddRegistration seasonSlug={data.season.slug} />
        <HajjBulkPackageRequest seasonSlug={data.season.slug} />
      </div>
    </div>
  );
}

function useListNavigation(state: Required<HajjListState>) {
  const router = useRouter();
  const { season, search, status } = state;
  const searchTo = useCallback(
    (term: string) => router.replace(buildHajjListHref({ season, status, search: term })),
    [router, season, status],
  );
  return {
    onSearch: searchTo,
    onSelectSeason: (slug: string) =>
      router.push(buildHajjListHref({ season: slug, search, status })),
    onSelectStatus: (next: HajjRegistrationStatus | null) =>
      router.push(buildHajjListHref({ season, search, status: next })),
  };
}

function ListBody({
  data,
  state,
}: {
  data: HajjRegistrationListResult;
  state: Required<HajjListState>;
}) {
  const emptyKind = emptyKindOf(data, state);
  const selection = useHajjSelection(data.rows);
  const listState = {
    season: data.season?.slug ?? state.season,
    search: state.search,
    status: state.status,
  };
  return (
    <>
      <HajjBulkConvert
        selectedIds={selection.selected.map((row) => row.id)}
        onFinished={selection.clear}
      />
      {emptyKind ? (
        <HajjRegistrationsEmptyState kind={emptyKind} search={state.search} />
      ) : (
        <HajjRegistrationsTable rows={data.rows} selection={selection} />
      )}
      <HajjListPagination
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        state={listState}
      />
    </>
  );
}

export default function HajjRegistrationsPage() {
  useDashboardGuard();
  const translate = useTranslations('hajj.dashboard');
  const state = parseHajjListParams(useSearchParams());
  const { data, isPending, error } = useHajjRegistrations(state);
  const navigation = useListNavigation(state);

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return <LoadingSkeleton />;
  }
  if (!data) {
    return <LoadError />;
  }
  return (
    <Shell>
      <PageTitle
        title={translate('title')}
        subtitle={data.season ? translate('count', { count: data.total }) : undefined}
      />
      <ListToolbar data={data} state={state} {...navigation} />
      {/* The key drops the selection when the list shows something else. */}
      <ListBody
        key={[data.season?.slug, state.search, state.status, state.page].join('|')}
        data={data}
        state={state}
      />
    </Shell>
  );
}
