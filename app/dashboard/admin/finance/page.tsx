'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { updateInvoiceStatus } from '@/lib/actions/finance';
import { checkUserRole } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable from '@/components/dashboard/DashboardTable';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { User } from '@supabase/supabase-js';

interface FinanceData {
  organization_id: string;
  bedrijfsnaam: string;
  logo_url: string | null;
  aantal_boekingen: number;
  aantal_pelgrims: number;
  vaste_kosten: number;
  variabele_kosten: number;
  totaal_bedrag: number;
  invoice_status: 'open' | 'paid';
}

const MONTHS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maart' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Augustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

function FinanceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [financeData, setFinanceData] = useState<FinanceData[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);

  // Get month and year from URL params, default to current month
  const currentDate = new Date();
  const defaultMonth = currentDate.getMonth() + 1;
  const defaultYear = currentDate.getFullYear();

  const [selectedMonth, setSelectedMonth] = useState<number>(
    parseInt(searchParams.get('month') || String(defaultMonth), 10),
  );
  const [selectedYear, setSelectedYear] = useState<number>(
    parseInt(searchParams.get('year') || String(defaultYear), 10),
  );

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

        // Check if user has admin role
        const adminUser = await checkUserRole('admin');

        if (!adminUser) {
          const dbUser = await userService.getById(authUser.id);
          if (dbUser) {
            const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
            const primaryRole = getPrimaryRole(dbUser.role);

            switch (primaryRole) {
              case 'organisator':
                router.push('/dashboard/organisator');
                break;
              case 'guide':
                router.push('/dashboard/guide');
                break;
              case 'pilgrim':
                router.push('/dashboard/pilgrim');
                break;
              default:
                router.push('/login');
            }
          } else {
            router.push('/login');
          }
          return;
        }

        setUser(authUser);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };
    getUser();
  }, [router]);

  const loadFinanceData = useCallback(async () => {
    try {
      setDataLoading(true);
      setError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const response = await fetch(
        `/api/admin/finance?month=${selectedMonth}&year=${selectedYear}`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      setFinanceData(result.data || []);
    } catch (error: unknown) {
      console.error('Error loading finance data:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het laden van de financiële data',
      );
    } finally {
      setDataLoading(false);
    }
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    if (user) {
      loadFinanceData();
    }
  }, [user, loadFinanceData]);

  // Update URL when month/year changes
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('month', String(selectedMonth));
    params.set('year', String(selectedYear));
    router.replace(`/dashboard/admin/finance?${params.toString()}`, { scroll: false });
  }, [selectedMonth, selectedYear, router, searchParams]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount);
  };

  const handleStatusChange = async (organizationId: string, newStatus: 'open' | 'paid') => {
    const updateKey = `${organizationId}-${selectedMonth}-${selectedYear}`;
    setUpdatingStatus(updateKey);

    try {
      const result = await updateInvoiceStatus({
        organizationId,
        month: selectedMonth,
        year: selectedYear,
        newStatus,
      });

      if (result.success) {
        // Update local state
        setFinanceData((prev) =>
          prev.map((item) =>
            item.organization_id === organizationId ? { ...item, invoice_status: newStatus } : item,
          ),
        );
      } else {
        alert(result.message || 'Fout bij het bijwerken van de status');
      }
    } catch (error: unknown) {
      console.error('Error updating status:', error);
      alert('Er is een fout opgetreden bij het bijwerken van de status');
    } finally {
      setUpdatingStatus(null);
    }
  };

  // Generate year options (current year and previous 2 years)
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 3 }, (_, i) => currentYear - i);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="finance" />
        <PageContainer>
          <div className="text-center text-gray-600">Laden...</div>
        </PageContainer>
      </div>
    );
  }

  const renderFinanceContent = () => {
    if (dataLoading) {
      return (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
          Laden...
        </div>
      );
    }

    if (financeData.length === 0) {
      return (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-gray-500 shadow-sm">
          Geen data beschikbaar voor deze periode.
        </div>
      );
    }

    return (
      <DashboardTable
        data={financeData}
        columns={columns}
        loading={dataLoading}
        getRowId={(item) => item.organization_id}
        showActionColumn={false}
      />
    );
  };

  const columns = [
    {
      header: 'Bedrijf',
      render: (item: FinanceData) => (
        <span className="font-medium text-gray-900">{item.bedrijfsnaam}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Boekingen',
      render: (item: FinanceData) => <span className="text-gray-900">{item.aantal_boekingen}</span>,
      className: 'text-left',
    },
    {
      header: 'Pelgrims',
      render: (item: FinanceData) => <span className="text-gray-900">{item.aantal_pelgrims}</span>,
      className: 'text-left',
    },
    {
      header: 'Vaste Kosten',
      render: (item: FinanceData) => (
        <span className="text-gray-900 tabular-nums">{formatCurrency(item.vaste_kosten)}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Variabele Kosten',
      render: (item: FinanceData) => (
        <span className="text-gray-900 tabular-nums">{formatCurrency(item.variabele_kosten)}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Totaal',
      render: (item: FinanceData) => (
        <span className="font-medium text-gray-900 tabular-nums">
          {formatCurrency(item.totaal_bedrag)}
        </span>
      ),
      className: 'text-left',
    },
    {
      header: 'Status',
      render: (item: FinanceData) => {
        const updateKey = `${item.organization_id}-${selectedMonth}-${selectedYear}`;
        const isUpdating = updatingStatus === updateKey;

        return (
          <div className="mx-auto flex items-center justify-center gap-2">
            <select
              value={item.invoice_status}
              onChange={(e) =>
                handleStatusChange(item.organization_id, e.target.value as 'open' | 'paid')
              }
              disabled={isUpdating}
              onClick={(e) => e.stopPropagation()}
              className={`cursor-pointer rounded-lg border-2 px-3 py-2 text-center text-base font-medium transition-colors focus:ring-2 focus:ring-offset-1 focus:outline-none ${
                item.invoice_status === 'paid'
                  ? 'border-green-500 bg-white text-green-700 hover:bg-green-50 focus:ring-green-400'
                  : 'border-red-500 bg-white text-red-700 hover:bg-red-50 focus:ring-red-400'
              } ${isUpdating ? 'cursor-not-allowed opacity-50' : ''}`}
            >
              <option value="open">Onbetaald</option>
              <option value="paid">Betaald</option>
            </select>
            {isUpdating && (
              <div className="inline-block h-4 w-4 animate-spin rounded-full border-b-2 border-yellow-400"></div>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="finance" />

      <PageContainer>
        {/* Header Section */}
        <div className="mb-6 flex items-center justify-between">
          <PageTitle title="Maandoverzicht" />

          {/* Month/Year Selector */}
          <div className="flex items-center gap-3">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 shadow-sm focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
            >
              {MONTHS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-900 shadow-sm focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Finance Table */}
        {renderFinanceContent()}
      </PageContainer>
    </div>
  );
}

export default function FinancePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
        </div>
      }
    >
      <FinanceContent />
    </Suspense>
  );
}
