'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { hasRole } from '@/lib/helpers/role-utils';
import DashboardTable from '@/components/dashboard/DashboardTable';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { UserWithOrganization } from '@/lib/types';

type SortableField = 'first_name' | 'last_name' | 'role' | 'status';

function getRoleDisplayName(role: string[] | string): string {
  const roles = Array.isArray(role) ? role : [role];

  if (roles.length === 0) {
    return 'Onbekend';
  }

  const roleLabels: Record<string, string> = {
    admin: 'Admin',
    organizer: 'Organisator',
    guide: 'Begeleider',
    pilgrim: 'Pelgrim',
  };

  return roleLabels[roles[0]] || roles[0];
}

function getRoleBadgeClass(role: string[] | string): string {
  const displayName = getRoleDisplayName(role);
  const roleClasses: Record<string, string> = {
    Admin: 'bg-purple-100 text-purple-800',
    Organizer: 'bg-blue-100 text-blue-800',
    Begeleider: 'bg-green-100 text-green-800',
  };

  return roleClasses[displayName] || 'bg-gray-100 text-gray-800';
}

function getStatusColor(status: string): string {
  const statusClasses: Record<string, string> = {
    active: 'bg-green-100 text-green-800',
    inactive: 'bg-red-100 text-red-800',
    pending: 'bg-yellow-100 text-yellow-800',
  };

  return statusClasses[status] || 'bg-gray-100 text-gray-800';
}

function formatUserStatusLabel(status: string): string {
  if (status === 'active') {
    return 'Actief';
  }
  if (status === 'inactive') {
    return 'Inactief';
  }
  if (status === 'pending') {
    return 'In behandeling';
  }
  return status;
}

function getSortValue(user: UserWithOrganization, field: SortableField): string {
  switch (field) {
    case 'first_name':
      return (user.first_name || '').toLowerCase();
    case 'last_name':
      return (user.last_name || '').toLowerCase();
    case 'role':
      return getRoleDisplayName(user.role).toLowerCase();
    case 'status':
      return user.status.toLowerCase();
    default:
      return '';
  }
}

function GebruikersLoadingSkeleton() {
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

function SearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <input
        type="text"
        placeholder="Zoeken"
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
  );
}

export default function GebruikersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserWithOrganization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<SortableField>('first_name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true);
        setError(null);

        const { supabase } = await import('@/lib/supabase/client');
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          throw new Error('Not authenticated');
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) {
          throw new Error('No session found');
        }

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
        setUsers(data);
      } catch (err: unknown) {
        console.error('Error loading users:', err);
        setError(
          `Er is een fout opgetreden bij het laden van de gebruikers: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
        );
      } finally {
        setLoading(false);
      }
    };

    loadUsers();
  }, []);

  const handleSort = (field: SortableField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortedUsers = () => {
    return [...users].sort((userA, userB) => {
      const aValue = getSortValue(userA, sortField);
      const bValue = getSortValue(userB, sortField);

      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue);
      }
      return bValue.localeCompare(aValue);
    });
  };

  const getFilteredUsers = () => {
    return getSortedUsers().filter((user) => {
      if (!searchTerm.trim()) {
        return true;
      }
      const search = searchTerm.toLowerCase().trim();
      const first_name = (user.first_name || '').toLowerCase().trim();
      const last_name = (user.last_name || '').toLowerCase().trim();
      return first_name.startsWith(search) || last_name.startsWith(search);
    });
  };

  const columns = [
    {
      header: 'Gebruiker',
      render: (item: UserWithOrganization) => (
        <span className="font-medium text-gray-900">
          {item.first_name || '-'} {item.last_name || ''}
        </span>
      ),
      className: 'text-left',
      sortable: true,
      field: 'first_name',
    },
    {
      header: 'E-mailadres',
      render: (item: UserWithOrganization) => <span className="text-gray-900">{item.email}</span>,
      className: 'text-left',
    },
    {
      header: 'Rol',
      render: (item: UserWithOrganization) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${getRoleBadgeClass(item.role)}`}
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
      render: (item: UserWithOrganization) => (
        <span className="text-gray-900">
          {hasRole(item.role, 'admin') ? (
            <span className="text-gray-400">-</span>
          ) : (
            item.organization?.company_name || '-'
          )}
        </span>
      ),
      className: 'text-left',
    },
    {
      header: 'Status',
      render: (item: UserWithOrganization) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${getStatusColor(item.status)}`}
        >
          {formatUserStatusLabel(item.status)}
        </span>
      ),
      className: 'text-left',
      sortable: true,
      field: 'status',
    },
  ];

  const handleRowClick = (item: UserWithOrganization) => {
    router.push(`/dashboard/admin/gebruikers/${item.id}`);
  };

  const handleTableSort = (field: string) => {
    if (field === 'first_name' || field === 'last_name' || field === 'role' || field === 'status') {
      handleSort(field);
    }
  };

  if (loading) {
    return <GebruikersLoadingSkeleton />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruikers" />

      <PageContainer>
        <div className="mb-6 flex items-center justify-between">
          <PageTitle title="Gebruikers" subtitle={`${users.length} gebruikers`} />
          <SearchInput value={searchTerm} onChange={setSearchTerm} />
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
            getRowId={(item: UserWithOrganization) => item.id}
          />
        )}
      </PageContainer>
    </div>
  );
}
