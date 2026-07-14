'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import { type UserWithOrganization } from '@/lib/types/user';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';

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

interface TripRecord {
  trip_name: string;
  status: string;
}

interface GroupRecord {
  group_name: string;
  trip_id: string;
  trip: TripRecord | TripRecord[] | null;
}

interface SortOptions {
  field: string;
  direction: 'asc' | 'desc';
}

function resolveTrip(trip: TripRecord | TripRecord[] | null): TripRecord | null {
  if (!trip) {
    return null;
  }
  if (Array.isArray(trip)) {
    return trip[0] ?? null;
  }
  return trip;
}

function isActiveTrip(trip: TripRecord | null): boolean {
  return trip !== null && (trip.status === 'on_trip' || trip.status === 'planned');
}

async function fetchGroupsForGuide(guideId: string): Promise<GroupRecord[] | null> {
  const { data: groups, error: supabaseError } = await supabase
    .from('groups')
    .select(
      `
      group_name,
      trip_id,
      trip:trips(
        trip_name,
        status
      )
    `,
    )
    .eq('guide_id', guideId);

  if (supabaseError) {
    console.error('Error fetching groups for guide:', guideId, supabaseError);
    return null;
  }

  return groups as GroupRecord[];
}

function extractActiveGroupInfo(
  groups: GroupRecord[] | null,
): { trip_name: string; group_name: string } | null {
  if (!groups || groups.length === 0) {
    return null;
  }

  const activeGroup = groups.find((group) => {
    const trip = resolveTrip(group.trip);
    return isActiveTrip(trip);
  });

  if (!activeGroup) {
    return null;
  }

  const trip = resolveTrip(activeGroup.trip);
  if (!trip) {
    return null;
  }

  return { trip_name: trip.trip_name, group_name: activeGroup.group_name };
}

async function enrichGuideWithGroupInfo(guide: Guide): Promise<Guide> {
  const groups = await fetchGroupsForGuide(guide.id);
  return { ...guide, activeGroupInfo: extractActiveGroupInfo(groups) };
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
          className="h-full w-full object-cover"
          onError={handleImageError}
        />
      ) : null}
      {renderAvatarFallback(guide)}
    </div>
  );
}

function renderGroepCell(guide: Guide): React.ReactNode {
  if (guide.activeGroupInfo) {
    return (
      <span className="text-gray-900">
        {`${guide.activeGroupInfo.trip_name} - ${guide.activeGroupInfo.group_name}`}
      </span>
    );
  }
  return <span style={{ color: '#94a3b8' }}>Niet gekoppeld aan een actieve reisgroep</span>;
}

function buildGuideColumns(): Column<Guide>[] {
  return [
    { header: '', render: renderAvatarCell },
    {
      header: 'Voornaam',
      render: (guide) => <span className="font-medium">{guide.first_name}</span>,
      sortable: true,
      field: 'first_name',
    },
    {
      header: 'Achternaam',
      render: (guide) => guide.last_name,
      sortable: true,
      field: 'last_name',
    },
    { header: 'E-mailadres', render: (guide) => guide.email, sortable: true, field: 'email' },
    { header: 'Mobiel', render: (guide) => guide.mobile || '-' },
    { header: 'Groep', render: renderGroepCell },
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

export default function BegeleidersPage() {
  const [user, setUser] = useState<UserWithOrganization | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    const resolveAuthUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }

        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };

    resolveAuthUser();
  }, [router]);

  const fetchGuides = useCallback(async () => {
    if (!user) {
      return;
    }

    try {
      setLoading(true);
      const { data, error: supabaseError } = await supabase
        .from('guides')
        .select(
          `
          id,
          first_name,
          last_name,
          email,
          mobile,
          profile_photo_url,
          group_id
        `,
        )
        .eq('organization_id', user.organization_id);

      if (supabaseError) {
        throw supabaseError;
      }

      const guidesWithGroupInfo = await Promise.all(
        (data || []).map((guide) => enrichGuideWithGroupInfo(guide as Guide)),
      );

      setGuides(guidesWithGroupInfo);
    } catch (err: unknown) {
      console.error('Error fetching guides:', err);
      setPageError('Er is een fout opgetreden bij het ophalen van de begeleiders.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchGuides();
    }
  }, [user, fetchGuides]);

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

  const columns = buildGuideColumns();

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
            <PageTitle title="Begeleiders" subtitle={`${guides.length} begeleiders`} />
          </div>

          <div className="flex items-center space-x-4">
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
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
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 pr-3 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            <button
              onClick={() => router.push('/dashboard/organisator/begeleiders/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe begeleider toevoegen
            </button>
          </div>
        </div>

        <DashboardTable
          data={sortedGuides}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handleEditGuide}
          loading={false}
        />

        {sortedGuides.length === 0 && !loading && (
          <div className="py-12 text-center">
            {searchTerm.trim() && (
              <p className="text-base text-gray-500">
                Geen begeleiders gevonden die beginnen met &quot;{searchTerm}&quot;
              </p>
            )}
            {!searchTerm.trim() && guides.length === 0 && (
              <p className="text-base text-gray-500">Geen begeleiders gevonden</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
