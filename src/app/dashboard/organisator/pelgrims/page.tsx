'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';

import type { Pilgrim, User } from '@/lib/types';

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
}

async function enrichPilgrimsWithTrips(
  basicPilgrims: PilgrimWithTrips[],
): Promise<PilgrimWithTrips[]> {
  if (basicPilgrims.length === 0) {
    return basicPilgrims;
  }

  const pilgrimIds = basicPilgrims.map((pilgrim) => pilgrim.id);

  const { data: tripData } = await supabase
    .from('trip_pilgrims')
    .select('pilgrim_id, trips ( trip_name, status )')
    .in('pilgrim_id', pilgrimIds);

  const tripsMap: Record<string, TripPilgrimEntry[]> = {};
  (tripData as TripPilgrimEntry[] | null)?.forEach((item) => {
    if (!tripsMap[item.pilgrim_id]) {
      tripsMap[item.pilgrim_id] = [];
    }
    tripsMap[item.pilgrim_id].push(item);
  });

  return basicPilgrims.map((pilgrim) => ({
    ...pilgrim,
    trip_pilgrims: tripsMap[pilgrim.id] || [],
  }));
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
          className="h-full w-full object-cover"
          unoptimized
          onError={() => setHasError(true)}
        />
      ) : (
        <AvatarFallback initial={initial} />
      )}
    </div>
  );
}

function renderTripPilgrimCell(pilgrim: PilgrimWithTrips) {
  const tripPilgrims = pilgrim.trip_pilgrims || [];
  const activeTrips = tripPilgrims.filter(
    (tripEntry) => tripEntry.trips && tripEntry.trips.status !== 'archived',
  );

  if (activeTrips.length > 0) {
    return activeTrips.map((tripEntry, idx) => (
      <div key={idx}>{tripEntry.trips?.trip_name || '-'}</div>
    ));
  }
  return '-';
}

export default function PelgrimsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const totalCountRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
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

        setUser(userData as User);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    totalCountRef.current = totalCount;
  }, [totalCount]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
      setPage(0);
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  const buildDataQuery = useCallback(
    (term: string | null) => {
      let dataQuery = supabase
        .from('pilgrims')
        .select('id, first_name, last_name, email, mobile, profile_photo_url, created_at')
        .eq('organization_id', user!.organization_id)
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

      if (term) {
        dataQuery = dataQuery.ilike('search_text', term);
      }

      if (sortField && ['first_name', 'last_name', 'email'].includes(sortField)) {
        dataQuery = dataQuery.order(sortField, { ascending: sortDirection === 'asc' });
      } else {
        dataQuery = dataQuery.order('created_at', { ascending: false });
      }

      return dataQuery;
    },
    [user, page, sortField, sortDirection],
  );

  const runBackgroundCount = useCallback(
    (organizationId: string, term: string | null, signal: AbortSignal) => {
      let countQuery = supabase
        .from('pilgrims')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId);

      if (term) {
        countQuery = countQuery.ilike('search_text', term);
      }

      countQuery.then(
        ({ count, error: supabaseError }) => {
          if (signal.aborted || supabaseError || count === null) {
            return;
          }
          setTotalCount(count);
          totalCountRef.current = count;
        },
        (err: unknown) => {
          if (err instanceof Error && err.name !== 'AbortError') {
            console.error('Count error:', err);
          }
        },
      );
    },
    [],
  );

  const loadAndEnrichPilgrims = useCallback(
    async (term: string | null, signal: AbortSignal): Promise<PilgrimWithTrips[] | null> => {
      const { data: basicPilgrims, error: supabaseError } = await buildDataQuery(term);
      if (signal.aborted) {
        return null;
      }
      if (supabaseError) {
        throw supabaseError;
      }
      const enriched = await enrichPilgrimsWithTrips((basicPilgrims || []) as PilgrimWithTrips[]);
      if (signal.aborted) {
        return null;
      }
      return enriched;
    },
    [buildDataQuery],
  );

  const fetchPilgrims = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    try {
      setLoading(true);
      const term = debouncedSearchTerm ? `%${debouncedSearchTerm}%` : null;
      const enrichedPilgrims = await loadAndEnrichPilgrims(term, signal);

      if (enrichedPilgrims === null) {
        return;
      }

      setPilgrims(enrichedPilgrims as Pilgrim[]);
      setLoading(false);

      const organizationId = user!.organization_id;
      const isFirstPageOrEmpty = page === 0 || totalCountRef.current === 0;
      if (isFirstPageOrEmpty && organizationId) {
        runBackgroundCount(organizationId, term, signal);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      console.error('Error fetching pilgrims:', err);
      setError('Er is een fout opgetreden bij het ophalen van de pelgrims.');
      setLoading(false);
    }
  }, [user, page, debouncedSearchTerm, loadAndEnrichPilgrims, runBackgroundCount]);

  useEffect(() => {
    if (!user) {
      return;
    }
    const timeoutId = setTimeout(() => {
      void fetchPilgrims();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [user, fetchPilgrims]);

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
      header: 'Voornaam',
      render: (pilgrim) => <span className="font-medium">{pilgrim.first_name}</span>,
      sortable: true,
      field: 'first_name',
    },
    {
      header: 'Achternaam',
      render: (pilgrim) => pilgrim.last_name,
      sortable: true,
      field: 'last_name',
    },
    {
      header: 'E-mailadres',
      render: (pilgrim) => pilgrim.email,
      sortable: true,
      field: 'email',
    },
    {
      header: 'Mobiel',
      render: (pilgrim) => pilgrim.mobile || '-',
    },
    {
      header: 'Reizen',
      render: renderTripPilgrimCell,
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

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="pelgrims" />
        <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="pelgrims" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <PageTitle title="Pelgrims" subtitle={`${totalCount} pelgrims`} />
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
              type="button"
              onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe pelgrim toevoegen
            </button>
          </div>
        </div>

        <DashboardTable
          data={pilgrims}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handlePilgrimClick}
          loading={false}
        />

        {pilgrims.length === 0 && !loading && (
          <div className="py-12 text-center">
            {searchTerm.trim() ? (
              <p className="text-base text-gray-500">
                Geen pelgrims gevonden voor &ldquo;{searchTerm}&rdquo;
              </p>
            ) : (
              <p className="text-base text-gray-500">Geen pelgrims gevonden</p>
            )}
          </div>
        )}

        {totalCount > PAGE_SIZE && (
          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setPage(page - 1)}
              disabled={page === 0}
              className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                page === 0
                  ? 'cursor-not-allowed bg-gray-200 text-gray-400'
                  : 'bg-yellow-400 text-white hover:bg-yellow-500'
              }`}
            >
              Vorige
            </button>
            <span className="font-medium text-gray-700">
              Pagina {page + 1} van {Math.ceil(totalCount / PAGE_SIZE)}
            </span>
            <button
              type="button"
              onClick={() => setPage(page + 1)}
              disabled={(page + 1) * PAGE_SIZE >= totalCount}
              className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                (page + 1) * PAGE_SIZE >= totalCount
                  ? 'cursor-not-allowed bg-gray-200 text-gray-400'
                  : 'bg-yellow-400 text-white hover:bg-yellow-500'
              }`}
            >
              Volgende
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
