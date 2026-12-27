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
import { useHajjRegistrations } from '@/hooks/queries/useHajjDashboard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useHajjListActions } from '@/hooks/useHajjListActions';
import { useHajjSelection } from '@/hooks/useHajjSelection';

import HajjListDialog from './HajjListDialog';
import HajjListHeader from './HajjListHeader';
import HajjListPagination from './HajjListPagination';
import HajjOpenRequestsBar from './HajjOpenRequestsBar';
import HajjOutsideResults from './HajjOutsideResults';
import HajjRegistrationsEmptyState, { type HajjEmptyKind } from './HajjRegistrationsEmptyState';
import HajjRegistrationsTable from './HajjRegistrationsTable';
import HajjSearchField from './HajjSearchField';
import HajjSelectionBar from './HajjSelectionBar';
import HajjViewTabs from './HajjViewTabs';

import type { HajjRegistrationListResult } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const HTTP_NOT_FOUND = 404;
const PAGE_CLASS = 'mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8';

/** The tabs of registrations that are finished with. */
const CLOSED_TABS = ['converted', 'cancelled'] as const;

function emptyKindOf(
  { rows, page, counts }: HajjRegistrationListResult,
  { search }: HajjListState,
): HajjEmptyKind | null {
  if (rows.length > 0) {
    return null;
  }
  if (search) {
    return 'no-results';
  }
  if (page > 1) {
    return 'empty-page';
  }
  return counts.all?.registrations ? 'no-status-results' : 'no-registrations';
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

function useListNavigation(state: Required<HajjListState>) {
  const router = useRouter();
  const { season, search, view } = state;
  // Without the page: another choice starts at the first one.
  const onSearch = useCallback(
    (term: string) => router.replace(buildHajjListHref({ season, view, search: term })),
    [router, season, view],
  );
  return {
    onSearch,
    onSelectSeason: (slug: string) =>
      router.push(buildHajjListHref({ season: slug, search, view })),
  };
}

interface ListProps {
  data: HajjRegistrationListResult;
  state: Required<HajjListState>;
}

/** How many registrations of the shown tab can be picked: the closed ones cannot. */
function selectableTotalOf({ data, state }: ListProps): number {
  const closed = CLOSED_TABS.reduce(
    (count, tab) => count + (data.counts[tab]?.registrations ?? 0),
    0,
  );
  return state.view === 'all' ? data.total - closed : data.total;
}

function ActionBar({ data, state, selection, actions }: ListProps & ListTools) {
  const selectAll = async () => {
    const rows = await actions.loadView(state.view, state.search);
    selection.add(rows ?? []);
  };
  if (selection.selected.length === 0) {
    return <HajjOpenRequestsBar counts={data.counts} actions={actions} />;
  }
  return (
    <HajjSelectionBar
      selection={selection}
      actions={actions}
      selectableTotal={selectableTotalOf({ data, state })}
      onSelectAll={() => void selectAll()}
    />
  );
}

interface ListTools {
  selection: ReturnType<typeof useHajjSelection>;
  actions: ReturnType<typeof useHajjListActions>;
}

function ListCard({
  data,
  state,
  selection,
  onSearch,
}: ListProps & Pick<ListTools, 'selection'> & { onSearch: (term: string) => void }) {
  const emptyKind = emptyKindOf(data, state);
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow-sm">
      <div className="flex flex-col gap-2 p-5">
        <HajjSearchField value={state.search} onSearch={onSearch} />
        <HajjOutsideResults state={state} counts={data.counts} />
      </div>
      {emptyKind ? (
        <HajjRegistrationsEmptyState kind={emptyKind} search={state.search} />
      ) : (
        <HajjRegistrationsTable rows={data.rows} selection={selection} />
      )}
    </div>
  );
}

function List(props: ListProps & { onSearch: (term: string) => void }) {
  const { data, state } = props;
  const selection = useHajjSelection(data.rows);
  const actions = useHajjListActions(state.season ?? '');
  return (
    <>
      <ActionBar data={data} state={state} selection={selection} actions={actions} />
      {actions.error && (
        <p role="alert" className="mb-4 font-medium text-red-700">
          {actions.error}
        </p>
      )}
      <ListCard {...props} selection={selection} />
      <HajjListPagination
        total={data.total}
        page={data.page}
        pageSize={data.pageSize}
        state={state}
      />
      <HajjListDialog actions={actions} onFinished={selection.clear} />
    </>
  );
}

export default function HajjRegistrationsPage() {
  useDashboardGuard();
  const requested = parseHajjListParams(useSearchParams());
  const { data, isPending, error } = useHajjRegistrations(requested);
  const { onSearch, onSelectSeason } = useListNavigation(requested);

  if (error instanceof HajjDashboardHttpError && error.status === HTTP_NOT_FOUND) {
    notFound();
  }
  if (isPending) {
    return <LoadingSkeleton />;
  }
  if (!data) {
    return <LoadError />;
  }
  const state = { ...requested, season: data.season?.slug ?? requested.season };
  return (
    <Shell>
      <HajjListHeader data={data} state={state} onSelectSeason={onSelectSeason} />
      {data.season ? (
        <>
          <HajjViewTabs state={state} counts={data.counts} />
          {/* The key drops the selection when the list shows something else. */}
          <List key={JSON.stringify(state)} data={data} state={state} onSearch={onSearch} />
        </>
      ) : (
        <HajjRegistrationsEmptyState kind="no-season" />
      )}
    </Shell>
  );
}
