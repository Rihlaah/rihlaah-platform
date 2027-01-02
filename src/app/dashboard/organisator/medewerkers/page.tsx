'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { type StaffListRow, useStaff } from '@/hooks/queries/useStaff';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Translate } from '@/lib/i18n/translate';
import type { StaffRole } from '@/lib/types/staff';

interface SortOptions {
  field: string;
  direction: 'asc' | 'desc';
}

function getStaffSortValue(member: StaffListRow, field: string): string | null {
  if (field === 'first_name') {
    return member.first_name || null;
  }
  if (field === 'last_name') {
    return member.last_name || null;
  }
  if (field === 'email') {
    return member.email || null;
  }
  if (field === 'staff_role') {
    return member.staff_role;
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

function compareStaff(
  memberLeft: StaffListRow,
  memberRight: StaffListRow,
  options: SortOptions,
): number {
  const leftValue = getStaffSortValue(memberLeft, options.field);
  const rightValue = getStaffSortValue(memberRight, options.field);
  return compareNullableStrings(leftValue, rightValue, options.direction);
}

function filterStaffBySearch(staff: StaffListRow[], searchTerm: string): StaffListRow[] {
  if (!searchTerm.trim()) {
    return staff;
  }

  const search = searchTerm.toLowerCase().trim();

  return staff.filter((member) => {
    const first_name = (member.first_name || '').toLowerCase().trim();
    const last_name = (member.last_name || '').toLowerCase().trim();
    const email = (member.email || '').toLowerCase().trim();
    const mobile = (member.mobile || '').toLowerCase().trim();

    return (
      first_name.startsWith(search) ||
      last_name.startsWith(search) ||
      email.startsWith(search) ||
      mobile.startsWith(search)
    );
  });
}

function renderAvatarFallback(member: StaffListRow): React.ReactNode {
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gray-300 ${member.profile_photo_url ? 'hidden' : ''}`}
      style={{ display: member.profile_photo_url ? 'none' : 'flex' }}
    >
      <span className="text-xs font-medium text-gray-600">
        {member.first_name.charAt(0).toUpperCase()}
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

function renderAvatarCell(member: StaffListRow): React.ReactNode {
  return (
    <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-full">
      {member.profile_photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={member.profile_photo_url}
          alt={`${member.first_name} ${member.last_name}`}
          className="ph-no-capture h-full w-full object-cover"
          onError={handleImageError}
        />
      ) : null}
      {renderAvatarFallback(member)}
    </div>
  );
}

function renderGroepCell(member: StaffListRow, translate: Translate): React.ReactNode {
  if (member.staff_role === 'organizer' || member.staff_role === 'mobile_organizer') {
    return <span style={{ color: '#94a3b8' }}>-</span>;
  }
  if (member.activeGroupInfo) {
    return (
      <span className="text-gray-900">
        {`${member.activeGroupInfo.trip_name} - ${member.activeGroupInfo.group_name}`}
      </span>
    );
  }
  return <span style={{ color: '#94a3b8' }}>{translate('notLinked')}</span>;
}

function buildStaffColumns(
  translate: Translate,
  roleLabel: (role: StaffRole) => string,
): Column<StaffListRow>[] {
  return [
    { header: '', render: renderAvatarCell },
    {
      header: translate('columns.firstName'),
      render: (member) => (
        <span className="font-medium">
          <bdi>{member.first_name}</bdi>
        </span>
      ),
      sortable: true,
      field: 'first_name',
    },
    {
      header: translate('columns.lastName'),
      render: (member) => member.last_name,
      sortable: true,
      field: 'last_name',
    },
    {
      header: translate('columns.role'),
      render: (member) => roleLabel(member.staff_role),
      sortable: true,
      field: 'staff_role',
    },
    {
      header: translate('columns.email'),
      render: (member) => <span dir="ltr">{member.email}</span>,
      sortable: true,
      field: 'email',
    },
    {
      header: translate('columns.mobile'),
      render: (member) => <span dir="ltr">{member.mobile || '-'}</span>,
    },
    { header: translate('columns.group'), render: (member) => renderGroepCell(member, translate) },
  ];
}

function LoadingView(): React.ReactNode {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="medewerkers" />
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
      <OrganizerHeader currentPage="medewerkers" />
      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{message}</p>
        </div>
      </div>
    </div>
  );
}

interface StaffEmptyStateProps {
  sortedStaff: StaffListRow[];
  loading: boolean;
  searchTerm: string;
  staff: StaffListRow[];
}

// Mirrors ReizenPage's TripsEmptyState: isolating the branching here keeps it
// out of MedewerkersPage's own complexity count.
function StaffEmptyState({
  sortedStaff,
  loading,
  searchTerm,
  staff,
}: StaffEmptyStateProps): React.ReactNode {
  const translate = useTranslations('trips.guides.list');
  return (
    <>
      {sortedStaff.length === 0 && !loading && (
        <div className="py-12 text-center">
          {searchTerm.trim() && (
            <p className="text-base text-gray-500">{translate('emptySearch', { searchTerm })}</p>
          )}
          {!searchTerm.trim() && staff.length === 0 && (
            <p className="text-base text-gray-500">{translate('empty')}</p>
          )}
        </div>
      )}
    </>
  );
}

const DETAIL_PATHS: Record<Exclude<StaffRole, 'mobile_organizer'>, string> = {
  guide: '/dashboard/organisator/medewerkers',
  pilgrim: '/dashboard/organisator/pelgrims',
  organizer: '/dashboard/organisator/organisatoren',
};

// A mobile organizer has no page of their own: the actions are on "Mijn organisatie".
function detailHref(member: StaffListRow): string {
  if (member.staff_role === 'mobile_organizer') {
    return '/dashboard/organisator/mijn-organisatie';
  }
  return `${DETAIL_PATHS[member.staff_role]}/${member.id}`;
}

export default function MedewerkersPage() {
  const translate = useTranslations('trips.guides.list');
  const translateStaff = useTranslations('trips.guides.staff');
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const { data: user, isPending: userPending } = useCurrentUser();
  const {
    data: staff,
    isPending: staffPending,
    error: staffError,
  } = useStaff(user?.organization_id);
  const loading = userPending || staffPending;
  const pageError = staffError ? translate('loadFailed') : null;

  useDashboardGuard();

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredStaff = filterStaffBySearch(staff, searchTerm);

  const sortedStaff = sortField
    ? [...filteredStaff].sort((memberLeft, memberRight) =>
        compareStaff(memberLeft, memberRight, { field: sortField, direction: sortDirection }),
      )
    : filteredStaff;

  const columns = buildStaffColumns(translate, (role) => translateStaff(`roles.${role}`));

  const handleOpenMember = (member: StaffListRow) => {
    router.push(detailHref(member));
  };

  if (loading) {
    return <LoadingView />;
  }
  if (pageError) {
    return <ErrorView message={pageError} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="medewerkers" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <PageTitle
              title={translate('title')}
              subtitle={translate('count', { count: staff.length })}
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
              onClick={() => router.push('/dashboard/organisator/medewerkers/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              {translate('add')}
            </button>
          </div>
        </div>

        <OwnAppSignInNotice organizationId={user?.organization_id} />

        <DashboardTable
          maskRows
          data={sortedStaff}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handleOpenMember}
          loading={false}
        />

        <StaffEmptyState
          sortedStaff={sortedStaff}
          loading={loading}
          searchTerm={searchTerm}
          staff={staff}
        />
      </div>
    </div>
  );
}
