'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageTitle from '@/components/layout/PageTitle';

import type { Pilgrim } from '@/lib/types';

const PAGE_SIZE = 50;

export default function PelgrimsPage() {
  const [user, setUser] = useState<any>(null);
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

        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  // Synchroniseer totalCountRef met totalCount
  useEffect(() => {
    totalCountRef.current = totalCount;
  }, [totalCount]);

  // Debounce searchTerm naar debouncedSearchTerm
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm);
    }, 300); // Wacht 300ms na de laatste toetsaanslag

    return () => {
      clearTimeout(handler);
    };
  }, [searchTerm]);

  // Reset pagina wanneer debouncedSearchTerm verandert
  useEffect(() => {
    setPage(0);
  }, [debouncedSearchTerm]);

  const fetchPilgrims = useCallback(async () => {
    // 1. Annuleer vorig lopend request (belangrijk voor snel typen)
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    // Maak nieuwe controller
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    try {
      setLoading(true);

      const term = debouncedSearchTerm ? `%${debouncedSearchTerm}%` : null;

      // --- FASE 1: DATA OPHALEN (Snel) ---
      // We wachten hierop, want dit moet de gebruiker direct zien
      let dataQuery = supabase
        .from('pilgrims')
        .select('id, voornaam, achternaam, email, mobiel, profielfoto_url, created_at')
        .eq('organisatie_id', user.organisatie_id)
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

      // Gebruik de snelle search_text kolom
      if (term) {
        dataQuery = dataQuery.ilike('search_text', term);
      }

      // Sortering
      if (sortField && ['voornaam', 'achternaam', 'email'].includes(sortField)) {
        dataQuery = dataQuery.order(sortField, { ascending: sortDirection === 'asc' });
      } else {
        dataQuery = dataQuery.order('created_at', { ascending: false });
      }

      // Execute Data Query
      const { data: basicPilgrims, error: dataError } = await dataQuery;

      // Check abort voordat we verder gaan
      if (signal.aborted) {
        return;
      }

      if (dataError) {
        throw dataError;
      }

      // --- FASE 1.5: HYDRATION (Reizen ophalen) ---
      let enrichedPilgrims = (basicPilgrims || []) as any[];

      if (enrichedPilgrims.length > 0) {
        const pilgrimIds = enrichedPilgrims.map((p) => p.id);

        const { data: tripData } = await supabase
          .from('trip_pilgrims')
          .select('pilgrim_id, trips ( reisnaam, status )')
          .in('pilgrim_id', pilgrimIds);

        const tripsMap: Record<string, any[]> = {};
        tripData?.forEach((item: any) => {
          if (!tripsMap[item.pilgrim_id]) {
            tripsMap[item.pilgrim_id] = [];
          }
          tripsMap[item.pilgrim_id].push(item);
        });

        enrichedPilgrims = enrichedPilgrims.map((p) => ({
          ...p,
          trip_pilgrims: tripsMap[p.id] || [],
        }));
      }

      // Check abort voordat we UI updaten
      if (signal.aborted) {
        return;
      }

      // *** CRUCIAAL: Update UI direct! ***
      // We wachten NIET op de count query. De gebruiker ziet nu resultaat.
      setPilgrims(enrichedPilgrims as Pilgrim[]);
      setLoading(false);

      // --- FASE 2: ACHTERGROND TELLING (Langzamer) ---
      // Alleen nodig als we nog geen totaal hebben of op pagina 0 zitten (nieuwe zoekopdracht)
      const shouldCount = page === 0 || totalCountRef.current === 0;

      if (shouldCount) {
        let countQuery = supabase
          .from('pilgrims')
          .select('id', { count: 'exact', head: true })
          .eq('organisatie_id', user.organisatie_id);

        if (term) {
          countQuery = countQuery.ilike('search_text', term);
        }

        // Fire-and-forget promise (blokkeert de UI niet)
        countQuery.then(
          ({ count, error }) => {
            // Check abort voordat we state updaten
            if (signal.aborted) {
              return;
            }
            if (!error && count !== null) {
              setTotalCount(count);
              // Update ref voor consistentie
              totalCountRef.current = count;
            }
          },
          (err: Error) => {
            // Negeer abort errors in de count, log echte errors
            if (err.name !== 'AbortError') {
              console.error('Count error:', err);
            }
          },
        );
      }
    } catch (error: any) {
      // Negeer foutmeldingen die komen door onze eigen abort actie
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Error fetching pilgrims:', error);
      setError('Er is een fout opgetreden bij het ophalen van de pelgrims.');
      setLoading(false);
    }
  }, [user, page, debouncedSearchTerm, sortField, sortDirection]);

  // Fetch pilgrims wanneer dependencies veranderen
  useEffect(() => {
    if (user) {
      fetchPilgrims();
    }
  }, [user, fetchPilgrims]);

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Define columns for DashboardTable
  const columns: Column<Pilgrim & { trip_pilgrims?: any[] }>[] = [
    {
      header: '',
      render: (pilgrim) => (
        <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-full">
          {pilgrim.profielfoto_url ? (
            <img
              src={pilgrim.profielfoto_url}
              alt={`${pilgrim.voornaam} ${pilgrim.achternaam}`}
              className="h-full w-full object-cover"
              onError={(e) => {
                // Hide the image and show fallback
                e.currentTarget.style.display = 'none';
                const fallback = e.currentTarget.nextElementSibling as HTMLElement;
                if (fallback) {
                  fallback.style.display = 'flex';
                }
              }}
            />
          ) : null}
          <div
            className={`flex h-full w-full items-center justify-center bg-gray-300 ${pilgrim.profielfoto_url ? 'hidden' : ''}`}
            style={{ display: pilgrim.profielfoto_url ? 'none' : 'flex' }}
          >
            <span className="text-xs font-medium text-gray-600">
              {pilgrim.voornaam.charAt(0).toUpperCase()}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Voornaam',
      render: (pilgrim) => <span className="font-medium">{pilgrim.voornaam}</span>,
      sortable: true,
      field: 'voornaam',
    },
    {
      header: 'Achternaam',
      render: (pilgrim) => pilgrim.achternaam,
      sortable: true,
      field: 'achternaam',
    },
    {
      header: 'E-mail adres',
      render: (pilgrim) => pilgrim.email,
      sortable: true,
      field: 'email',
    },
    {
      header: 'Mobiel',
      render: (pilgrim) => pilgrim.mobiel || '-',
    },
    {
      header: 'Reizen',
      render: (pilgrim) => {
        const tripPilgrims = (pilgrim as any).trip_pilgrims || [];
        // Filter out archived trips
        const activeTrips = tripPilgrims.filter(
          (tp: any) => tp.trips && tp.trips.status !== 'gearchiveerd',
        );

        if (activeTrips.length > 0) {
          return activeTrips.map((tp: any, idx: number) => (
            <div key={idx}>{tp.trips?.reisnaam || '-'}</div>
          ));
        } else {
          return '-';
        }
      },
      sortable: true,
      field: 'reizen',
    },
  ];

  const handlePilgrimClick = (pilgrim: Pilgrim & { trip_pilgrims?: any[] }) => {
    router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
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
        <OrganisatorHeader currentPage="pelgrims" />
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
      <OrganisatorHeader currentPage="pelgrims" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <PageTitle title="Pelgrims" subtitle={`${totalCount} pelgrims`} />
          </div>

          <div className="flex items-center space-x-4">
            {/* Search */}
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

            {/* New Pilgrim Button */}
            <button
              onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe pelgrim toevoegen
            </button>
          </div>
        </div>

        {/* Pilgrims Table */}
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

        {/* Paginatie Controls */}
        {totalCount > PAGE_SIZE && (
          <div className="mt-6 flex items-center justify-center gap-4">
            <button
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
