'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageTitle from '@/components/layout/PageTitle';

interface Guide {
  id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  profielfoto_url: string | null;
  groep_id: string | null;
  activeGroupInfo?: {
    reisnaam: string;
    group_name: string;
  } | null;
}

export default function BegeleidersPage() {
  const [user, setUser] = useState<any>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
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

  useEffect(() => {
    if (user) {
      fetchGuides();
    }
  }, [user]);

  const fetchGuides = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('guides')
        .select(
          `
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          groep_id
        `,
        )
        .eq('organisatie_id', user.organisatie_id);

      if (error) {
        throw error;
      }

      // For each guide, fetch active group info (reis + group)
      const guidesWithGroupInfo = await Promise.all(
        (data || []).map(async (guide) => {
          // Find groups where this guide is assigned
          const { data: groups, error: groupError } = await supabase
            .from('groups')
            .select(
              `
            group_name,
            trip_id,
            trip:trips(
              reisnaam,
              status
            )
          `,
            )
            .eq('guide_id', guide.id);

          if (groupError) {
            console.error('Error fetching groups for guide:', guide.id, groupError);
            return { ...guide, activeGroupInfo: null };
          }

          // Filter for active trips (op_reis or gepland) and take the first one
          if (groups && groups.length > 0) {
            const activeGroup = groups.find((group: any) => {
              const trip = group.trip as any;
              return trip && (trip.status === 'op_reis' || trip.status === 'gepland');
            });

            if (activeGroup) {
              const trip = activeGroup.trip as any;
              return {
                ...guide,
                activeGroupInfo: {
                  reisnaam: trip.reisnaam,
                  group_name: activeGroup.group_name,
                },
              };
            }
          }

          return { ...guide, activeGroupInfo: null };
        }),
      );

      setGuides(guidesWithGroupInfo);
    } catch (error) {
      console.error('Error fetching guides:', error);
      setError('Er is een fout opgetreden bij het ophalen van de begeleiders.');
    } finally {
      setLoading(false);
    }
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const filteredGuides = guides.filter((guide) => {
    if (!searchTerm.trim()) {
      return true; // Show all guides if search is empty
    }

    const search = searchTerm.toLowerCase().trim();
    const voornaam = (guide.voornaam || '').toLowerCase().trim();
    const achternaam = (guide.achternaam || '').toLowerCase().trim();
    const email = (guide.email || '').toLowerCase().trim();
    const mobiel = (guide.mobiel || '').toLowerCase().trim();

    // Search only in voornaam, achternaam, email, and mobiel - must start with search term
    return (
      voornaam.startsWith(search) ||
      achternaam.startsWith(search) ||
      email.startsWith(search) ||
      mobiel.startsWith(search)
    );
  });

  const sortedGuides = [...filteredGuides].sort((a, b) => {
    let aValue: any, bValue: any;

    switch (sortField) {
      case 'voornaam':
        // Handle null/undefined values - sort them to the end
        if (!a.voornaam && !b.voornaam) {
          return 0;
        }
        if (!a.voornaam) {
          return 1;
        }
        if (!b.voornaam) {
          return -1;
        }
        aValue = a.voornaam.toLowerCase();
        bValue = b.voornaam.toLowerCase();
        break;
      case 'achternaam':
        // Handle null/undefined values - sort them to the end
        if (!a.achternaam && !b.achternaam) {
          return 0;
        }
        if (!a.achternaam) {
          return 1;
        }
        if (!b.achternaam) {
          return -1;
        }
        aValue = a.achternaam.toLowerCase();
        bValue = b.achternaam.toLowerCase();
        break;
      case 'email':
        // Handle null/undefined values - sort them to the end
        if (!a.email && !b.email) {
          return 0;
        }
        if (!a.email) {
          return 1;
        }
        if (!b.email) {
          return -1;
        }
        aValue = a.email.toLowerCase();
        bValue = b.email.toLowerCase();
        break;
      default:
        return 0;
    }

    if (aValue < bValue) {
      return sortDirection === 'asc' ? -1 : 1;
    }
    if (aValue > bValue) {
      return sortDirection === 'asc' ? 1 : -1;
    }
    return 0;
  });

  // Define columns for DashboardTable
  const columns: Column<Guide>[] = [
    {
      header: '',
      render: (guide) => (
        <div className="mx-auto flex h-8 w-8 items-center justify-center overflow-hidden rounded-full">
          {guide.profielfoto_url ? (
            <img
              src={guide.profielfoto_url}
              alt={`${guide.voornaam} ${guide.achternaam}`}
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
            className={`flex h-full w-full items-center justify-center bg-gray-300 ${guide.profielfoto_url ? 'hidden' : ''}`}
            style={{ display: guide.profielfoto_url ? 'none' : 'flex' }}
          >
            <span className="text-xs font-medium text-gray-600">
              {guide.voornaam.charAt(0).toUpperCase()}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Voornaam',
      render: (guide) => <span className="font-medium">{guide.voornaam}</span>,
      sortable: true,
      field: 'voornaam',
    },
    {
      header: 'Achternaam',
      render: (guide) => guide.achternaam,
      sortable: true,
      field: 'achternaam',
    },
    {
      header: 'E-mail adres',
      render: (guide) => guide.email,
      sortable: true,
      field: 'email',
    },
    {
      header: 'Mobiel',
      render: (guide) => guide.mobiel || '-',
    },
    {
      header: 'Groep',
      render: (guide) => {
        if (guide.activeGroupInfo) {
          return (
            <span className="text-gray-900">
              {`${guide.activeGroupInfo.reisnaam} - ${guide.activeGroupInfo.group_name}`}
            </span>
          );
        } else {
          return <span style={{ color: '#94a3b8' }}>Niet gekoppeld aan een actieve reisgroep</span>;
        }
      },
    },
  ];

  const handleEditGuide = (guide: Guide) => {
    router.push(`/dashboard/organisator/begeleiders/${guide.id}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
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
        <OrganisatorHeader currentPage="begeleiders" />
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
      <OrganisatorHeader currentPage="begeleiders" />

      <div className="mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <PageTitle title="Begeleiders" subtitle={`${guides.length} begeleiders`} />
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

            {/* New Guide Button */}
            <button
              onClick={() => router.push('/dashboard/organisator/begeleiders/nieuw')}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe begeleider toevoegen
            </button>
          </div>
        </div>

        {/* Guides Table */}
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
            {searchTerm.trim() ? (
              <p className="text-base text-gray-500">
                Geen begeleiders gevonden die beginnen met "{searchTerm}"
              </p>
            ) : guides.length === 0 ? (
              <p className="text-base text-gray-500">Geen begeleiders gevonden</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
