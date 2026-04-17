'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { organisatieService } from '@/lib/database';
import { hasRole } from '@/lib/helpers/role-utils';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable from '@/components/dashboard/DashboardTable';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { Organisatie } from '@/lib/types';
import type { User } from '@supabase/supabase-js';

export default function OrganisatiesPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [organisaties, setOrganisaties] = useState<Organisatie[]>([]);
  const [organisatiesLoading, setOrganisatiesLoading] = useState(true);
  const [organisatiesError, setOrganisatiesError] = useState('');
  const [sortField, setSortField] = useState<'bedrijfsnaam' | 'plaats'>('bedrijfsnaam');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const router = useRouter();

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);

      if (!user) {
        router.push('/login');
      }
      // TODO: Add role check - redirect if not admin
    };

    getUser();

    // Listen for auth changes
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

  // Load organisaties
  useEffect(() => {
    const loadOrganisaties = async () => {
      try {
        setOrganisatiesLoading(true);
        setOrganisatiesError('');
        console.log('Loading organisaties...');
        console.log('Current user:', user);

        // Check if user is admin
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*')
          .eq('auth_user_id', user?.id)
          .single();

        console.log('User data from database:', { userData, userError });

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
        console.log('Organisaties loaded:', data);
        setOrganisaties(data);
      } catch (error) {
        console.error('Error loading organisaties:', error);
        console.error('Error details:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          error: error,
        });
        setOrganisatiesError(
          error instanceof Error ? error.message : 'Er is een onbekende fout opgetreden',
        );
      } finally {
        setOrganisatiesLoading(false);
      }
    };

    if (user) {
      loadOrganisaties();
    }
  }, [user]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showBeheerDropdown) {
        const target = event.target as Element;
        if (!target.closest('.dropdown-container')) {
          setShowBeheerDropdown(false);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showBeheerDropdown]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const handleToevoegen = () => {
    router.push('/dashboard/admin/organisaties/nieuw');
  };

  const handleSort = (field: 'bedrijfsnaam' | 'plaats') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortedOrganisaties = () => {
    return [...organisaties].sort((a, b) => {
      const aValue = a[sortField].toLowerCase();
      const bValue = b[sortField].toLowerCase();

      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue);
      } else {
        return bValue.localeCompare(aValue);
      }
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  const getSortedAndFilteredOrganisaties = () => {
    const sorted = getSortedOrganisaties();
    return sorted.filter((org) => {
      if (!searchTerm.trim()) {
        return true;
      }
      const search = searchTerm.toLowerCase().trim();
      const bedrijfsnaam = (org.bedrijfsnaam || '').toLowerCase().trim();
      return bedrijfsnaam.startsWith(search);
    });
  };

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

  const handleRowClick = (item: Organisatie) => {
    router.push(`/dashboard/admin/organisaties/${item.id}`);
  };

  const handleTableSort = (field: string) => {
    if (field === 'bedrijfsnaam' || field === 'plaats') {
      handleSort(field as 'bedrijfsnaam' | 'plaats');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organisaties" />

      {/* Main Content */}
      <PageContainer>
        {/* Page Title and Actions */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Organisaties" subtitle={`${organisaties.length} organisaties`} />
          <div className="flex items-center space-x-4">
            {/* Search Bar */}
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

            {/* Add Button */}
            <button
              onClick={handleToevoegen}
              className="rounded-md bg-yellow-400 px-4 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Toevoegen
            </button>
          </div>
        </div>

        {/* Error Message */}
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

        {/* Organizations Table */}
        {organisatiesLoading ? (
          <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
            <div className="flex flex-col items-center space-y-2">
              <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
              <p>Organisaties laden...</p>
            </div>
          </div>
        ) : organisaties.length === 0 ? (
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
              <p className="text-sm">Klik op "Toevoegen" om je eerste organisatie aan te maken</p>
            </div>
          </div>
        ) : getSortedAndFilteredOrganisaties().length === 0 && searchTerm.trim() ? (
          <div className="rounded-lg border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
            <p>Geen organisaties gevonden die beginnen met "{searchTerm}"</p>
          </div>
        ) : (
          <DashboardTable
            data={getSortedAndFilteredOrganisaties()}
            columns={columns}
            onSort={handleTableSort}
            sortField={sortField}
            sortDirection={sortDirection}
            onRowClick={handleRowClick}
            loading={organisatiesLoading}
            getRowId={(item) => item.id}
          />
        )}
      </PageContainer>
    </div>
  );
}
