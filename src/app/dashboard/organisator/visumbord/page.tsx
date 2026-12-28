'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import {
  applyPendingMoves,
  filterBoardRows,
  groupBoardRowsByTrip,
  pilgrimFullName,
} from '@/lib/visa/visa-board-logic';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useVisaBoard } from '@/hooks/queries/useVisaBoard';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useVisaText } from '@/hooks/useVisaText';

import ApproveVisaDialog from './ApproveVisaDialog';
import TripSection from './TripSection';
import { usePilgrimHighlight } from './use-pilgrim-highlight';
import { useTripSections } from './use-trip-sections';
import { useVisaBoardActions } from './use-visa-board-actions';
import VisaBoardHeader from './VisaBoardHeader';

import type { VisaBoardActions } from './use-visa-board-actions';
import type { UserWithOrganization } from '@/lib/types/user';
import type { VisaBoardRow, VisaBoardTrip } from '@/lib/types/visa-board';
import type { VisaBoardFilters } from '@/lib/visa/visa-board-logic';

const SKELETON_SECTIONS = [1, 2];

function resolveOrganizationId(user: UserWithOrganization | null | undefined): string | null {
  return user?.organization_id ?? null;
}

function resolveIsOrganizer(user: UserWithOrganization | null | undefined): boolean {
  return user?.role?.includes('organizer') ?? false;
}

function BoardSkeleton() {
  const { translate } = useVisaText();
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label={translate('loading')}>
      {SKELETON_SECTIONS.map((key) => (
        <div key={key} className="animate-pulse rounded-xl bg-white p-6 shadow-sm">
          <div className="mb-4 h-6 w-1/3 rounded bg-gray-200" />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="h-40 rounded-xl bg-gray-100" />
            <div className="h-40 rounded-xl bg-gray-100" />
            <div className="h-40 rounded-xl bg-gray-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function BoardError() {
  const { translate } = useVisaText();
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{translate('loadError')}</p>
    </div>
  );
}

function NoTripsState() {
  const { translate } = useVisaText();
  return (
    <div className="rounded-xl bg-white p-10 text-center shadow-sm">
      <p className="text-gray-700">{translate('noTrips')}</p>
      <Link
        href="/dashboard/organisator/reizen"
        className="mt-4 inline-block rounded-lg bg-yellow-400 px-4 py-2 font-medium text-gray-900 hover:bg-yellow-500"
      >
        {translate('toTrips')}
      </Link>
    </div>
  );
}

function useBoardTrips(rows: VisaBoardRow[], filters: VisaBoardFilters, actions: VisaBoardActions) {
  return useMemo(() => {
    const effectiveRows = applyPendingMoves(rows, actions.pendingMoves);
    const visibleById = new Map(
      groupBoardRowsByTrip(filterBoardRows(effectiveRows, filters)).map((trip) => [
        trip.tripId,
        trip,
      ]),
    );
    return groupBoardRowsByTrip(effectiveRows).map((trip) => ({
      trip,
      visibleTrip: visibleById.get(trip.tripId) ?? null,
    }));
  }, [rows, filters, actions.pendingMoves]);
}

function BoardDialogs({ actions }: { actions: VisaBoardActions }) {
  const { approveTarget, rejectTarget } = actions;
  const { translate, locale } = useVisaText();
  return (
    <>
      {approveTarget && (
        <ApproveVisaDialog
          key={approveTarget.trip_pilgrim_id}
          row={approveTarget}
          onSubmit={actions.submitApproval}
          onCancel={actions.closeApprove}
        />
      )}
      <ConfirmationModal
        isOpen={rejectTarget !== null}
        title={translate('reject.title')}
        message={translate('reject.message', {
          name: rejectTarget ? isolateLeftToRight(pilgrimFullName(rejectTarget), locale) : '',
        })}
        confirmButtonText={translate('reject.confirm')}
        destructive
        onConfirm={() => void actions.confirmReject()}
        onCancel={actions.cancelReject}
      />
    </>
  );
}

function TripSections(props: {
  entries: { trip: VisaBoardTrip; visibleTrip: VisaBoardTrip | null }[];
  actions: VisaBoardActions;
}) {
  const searchParams = useSearchParams();
  const trips = useMemo(() => props.entries.map((entry) => entry.trip), [props.entries]);
  const deepLinkTripId = searchParams.get('trip');
  const sections = useTripSections(trips, deepLinkTripId);
  usePilgrimHighlight({
    tripId: deepLinkTripId,
    pilgrimId: searchParams.get('pilgrim'),
    isTripExpanded: deepLinkTripId !== null && sections.isExpanded(deepLinkTripId),
  });
  return (
    <div className="flex flex-col gap-6">
      {props.entries.map(({ trip, visibleTrip }) => (
        <TripSection
          key={trip.tripId}
          trip={trip}
          visibleTrip={visibleTrip}
          isExpanded={sections.isExpanded(trip.tripId)}
          onToggle={() => sections.toggle(trip.tripId)}
          actions={props.actions}
        />
      ))}
    </div>
  );
}

function VisaBoardBody({ organizationId }: { organizationId: string | null }) {
  const [filters, setFilters] = useState<VisaBoardFilters>({ search: '', attentionOnly: false });
  const boardQuery = useVisaBoard(organizationId);
  const actions = useVisaBoardActions();
  const entries = useBoardTrips(boardQuery.data ?? [], filters, actions);

  const renderContent = () => {
    if (boardQuery.isError) {
      return <BoardError />;
    }
    if (boardQuery.isPending) {
      return <BoardSkeleton />;
    }
    return entries.length === 0 ? (
      <NoTripsState />
    ) : (
      <TripSections entries={entries} actions={actions} />
    );
  };

  return (
    <>
      <VisaBoardHeader
        search={filters.search}
        onSearchChange={(search) => setFilters((previous) => ({ ...previous, search }))}
        attentionOnly={filters.attentionOnly}
        onAttentionOnlyChange={(attentionOnly) =>
          setFilters((previous) => ({ ...previous, attentionOnly }))
        }
      />
      {renderContent()}
      <BoardDialogs actions={actions} />
    </>
  );
}

function VisumbordContent() {
  const { data: currentUser } = useCurrentUser();
  useDashboardGuard(resolveIsOrganizer(currentUser));

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="visumbord" />
      <PageContainer as="main">
        <VisaBoardBody organizationId={resolveOrganizationId(currentUser)} />
      </PageContainer>
    </div>
  );
}

export default function VisumbordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <VisumbordContent />
    </Suspense>
  );
}
