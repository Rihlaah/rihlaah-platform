'use client';

import { useCallback } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { HAJJ_REQUEST_STEPS } from '@/lib/services/hajj-dashboard/registration-status';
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
import HajjStepFilters from './HajjStepFilters';

import type { HajjRegistrationListResult } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjListFilter } from '@/lib/services/hajj-dashboard/list-filters';

const HTTP_NOT_FOUND = 404;
const PAGE_CLASS = 'mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8';

function emptyKindOf(
  result: HajjRegistrationListResult,
  { search, status, packageReported, detailsState }: Required<HajjListState>,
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
  if (packageReported !== null || detailsState) {
    return 'no-filter-results';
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
  onFilter: (change: Partial<HajjListFilter>) => void;
  onSearch: (term: string) => void;
}

function ListToolbar(props: ListToolbarProps) {
  const { data, state, onSelectSeason, onFilter, onSearch } = props;
  const { status, packageReported, detailsState } = state;
  const filter = { status, packageReported, detailsState };
  const season = data.season;
  if (!season) {
    return null;
  }
  return (
    <div className="mb-6 flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <HajjSeasonPicker
          seasons={data.seasons}
          selectedSlug={season.slug}
          onSelect={onSelectSeason}
        />
        <HajjStatusFilter value={status} onSelect={(next) => onFilter({ status: next })} />
        <HajjStepFilters filter={filter} onSelect={onFilter} />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start">
        <HajjSearchField value={state.search} onSearch={onSearch} />
        <HajjExportButton
          seasonSlug={season.slug}
          search={state.search}
          {...filter}
          total={data.total}
        />
        <HajjAddRegistration seasonSlug={season.slug} />
        {HAJJ_REQUEST_STEPS.map((step) => (
          <HajjBulkPackageRequest key={step} seasonSlug={season.slug} step={step} />
        ))}
      </div>
    </div>
  );
}

function useListNavigation(state: Required<HajjListState>) {
  const router = useRouter();
  const { season, search, status, packageReported, detailsState } = state;
  const searchTo = useCallback(
    (term: string) =>
      router.replace(
        buildHajjListHref({ season, status, packageReported, detailsState, search: term }),
      ),
    [router, season, status, packageReported, detailsState],
  );
  // Without the page: another choice starts at the first one.
  const filter = { status, packageReported, detailsState };
  return {
    onSearch: searchTo,
    onSelectSeason: (slug: string) =>
      router.push(buildHajjListHref({ season: slug, search, ...filter })),
    onFilter: (change: Partial<HajjListFilter>) =>
      router.push(buildHajjListHref({ season, search, ...filter, ...change })),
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
  const listState = { ...state, season: data.season?.slug ?? state.season };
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
      <ListBody key={JSON.stringify([data.season?.slug, state])} data={data} state={state} />
    </Shell>
  );
}
