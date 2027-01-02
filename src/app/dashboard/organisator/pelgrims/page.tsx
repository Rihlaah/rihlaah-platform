'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { mapPersonTypeLabelToDependentLabel } from '@/lib/utils/dependent-pilgrim-label';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { usePilgrims, usePilgrimsCount } from '@/hooks/queries/usePilgrims';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Pilgrim } from '@/lib/types';

const PAGE_SIZE = 50;

interface TripInfo {
  trip_name: string;
  status: string;
}

interface TripPilgrimEntry {
  pilgrim_id: string;
  trips: TripInfo | null;
}

interface PilgrimWithTrips extends Pilgrim {
  trip_pilgrims?: TripPilgrimEntry[];
  // Absent = not a dependent (no badge). Present (incl. null) = dependent.
  dependent_person_type_label?: string | null;
}

function paginationButtonClass(disabled: boolean): string {
  return `rounded-lg px-4 py-2 font-medium transition-colors ${
    disabled
      ? 'cursor-not-allowed bg-gray-200 text-gray-400'
      : 'bg-yellow-400 text-on-brand hover:bg-yellow-500'
  }`;
}

function AvatarFallback({ initial }: { initial: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-gray-300">
      <span className="text-xs font-medium text-gray-600">{initial}</span>
    </div>
  );
}

function PilgrimAvatar({ pilgrim }: { pilgrim: Pilgrim }) {
  const [hasError, setHasError] = useState(false);
  const initial = pilgrim.first_name.charAt(0).toUpperCase();

  return (
    <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-full">
      {pilgrim.profile_photo_url && !hasError ? (
        <Image
          src={pilgrim.profile_photo_url}
          alt={`${pilgrim.first_name} ${pilgrim.last_name}`}
          width={32}
          height={32}
          className="ph-no-capture h-full w-full object-cover"
          unoptimized
          onError={() => setHasError(true)}
        />
      ) : (
        <AvatarFallback initial={initial} />
      )}
    </div>
  );
}

function DependentBadge({ personTypeLabel }: { personTypeLabel: string | null | undefined }) {
  const translate = useTranslations('pilgrims.dependent');
  return (
    <span className="inline-flex rounded-full bg-amber-100 px-2 text-xs leading-5 font-semibold text-amber-800">
      {translate(mapPersonTypeLabelToDependentLabel(personTypeLabel))}
    </span>
  );
}

/** Card #869: someone who works for the organization and travels along. */
function StaffLabel() {
  const translate = useTranslations('pilgrims.list');
  return (
    <span className="ms-2 inline-flex rounded-full bg-blue-100 px-2 text-xs leading-5 font-semibold text-blue-800">
      {translate('travelStaff')}
    </span>
  );
}

// Long names wrap inside their cell instead of stretching the table.
const LONG_TEXT_COLUMN_CLASS = 'max-w-xs whitespace-normal break-words';

function PilgrimEmailCell({ pilgrim }: { pilgrim: PilgrimWithTrips }) {
  const isDependent = pilgrim.dependent_person_type_label !== undefined;

  if (isDependent) {
    return <DependentBadge personTypeLabel={pilgrim.dependent_person_type_label} />;
  }

  return <bdi>{pilgrim.email}</bdi>;
}

function renderTripPilgrimCell(pilgrim: PilgrimWithTrips) {
  const tripPilgrims = pilgrim.trip_pilgrims || [];
  const activeTrips = tripPilgrims.filter(
    (tripEntry) => tripEntry.trips && tripEntry.trips.status !== 'archived',
  );

  if (activeTrips.length > 0) {
    return activeTrips.map((tripEntry, idx) => (
      <div key={idx}>
        <bdi>{tripEntry.trips?.trip_name || '-'}</bdi>
      </div>
    ));
  }
  return '-';
}

