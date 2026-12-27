'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useGuides } from '@/hooks/queries/useGuides';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';

interface Guide {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  profile_photo_url: string | null;
  group_id: string | null;
  activeGroupInfo?: {
    trip_name: string;
    group_name: string;
  } | null;
}

interface SortOptions {
  field: string;
  direction: 'asc' | 'desc';
}

function getGuideSortValue(guide: Guide, field: string): string | null {
  if (field === 'first_name') {
    return guide.first_name || null;
  }
  if (field === 'last_name') {
    return guide.last_name || null;
  }
  if (field === 'email') {
    return guide.email || null;
  }
  return null;
}

function compareNullableStrings(
  leftValue: string | null,
  rightValue: string | null,
  direction: 'asc' | 'desc',
): number {
  if (!leftValue && !rightValue) {
    return 0;
  }
  if (!leftValue) {
    return 1;
  }
  if (!rightValue) {
    return -1;
  }

  const left = leftValue.toLowerCase();
  const right = rightValue.toLowerCase();

  if (left < right) {
    return direction === 'asc' ? -1 : 1;
  }
  if (left > right) {
    return direction === 'asc' ? 1 : -1;
  }
  return 0;
}

function compareGuides(guideLeft: Guide, guideRight: Guide, options: SortOptions): number {
  const leftValue = getGuideSortValue(guideLeft, options.field);
  const rightValue = getGuideSortValue(guideRight, options.field);
  return compareNullableStrings(leftValue, rightValue, options.direction);
}

function filterGuidesBySearch(guides: Guide[], searchTerm: string): Guide[] {
  if (!searchTerm.trim()) {
    return guides;
  }

  const search = searchTerm.toLowerCase().trim();

  return guides.filter((guide) => {
    const first_name = (guide.first_name || '').toLowerCase().trim();
    const last_name = (guide.last_name || '').toLowerCase().trim();
    const email = (guide.email || '').toLowerCase().trim();
    const mobile = (guide.mobile || '').toLowerCase().trim();

    return (
      first_name.startsWith(search) ||
      last_name.startsWith(search) ||
      email.startsWith(search) ||
      mobile.startsWith(search)
    );
  });
}

function renderAvatarFallback(guide: Guide): React.ReactNode {
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gray-300 ${guide.profile_photo_url ? 'hidden' : ''}`}
      style={{ display: guide.profile_photo_url ? 'none' : 'flex' }}
    >
      <span className="text-xs font-medium text-gray-600">
        {guide.first_name.charAt(0).toUpperCase()}
      </span>
    </div>
  );
}

function handleImageError(event: React.SyntheticEvent<HTMLImageElement>): void {
  event.currentTarget.style.display = 'none';
  const fallback = event.currentTarget.nextElementSibling as HTMLElement;
  if (fallback) {
    fallback.style.display = 'flex';
  }
}

function renderAvatarCell(guide: Guide): React.ReactNode {
  return (
    <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-full">
      {guide.profile_photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={guide.profile_photo_url}
          alt={`${guide.first_name} ${guide.last_name}`}
          className="ph-no-capture h-full w-full object-cover"
          onError={handleImageError}
        />
      ) : null}
      {renderAvatarFallback(guide)}
    </div>
  );
}

function renderGroepCell(guide: Guide, translate: Translate): React.ReactNode {
  if (guide.activeGroupInfo) {
    return (
      <span className="text-gray-900">
        {`${guide.activeGroupInfo.trip_name} - ${guide.activeGroupInfo.group_name}`}
      </span>
    );
  }
  return <span style={{ color: '#94a3b8' }}>{translate('notLinked')}</span>;
}

function buildGuideColumns(translate: Translate): Column<Guide>[] {
  return [
    { header: '', render: renderAvatarCell },
    {
      header: translate('columns.firstName'),
      render: (guide) => (
        <span className="font-medium">
          <bdi>{guide.first_name}</bdi>
        </span>
      ),
      sortable: true,
      field: 'first_name',
    },
    {
      header: translate('columns.lastName'),
      render: (guide) => guide.last_name,
      sortable: true,
      field: 'last_name',
    },
    {
      header: translate('columns.email'),
      render: (guide) => <span dir="ltr">{guide.email}</span>,
      sortable: true,
      field: 'email',
    },
    {
      header: translate('columns.mobile'),
      render: (guide) => <span dir="ltr">{guide.mobile || '-'}</span>,
    },
    { header: translate('columns.group'), render: (guide) => renderGroepCell(guide, translate) },
  ];
}

function LoadingView(): React.ReactNode {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />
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

function ErrorView({ message }: { message: string }): React.ReactNode {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />
      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{message}</p>
        </div>
      </div>
    </div>
  );
}

interface BegeleidersEmptyStateProps {
  sortedGuides: Guide[];
  loading: boolean;
  searchTerm: string;
  guides: Guide[];
}

// Mirrors ReizenPage's TripsEmptyState: isolating the branching here keeps it
// out of BegeleidersPage's own complexity count.
function BegeleidersEmptyState({
  sortedGuides,
  loading,
  searchTerm,
  guides,
}: BegeleidersEmptyStateProps): React.ReactNode {
  const translate = useTranslations('trips.guides.list');
  return (
    <>
      {sortedGuides.length === 0 && !loading && (
        <div className="py-12 text-center">
          {searchTerm.trim() && (
            <p className="text-base text-gray-500">{translate('emptySearch', { searchTerm })}</p>
          )}
          {!searchTerm.trim() && guides.length === 0 && (
            <p className="text-base text-gray-500">{translate('empty')}</p>
          )}
        </div>
      )}
    </>
  );
}

export default function BegeleidersPage() {
  const translate = useTranslations('trips.guides.list');
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const { data: user, isPending: userPending } = useCurrentUser();
  const {
    data: guidesData,
    isPending: guidesPending,
    error: guidesError,
  } = useGuides(user?.organization_id);
  const guides = (guidesData ?? []) as Guide[];
  const loading = userPending || guidesPending;
  const pageError = guidesError ? translate('loadFailed') : null;

  useDashboardGuard();

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredGuides = filterGuidesBySearch(guides, searchTerm);

  const sortedGuides = sortField
    ? [...filteredGuides].sort((guideLeft, guideRight) =>
        compareGuides(guideLeft, guideRight, { field: sortField, direction: sortDirection }),
      )
    : filteredGuides;

  const columns = buildGuideColumns(translate);

  const handleEditGuide = (guide: Guide) => {
    router.push(`/dashboard/organisator/begeleiders/${guide.id}`);
  };

  if (loading) {
    return <LoadingView />;
  }
  if (pageError) {
    return <ErrorView message={pageError} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="begeleiders" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <PageTitle
              title={translate('title')}
              subtitle={translate('count', { count: guides.length })}
            />
          </div>

          <div className="flex items-center space-x-4 rtl:space-x-reverse">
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
                placeholder={translate('search')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 ps-10 pe-3 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            <button
              onClick={() => router.push('/dashboard/organisator/begeleiders/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              {translate('add')}
            </button>
          </div>
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

        <DashboardTable
          maskRows
          data={sortedGuides}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handleEditGuide}
          loading={false}
        />

        <BegeleidersEmptyState
          sortedGuides={sortedGuides}
          loading={loading}
          searchTerm={searchTerm}
          guides={guides}
        />
      </div>
    </div>
  );
}
