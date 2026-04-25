'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { organisatieService } from '@/lib/database';
import { hasRole } from '@/lib/helpers/role-utils';
import { supabase } from '@/lib/supabase/client';
import DashboardTable from '@/components/dashboard/DashboardTable';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { Organisatie } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

type SortableOrgField = 'bedrijfsnaam' | 'plaats';

function OrganisatiesLoadingState() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">Laden...</p>
      </div>
    </div>
  );
}

function OrganisatiesLoadingSpinner() {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
      <div className="flex flex-col items-center space-y-2">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
        <p>Organisaties laden...</p>
      </div>
    </div>
  );
}

function OrganisatiesEmptyState() {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
      <div className="flex flex-col items-center space-y-2">
        <svg
          className="h-12 w-12 text-gray-300"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
          />
        </svg>
        <p className="text-lg font-medium">Geen organisaties gevonden</p>
        <p className="text-sm">
          Klik op &quot;Toevoegen&quot; om je eerste organisatie aan te maken
        </p>
      </div>
    </div>
  );
}

function NoSearchResults({ searchTerm }: { searchTerm: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
      <p>Geen organisaties gevonden die beginnen met &quot;{searchTerm}&quot;</p>
    </div>
  );
}

function OrganisatiesTableSection({
  organisatiesLoading,
  organisaties,
  filteredData,
  searchTerm,
  sortField,
  sortDirection,
  onSort,
  onRowClick,
}: {
  organisatiesLoading: boolean;
  organisaties: Organisatie[];
  filteredData: Organisatie[];
  searchTerm: string;
  sortField: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string) => void;
  onRowClick: (item: Organisatie) => void;
}) {
  if (organisatiesLoading) {
    return <OrganisatiesLoadingSpinner />;
  }
  if (organisaties.length === 0) {
    return <OrganisatiesEmptyState />;
  }
  if (filteredData.length === 0 && searchTerm.trim()) {
    return <NoSearchResults searchTerm={searchTerm} />;
  }
  if (filteredData.length === 0) {
    return null;
  }
  return (
    <DashboardTable
      data={filteredData}
      columns={columns}
      onSort={onSort}
      sortField={sortField}
      sortDirection={sortDirection}
      onRowClick={onRowClick}
      loading={organisatiesLoading}
      getRowId={(item: Organisatie) => item.id}
    />
  );
}

const columns = [
  {
    header: 'Bedrijfsnaam',
    render: (item: Organisatie) => (
      <div className="flex items-center justify-center gap-3">
        {item.logo_url && (
          <Image
            src={item.logo_url}
            alt={item.bedrijfsnaam}
            width={40}
            height={40}
            className="rounded-full object-cover"
          />
        )}
        <span className="text-base font-medium text-gray-900">{item.bedrijfsnaam}</span>
      </div>
    ),
    sortable: true,
    field: 'bedrijfsnaam',
  },
  {
    header: 'Plaats',
    render: (item: Organisatie) => (
      <span className="text-base text-gray-900">{item.plaats || '-'}</span>
    ),
    sortable: true,
    field: 'plaats',
  },
  {
    header: 'Mail',
    render: (item: Organisatie) => (
      <span className="text-base text-gray-900">{item.email || '-'}</span>
    ),
  },
  {
    header: 'Telefoon',
    render: (item: Organisatie) => (
      <span className="text-base text-gray-900">{item.telefoon || '-'}</span>
    ),
  },
  {
    header: 'Contactpersoon',
    render: (item: Organisatie) => (
      <span className="text-base text-gray-900">
        {item.contact_voornaam && item.contact_achternaam
          ? `${item.contact_voornaam} ${item.contact_achternaam}`
          : item.contact_voornaam || item.contact_achternaam || '-'}
      </span>
    ),
  },
];

export default function OrganisatiesPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [organisaties, setOrganisaties] = useState<Organisatie[]>([]);
  const [organisatiesLoading, setOrganisatiesLoading] = useState(true);
  const [organisatiesError, setOrganisatiesError] = useState('');
  const [sortField, setSortField] = useState<SortableOrgField>('bedrijfsnaam');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);
      setLoading(false);

      if (!authUser) {
        router.push('/login');
      }
    };

    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    const loadOrganisaties = async () => {
      try {
        setOrganisatiesLoading(true);
        setOrganisatiesError('');

        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*')
          .eq('auth_user_id', user?.id)
          .single();

        if (userError) {
          console.error('User not found in database:', userError);
          throw new Error(
            'User not found in database. Please make sure you are added as an admin user.',
          );
        }

        if (!hasRole(userData?.role, 'admin')) {
          throw new Error('User does not have admin role');
        }

        const data = await organisatieService.getAll();
        setOrganisaties(data);
      } catch (err: unknown) {
        console.error('Error loading organisaties:', err);
        setOrganisatiesError(
          err instanceof Error ? err.message : 'Er is een onbekende fout opgetreden',
        );
      } finally {
        setOrganisatiesLoading(false);
      }
    };

    if (user) {
      loadOrganisaties();
    }
  }, [user]);

  const handleSort = (field: SortableOrgField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortedAndFilteredOrganisaties = () => {
    const sorted = [...organisaties].sort((orgA, orgB) => {
      const aValue = orgA[sortField].toLowerCase();
      const bValue = orgB[sortField].toLowerCase();

      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue);
      }
      return bValue.localeCompare(aValue);
    });

    return sorted.filter((org) => {
      if (!searchTerm.trim()) {
        return true;
      }
      const search = searchTerm.toLowerCase().trim();
      return (org.bedrijfsnaam || '').toLowerCase().trim().startsWith(search);
    });
  };

  const handleRowClick = (item: Organisatie) => {
    router.push(`/dashboard/admin/organisaties/${item.id}`);
  };

  const handleTableSort = (field: string) => {
    if (field === 'bedrijfsnaam' || field === 'plaats') {
      handleSort(field);
    }
  };

  if (loading) {
    return <OrganisatiesLoadingState />;
  }

  const filteredData = getSortedAndFilteredOrganisaties();

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organisaties" />

      <PageContainer>
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Organisaties" subtitle={`${organisaties.length} organisaties`} />
          <div className="flex items-center space-x-4">
            <div className="relative">
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="rounded-md border border-gray-300 py-2 pr-4 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
              <svg
                className="absolute top-2.5 left-3 h-5 w-5 text-gray-400"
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
            <button
              onClick={() => router.push('/dashboard/admin/organisaties/nieuw')}
              className="rounded-md bg-yellow-400 px-4 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Toevoegen
            </button>
          </div>
        </div>

        {organisatiesError && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            <div className="flex items-center">
              <svg className="mr-2 h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              {organisatiesError}
            </div>
          </div>
        )}

        <OrganisatiesTableSection
          organisatiesLoading={organisatiesLoading}
          organisaties={organisaties}
          filteredData={filteredData}
          searchTerm={searchTerm}
          sortField={sortField}
          sortDirection={sortDirection}
          onSort={handleTableSort}
          onRowClick={handleRowClick}
        />
      </PageContainer>
    </div>
  );
}