export default function PelgrimsPage() {
  const translate = useTranslations('pilgrims.list');
  const translateCommon = useTranslations('common');
  const { data: user } = useCurrentUser();
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const router = useRouter();

  useDashboardGuard();

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(0);
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  const organizationId = user?.organization_id;

  const {
    data: pilgrims,
    isPending: loading,
    isError,
  } = usePilgrims({
    organizationId,
    page,
    search: debouncedSearchTerm,
    sortField,
    sortDirection,
  });

  const { data: totalCount = 0 } = usePilgrimsCount(organizationId, debouncedSearchTerm);
  const pilgrimResults = pilgrims ?? [];

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const columns: Column<PilgrimWithTrips>[] = [
    {
      header: '',
      render: (pilgrim) => <PilgrimAvatar pilgrim={pilgrim} />,
    },
    {
      header: translate('columns.firstName'),
      render: (pilgrim) => (
        <span className="font-medium">
          <bdi>{pilgrim.first_name}</bdi>
        </span>
      ),
      className: LONG_TEXT_COLUMN_CLASS,
      sortable: true,
      field: 'first_name',
    },
    {
      header: translate('columns.lastName'),
      render: (pilgrim) => (
        <>
          {pilgrim.last_name}
          {pilgrim.is_staff && <StaffLabel />}
        </>
      ),
      className: LONG_TEXT_COLUMN_CLASS,
      sortable: true,
      field: 'last_name',
    },
    {
      header: translate('columns.email'),
      render: (pilgrim) => <PilgrimEmailCell pilgrim={pilgrim} />,
      sortable: true,
      field: 'email',
    },
    {
      header: translate('columns.mobile'),
      render: (pilgrim) => (pilgrim.mobile ? <bdi>{pilgrim.mobile}</bdi> : '-'),
    },
    {
      header: translate('columns.trips'),
      render: renderTripPilgrimCell,
      className: LONG_TEXT_COLUMN_CLASS,
      sortable: true,
      field: 'reizen',
    },
  ];

  const handlePilgrimClick = (pilgrim: PilgrimWithTrips) => {
    router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white shadow">
              <div className="h-12 rounded-t-lg bg-gray-200"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 border-b border-gray-200 bg-gray-100"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{translate('loadFailed')}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <PageTitle
              title={translate('title')}
              subtitle={translate('count', { count: totalCount })}
            />
          </div>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
                <svg
                  className="h-5 w-5 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                placeholder={translate('searchPlaceholder')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full rounded-lg border border-gray-300 py-2 ps-10 pe-3 focus:border-transparent focus:ring-2 focus:ring-yellow-400 sm:w-64"
              />
            </div>

            <button
              type="button"
              onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
              className="text-on-brand rounded-lg bg-yellow-400 px-6 py-2 font-medium transition-colors hover:bg-yellow-500"
            >
              {translate('addNew')}
            </button>
          </div>
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

        <DashboardTable
          maskRows
          data={pilgrimResults}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handlePilgrimClick}
          loading={false}
        />

        {pilgrimResults.length === 0 && (
          <div className="py-12 text-center">
            {searchTerm.trim() ? (
              <p className="text-base text-gray-500">
                {translate('noResultsFor', { term: searchTerm })}
              </p>
            ) : (
              <p className="text-base text-gray-500">{translate('noResults')}</p>
            )}
          </div>
        )}

        {totalCount > PAGE_SIZE && (
          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setPage(page - 1)}
              disabled={page === 0}
              className={paginationButtonClass(page === 0)}
            >
              {translateCommon('pagination.previous')}
            </button>
            <span className="font-medium text-gray-700">
              {translate('pageOf', {
                page: page + 1,
                total: Math.ceil(totalCount / PAGE_SIZE),
              })}
            </span>
            <button
              type="button"
              onClick={() => setPage(page + 1)}
              disabled={(page + 1) * PAGE_SIZE >= totalCount}
              className={paginationButtonClass((page + 1) * PAGE_SIZE >= totalCount)}
            >
              {translateCommon('pagination.next')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
