'use client';

import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';

import { hasRole } from '@/lib/helpers/role-utils';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable from '@/components/dashboard/DashboardTable';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { UserWithOrganisatie } from '@/lib/types';

export default function GebruikersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserWithOrganisatie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'role' | 'status'>(
    'voornaam',
  );
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true);
        setError(null);

        console.log('=== STARTING USER LOAD ===');

        // Get Supabase client to get access token
        const { supabase } = await import('@/lib/supabase/client');
        const {
          data: { user },
        } = await supabase.auth.getUser();

        console.log('Auth user:', user);

        if (!user) {
          throw new Error('Not authenticated');
        }

        console.log('Loading users for authenticated user:', user.id);

        // Get access token from Supabase session
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) {
          throw new Error('No session found');
        }

        // Fetch users from API route (uses admin client, bypasses RLS)
        console.log('Fetching users from API route...');
        const response = await fetch('/api/admin/users', {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || `Failed to fetch users: ${response.statusText}`);
        }

        const data = await response.json();
        console.log('Users loaded successfully:', data.length, 'users');
        setUsers(data);

        console.log('=== USER LOAD COMPLETE ===');
      } catch (error) {
        console.error('=== ERROR IN USER LOAD ===');
        console.error('Error loading users:', error);
        setError(
          `Er is een fout opgetreden bij het laden van de gebruikers: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
        );
      } finally {
        setLoading(false);
      }
    };

    loadUsers();
  }, []);

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getRoleDisplayName = (role: string[] | string) => {
    // Handle both array (new) and string (old) formats for backward compatibility
    const roles = Array.isArray(role) ? role : [role];

    // Return primary role (first role) for display
    if (roles.length === 0) {return 'Onbekend';}

    const primaryRole = roles[0];
    switch (primaryRole) {
      case 'admin':
        return 'Admin';
      case 'organisator':
        return 'Organisator';
      case 'guide':
        return 'Begeleider';
      case 'pilgrim':
        return 'Pelgrim';
      default:
        return primaryRole;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'actief':
        return 'bg-green-100 text-green-800';
      case 'inactief':
        return 'bg-red-100 text-red-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const handleSort = (field: 'voornaam' | 'achternaam' | 'role' | 'status') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortedUsers = () => {
    return [...users].sort((a, b) => {
      let aValue: string;
      let bValue: string;

      switch (sortField) {
        case 'voornaam':
          aValue = (a.voornaam || '').toLowerCase();
          bValue = (b.voornaam || '').toLowerCase();
          break;
        case 'achternaam':
          aValue = (a.achternaam || '').toLowerCase();
          bValue = (b.achternaam || '').toLowerCase();
          break;
        case 'role':
          aValue = getRoleDisplayName(a.role).toLowerCase();
          bValue = getRoleDisplayName(b.role).toLowerCase();
          break;
        case 'status':
          aValue = a.status.toLowerCase();
          bValue = b.status.toLowerCase();
          break;
        default:
          aValue = '';
          bValue = '';
      }

      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue);
      } else {
        return bValue.localeCompare(aValue);
      }
    });
  };

  const getFilteredUsers = () => {
    return getSortedUsers().filter((user) => {
      if (!searchTerm.trim()) {
        return true;
      }
      const search = searchTerm.toLowerCase().trim();
      const voornaam = (user.voornaam || '').toLowerCase().trim();
      const achternaam = (user.achternaam || '').toLowerCase().trim();
      return voornaam.startsWith(search) || achternaam.startsWith(search);
    });
  };

  const columns = [
    {
      header: 'Gebruiker',
      render: (item: UserWithOrganisatie) => (
        <span className="font-medium text-gray-900">
          {item.voornaam || '-'} {item.achternaam || ''}
        </span>
      ),
      className: 'text-left',
      sortable: true,
      field: 'voornaam',
    },
    {
      header: 'E-mail adres',
      render: (item: UserWithOrganisatie) => <span className="text-gray-900">{item.email}</span>,
      className: 'text-left',
    },
    {
      header: 'Rol',
      render: (item: UserWithOrganisatie) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${
            getRoleDisplayName(item.role) === 'Admin'
              ? 'bg-purple-100 text-purple-800'
              : getRoleDisplayName(item.role) === 'Organisator'
                ? 'bg-blue-100 text-blue-800'
                : getRoleDisplayName(item.role) === 'Begeleider'
                  ? 'bg-green-100 text-green-800'
                  : 'bg-gray-100 text-gray-800'
          }`}
        >
          {getRoleDisplayName(item.role)}
        </span>
      ),
      className: 'text-left',
      sortable: true,
      field: 'role',
    },
    {
      header: 'Organisatie',
      render: (item: UserWithOrganisatie) => (
        <span className="text-gray-900">
          {hasRole(item.role, 'admin') ? (
            <span className="text-gray-400">-</span>
          ) : (
            item.organisatie?.bedrijfsnaam || '-'
          )}
        </span>
      ),
      className: 'text-left',
    },
    {
      header: 'Status',
      render: (item: UserWithOrganisatie) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${getStatusColor(item.status)}`}
        >
          {item.status}
        </span>
      ),
      className: 'text-left',
      sortable: true,
      field: 'status',
    },
  ];

  const handleRowClick = (item: UserWithOrganisatie) => {
    router.push(`/dashboard/admin/gebruikers/${item.id}`);
  };

  const handleTableSort = (field: string) => {
    if (field === 'voornaam' || field === 'achternaam' || field === 'role' || field === 'status') {
      handleSort(field as 'voornaam' | 'achternaam' | 'role' | 'status');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="gebruikers" />

        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-48 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-64 rounded bg-gray-200"></div>
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
              <div className="p-6">
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-16 rounded bg-gray-200"></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruikers" />

      <PageContainer>
        <div className="mb-6 flex items-center justify-between">
          <PageTitle title="Gebruikers" subtitle={`${users.length} gebruikers`} />
          <div className="relative">
            <input
              type="text"
              placeholder="Zoeken"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-64 rounded-lg border border-gray-300 py-2 pr-10 pl-4 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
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
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        {getFilteredUsers().length === 0 && !loading ? (
          <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
            <p>Geen gebruikers gevonden.</p>
          </div>
        ) : (
          <DashboardTable
            data={getFilteredUsers()}
            columns={columns}
            onSort={handleTableSort}
            sortField={sortField}
            sortDirection={sortDirection}
            onRowClick={handleRowClick}
            loading={loading}
            getRowId={(item) => item.id}
          />
        )}
      </PageContainer>
    </div>
  );
}
