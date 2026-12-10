'use client';

import { useCallback } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { buildHajjListHref, parseHajjListParams } from '@/lib/utils/hajj-dashboard-paths';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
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

function countLabel(total: number): string {
  return total === 1 ? '1 aanmelding' : `${total} aanmeldingen`;
}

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
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="hadj" />
      <div className={PAGE_CLASS}>{children}</div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <Shell>
      <div role="status" aria-label="Laden" className="animate-pulse">
        <div className="mb-6 h-8 w-1/4 rounded bg-gray-200" />
        <div className="h-64 rounded-lg bg-gray-100" />
      </div>
    </Shell>
  );
}

function LoadError() {
  return (
    <Shell>
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-red-800">
          Er is een fout opgetreden bij het ophalen van de aanmeldingen.
        </p>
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
      <PageTitle title="Hadj" subtitle={data.season ? countLabel(data.total) : undefined} />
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
