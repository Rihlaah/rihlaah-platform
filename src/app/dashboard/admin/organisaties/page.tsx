'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { isSignedOutAuthEvent, resolveAuthLookupRedirect } from '@/lib/auth/dashboard-guard';
import { hasRole } from '@/lib/helpers/role-utils';
import { supabase } from '@/lib/supabase/client';
import DashboardTable from '@/components/dashboard/DashboardTable';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import { useOrganizations } from '@/hooks/queries/useOrganizations';

import type { Organization } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

type SortableOrgField = 'company_name' | 'city';

function resolveQueryErrorMessage(error: unknown): string {
  if (!error) {
    return '';
  }
  return error instanceof Error ? error.message : 'Er is een onbekende fout opgetreden';
}

function OrganizationsLoadingState() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">Laden...</p>
      </div>
    </div>
  );
}

function OrganizationsLoadingSpinner() {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
      <div className="flex flex-col items-center space-y-2">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
        <p>Organisaties laden...</p>
      </div>
    </div>
  );
}

function OrganizationsEmptyState() {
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

function OrganizationsTableSection({
  organizationsLoading,
  organizations,
  filteredData,
  searchTerm,
  sortField,
  sortDirection,
  onSort,
  onRowClick,
}: {
  organizationsLoading: boolean;
  organizations: Organization[];
  filteredData: Organization[];
  searchTerm: string;
  sortField: string;
  sortDirection: 'asc' | 'desc';
  onSort: (field: string) => void;
  onRowClick: (item: Organization) => void;
}) {
  if (organizationsLoading) {
    return <OrganizationsLoadingSpinner />;
  }
  if (organizations.length === 0) {
    return <OrganizationsEmptyState />;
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
      loading={organizationsLoading}
      getRowId={(item: Organization) => item.id}
    />
  );
}

const columns = [
  {
    header: 'Bedrijfsnaam',
    render: (item: Organization) => (
      <div className="flex items-center justify-center gap-3">
        {item.logo_url && (
          <Image
            src={item.logo_url}
            alt={item.company_name}
            width={40}
            height={40}
            className="rounded-full object-cover"
          />
        )}
        <span className="text-base font-medium text-gray-900">{item.company_name}</span>
      </div>
    ),
    sortable: true,
    field: 'company_name',
  },
  {
    header: 'Stad',
    render: (item: Organization) => (
      <span className="text-base text-gray-900">{item.city || '-'}</span>
    ),
    sortable: true,
    field: 'city',
  },
  {
    header: 'E-mailadres',
    render: (item: Organization) => (
      <span className="text-base text-gray-900">{item.email || '-'}</span>
    ),
  },
  {
    header: 'Telefoon',
    render: (item: Organization) => (
      <span className="text-base text-gray-900">{item.phone || '-'}</span>
    ),
  },
  {
    header: 'Contactpersoon',
    render: (item: Organization) => (
      <span className="text-base text-gray-900">
        {item.contact_first_name && item.contact_last_name
          ? `${item.contact_first_name} ${item.contact_last_name}`
          : item.contact_first_name || item.contact_last_name || '-'}
      </span>
    ),
  },
];

export default function OrganizationsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleError, setRoleError] = useState('');
  const [sortField, setSortField] = useState<SortableOrgField>('company_name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
        error: authError,
      } = await supabase.auth.getUser();
      setUser(authUser);
      setLoading(false);

      const redirectTarget = resolveAuthLookupRedirect({ user: authUser, error: authError });
      if (redirectTarget) {
        router.replace(redirectTarget);
      }
    };

    getUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (isSignedOutAuthEvent(event)) {
        router.replace('/login');
        return;
      }
      if (session) {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  useEffect(() => {
    const checkAdminRole = async () => {
      if (!user) {
        return;
      }

      try {
        setRoleError('');

        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*')
          .eq('auth_user_id', user.id)
          .single();

        if (userError) {
          throw new Error(
            'User not found in database. Please make sure you are added as an admin user.',
          );
        }

        if (!hasRole(userData?.role, 'admin')) {
          throw new Error('User does not have admin role');
        }
      } catch (err: unknown) {
        setRoleError(err instanceof Error ? err.message : 'Er is een onbekende fout opgetreden');
      }
    };

    checkAdminRole();
  }, [user]);

  const {
    data: organizationsData,
    isPending: organizationsLoading,
    error: organizationsQueryError,
  } = useOrganizations();
  const organizations = organizationsData ?? [];
  const queryErrorMessage = resolveQueryErrorMessage(organizationsQueryError);
  const organizationsError = roleError || queryErrorMessage;

  const handleSort = (field: SortableOrgField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortedAndFilteredOrganizations = () => {
    const sorted = [...organizations].sort((orgA, orgB) => {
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
      return (org.company_name || '').toLowerCase().trim().startsWith(search);
    });
  };

  const handleRowClick = (item: Organization) => {
    router.push(`/dashboard/admin/organisaties/${item.id}`);
  };

  const handleTableSort = (field: string) => {
    if (field === 'company_name' || field === 'city') {
      handleSort(field);
    }
  };

  if (loading) {
    return <OrganizationsLoadingState />;
  }

  const filteredData = getSortedAndFilteredOrganizations();

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organizations" />

      <PageContainer>
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Organisaties" subtitle={`${organizations.length} organisaties`} />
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

        {organizationsError && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            <div className="flex items-center">
              <svg className="mr-2 h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
              {organizationsError}
            </div>
          </div>
        )}

        <OrganizationsTableSection
          organizationsLoading={organizationsLoading}
          organizations={organizations}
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
