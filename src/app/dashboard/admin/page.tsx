'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { checkUserRole } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DashboardRow from '@/components/dashboard/DashboardRow';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { User } from '@supabase/supabase-js';

interface StatsData {
  kpis: {
    total_revenue: number;
    rooms_revenue: number;
    extras_revenue: number;
    total_bookings: number;
    active_pilgrims: number;
    active_organizations: number;
  };
  organizations: {
    active_count: number;
    active_list: Array<{
      name: string;
      last_login: string;
    }>;
    inactive_list: Array<{
      name: string;
      lastLogin: string | null;
    }>;
  };
  top_organizations: Array<{
    name: string;
    revenue: number;
    bookings: number;
  }>;
  timeline: Array<{
    date: string;
    revenue: number;
    bookings: number;
    pilgrims: number;
  }>;
  payment_status: {
    paid: number;
    deposit_paid: number;
    unpaid: number;
  };
  payment_providers: Array<{
    provider: string;
    count: number;
  }>;
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

function getDateRange(
  dateRange: DateRange,
  customStartDate: string,
  customEndDate: string,
): { start: string; end: string } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  switch (dateRange) {
    case 'today': {
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
      return { start: todayStart.toISOString(), end: end.toISOString() };
    }
    case '7days': {
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - 7);
      weekStart.setHours(0, 0, 0, 0);
      return { start: weekStart.toISOString(), end: end.toISOString() };
    }
    case '30days': {
      const monthStart = new Date(now);
      monthStart.setDate(monthStart.getDate() - 30);
      monthStart.setHours(0, 0, 0, 0);
      return { start: monthStart.toISOString(), end: end.toISOString() };
    }
    case 'year': {
      const yearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
      return { start: yearStart.toISOString(), end: end.toISOString() };
    }
    case 'custom': {
      if (!customStartDate || !customEndDate) {
        const fallbackStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
        return { start: fallbackStart.toISOString(), end: end.toISOString() };
      }
      const customStart = new Date(customStartDate);
      customStart.setHours(0, 0, 0, 0);
      const customEnd = new Date(customEndDate);
      customEnd.setHours(23, 59, 59, 999);
      return { start: customStart.toISOString(), end: customEnd.toISOString() };
    }
    default: {
      const defaultStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
      return { start: defaultStart.toISOString(), end: end.toISOString() };
    }
  }
}

const ROLE_DASHBOARD_ROUTES: Record<string, string> = {
  organizer: '/dashboard/organisator',
  guide: '/dashboard/guide',
  pilgrim: '/dashboard/pilgrim',
};

async function authenticateAdminUser(): Promise<User | null> {
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    return null;
  }

  const adminUser = await checkUserRole('admin');
  if (!adminUser) {
    return null;
  }

  return authUser;
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function formatDate(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
}

function formatDateTime(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildChartData(timeline: StatsData['timeline']) {
  return timeline.map((item) => ({
    date: formatDate(item.date),
    revenue: item.revenue,
    bookings: item.bookings,
    pilgrims: item.pilgrims,
  }));
}

async function fetchAdminStats(
  dateRange: DateRange,
  customStartDate: string,
  customEndDate: string,
): Promise<StatsData> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }

  const { start, end } = getDateRange(dateRange, customStartDate, customEndDate);

  const response = await fetch(
    `/api/admin/statistieken?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`,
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

  return response.json();
}

async function getRedirectPathForNonAdmin(userId: string): Promise<string> {
  const dbUser = await userService.getById(userId);
  if (!dbUser) {
    return '/login';
  }

  const { getPrimaryRole } = await import('@/lib/helpers/role-utils');
  const primaryRole = getPrimaryRole(dbUser.role);
  if (!primaryRole) {
    return '/login';
  }
  return ROLE_DASHBOARD_ROUTES[primaryRole] || '/login';
}

async function resolveAdminOrRedirect(): Promise<
  { type: 'admin'; user: User } | { type: 'redirect'; path: string }
> {
  const adminUser = await authenticateAdminUser();
  if (adminUser) {
    return { type: 'admin', user: adminUser };
  }

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) {
    return { type: 'redirect', path: '/login' };
  }

  const redirectPath = await getRedirectPathForNonAdmin(authUser.id);
  return { type: 'redirect', path: redirectPath };
}

function renderChart(
  chartView: 'revenue' | 'bookings' | 'pilgrims',
  chartData: Array<{ date: string; revenue: number; bookings: number; pilgrims: number }>,
) {
  if (chartView === 'revenue') {
    return (
      <AreaChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis />
        <Tooltip formatter={(value: number) => formatCurrency(value)} />
        <Area type="monotone" dataKey="revenue" stroke="#eab308" fill="#eab308" fillOpacity={0.6} />
      </AreaChart>
    );
  }

  if (chartView === 'bookings') {
    return (
      <BarChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" />
        <YAxis />
        <Tooltip />
        <Bar dataKey="bookings" fill="#eab308" />
      </BarChart>
    );
  }

  return (
    <BarChart data={chartData}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip />
      <Bar dataKey="pilgrims" fill="#eab308" />
    </BarChart>
  );
}

function DashboardStats({
  statsData,
  chartView,
  setChartView,
  chartData,
}: {
  statsData: StatsData;
  chartView: 'revenue' | 'bookings' | 'pilgrims';
  setChartView: (view: 'revenue' | 'bookings' | 'pilgrims') => void;
  chartData: Array<{ date: string; revenue: number; bookings: number; pilgrims: number }>;
}) {
  const roomsPercentage =
    statsData.kpis.total_revenue > 0
      ? (statsData.kpis.rooms_revenue / statsData.kpis.total_revenue) * 100
      : 0;
  const extrasPercentage =
    statsData.kpis.total_revenue > 0
      ? (statsData.kpis.extras_revenue / statsData.kpis.total_revenue) * 100
      : 0;

  return (
    <>
      {/* KPI Cards - Rij 1 */}
      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <SectionTitle title="Totale omzet" className="mb-2" />
          <div className="mb-1 text-4xl font-bold text-yellow-400">
            {formatCurrency(statsData.kpis.total_revenue)}
          </div>
        </div>
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <SectionTitle title="Aantal boekingen" className="mb-2" />
          <div className="mb-1 text-4xl font-bold text-yellow-400">
            {statsData.kpis.total_bookings}
          </div>
        </div>
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <SectionTitle title="Actieve pelgrims" className="mb-2" />
          <div className="mb-1 text-4xl font-bold text-yellow-400">
            {statsData.kpis.active_pilgrims}
          </div>
          <div className="text-sm text-gray-500">Nu op reis/gepland</div>
        </div>
        <div className="rounded-xl bg-white p-6 text-center shadow-sm">
          <SectionTitle title="Actieve organizations" className="mb-2" />
          <div className="mb-1 text-4xl font-bold text-yellow-400">
            {statsData.kpis.active_organizations}
          </div>
          <div className="text-sm text-gray-500">Laatste 5 dagen</div>
        </div>
      </div>

      {/* Activiteiten Monitor - Rij 2 */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Actief" />
          {statsData.organizations.active_list.length > 0 ? (
            <div className="max-h-96 overflow-y-auto">
              {statsData.organizations.active_list.map((org, index) => (
                <DashboardRow
                  key={index}
                  label={org.name}
                  subLabel={`Laatste login: ${formatDateTime(org.last_login)}`}
                  statusColor="bg-green-500"
                />
              ))}
            </div>
          ) : (
            <p className="text-base text-gray-500">
              Geen actieve organizations in de afgelopen 5 dagen
            </p>
          )}
        </div>
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Aandacht vereist" />
          {statsData.organizations.inactive_list.length > 0 ? (
            <div className="max-h-96 overflow-y-auto">
              {statsData.organizations.inactive_list.map((org, index) => (
                <DashboardRow
                  key={index}
                  label={org.name}
                  subLabel={
                    org.lastLogin
                      ? `Laatste login: ${formatDateTime(org.lastLogin)}`
                      : 'Nog nooit ingelogd'
                  }
                  statusColor="bg-red-500"
                />
              ))}
            </div>
          ) : (
            <p className="text-base text-gray-500">Alle organizations zijn actief</p>
          )}
        </div>
      </div>

      {/* Main Chart & Breakdown - Rij 3 */}
      <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl bg-white p-6 shadow-sm lg:col-span-2">
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-800">Overzicht</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setChartView('revenue')}
                className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                  chartView === 'revenue'
                    ? 'bg-yellow-400 text-black hover:bg-yellow-500'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Omzet
              </button>
              <button
                onClick={() => setChartView('bookings')}
                className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                  chartView === 'bookings'
                    ? 'bg-yellow-400 text-black hover:bg-yellow-500'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Boekingen
              </button>
              <button
                onClick={() => setChartView('pilgrims')}
                className={`rounded-lg px-4 py-2 font-medium transition-colors ${
                  chartView === 'pilgrims'
                    ? 'bg-yellow-400 text-black hover:bg-yellow-500'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Nieuwe Pelgrims
              </button>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={400}>
            {renderChart(chartView, chartData)}
          </ResponsiveContainer>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Omzet verdeling" />
          <div className="space-y-4">
            <div>
              <div className="mb-4 text-2xl font-bold text-yellow-400">
                {formatCurrency(statsData.kpis.total_revenue)}
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-between">
                <span className="text-base text-gray-600">Kamers</span>
                <span className="text-base font-medium text-gray-900">
                  {formatCurrency(statsData.kpis.rooms_revenue)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-200">
                <div
                  className="h-2 rounded-full bg-yellow-400"
                  style={{ width: `${roomsPercentage}%` }}
                ></div>
              </div>
            </div>
            <div>
              <div className="mb-2 flex justify-between">
                <span className="text-base text-gray-600">Extra&apos;s</span>
                <span className="text-base font-medium text-gray-900">
                  {formatCurrency(statsData.kpis.extras_revenue)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-gray-200">
                <div
                  className="h-2 rounded-full bg-yellow-500"
                  style={{ width: `${extrasPercentage}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Details & Financien - Rij 4 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Top 5 organizations" />
          {statsData.top_organizations.length > 0 ? (
            <div>
              {statsData.top_organizations.map((org, index) => (
                <DashboardRow
                  key={index}
                  label={`${index + 1}. ${org.name}`}
                  subLabel={`${org.bookings} boekingen`}
                  value={formatCurrency(org.revenue)}
                />
              ))}
            </div>
          ) : (
            <p className="text-base text-gray-500">Geen data beschikbaar</p>
          )}
        </div>
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Betaalstatus" />
          <div>
            <DashboardRow
              label="Betaald"
              value={statsData.payment_status.paid}
              statusColor="bg-green-500"
              valueColor="text-green-600"
            />
            <DashboardRow
              label="Aanbetaald"
              value={statsData.payment_status.deposit_paid}
              statusColor="bg-orange-500"
              valueColor="text-orange-600"
            />
            <DashboardRow
              label="Openstaand"
              value={statsData.payment_status.unpaid}
              statusColor="bg-red-500"
              valueColor="text-red-600"
              className="border-0"
            />
          </div>
        </div>
        <div className="rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Betaalmethodes" />
          {statsData.payment_providers.length > 0 ? (
            <div>
              {statsData.payment_providers.map((provider, index) => (
                <DashboardRow key={index} label={provider.provider} value={provider.count} />
              ))}
            </div>
          ) : (
            <p className="text-base text-gray-500">Geen data beschikbaar</p>
          )}
        </div>
      </div>
    </>
  );
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [chartView, setChartView] = useState<'revenue' | 'bookings' | 'pilgrims'>('revenue');

  useEffect(() => {
    const getUser = async () => {
      try {
        const result = await resolveAdminOrRedirect();
        if (result.type === 'redirect') {
          router.push(result.path);
          return;
        }
        setUser(result.user);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };
    getUser();
  }, [router]);

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAdminStats(dateRange, customStartDate, customEndDate);
      setStatsData(data);
    } catch (error: unknown) {
      console.error('Error loading stats:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het laden van de statistieken',
      );
    } finally {
      setLoading(false);
    }
  }, [dateRange, customStartDate, customEndDate]);

  useEffect(() => {
    if (user) {
      loadStats();
    }
  }, [user, loadStats]);

  const chartData = statsData?.timeline ? buildChartData(statsData.timeline) : [];

  if (loading && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="dashboard" />
        <PageContainer>
          <div className="text-center">Laden...</div>
        </PageContainer>
      </div>
    );
  }

  if (error && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="dashboard" />
        <PageContainer>
          <div className="text-center text-red-600">{error}</div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="dashboard" />

      <PageContainer>
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Dashboard" />

          {/* Date Range Selector */}
          <div className="flex items-center gap-4">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="today">Vandaag</option>
              <option value="7days">7 dagen</option>
              <option value="30days">30 dagen</option>
              <option value="year">Dit jaar</option>
              <option value="custom">Aangepast</option>
            </select>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">t/m</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {statsData && (
          <DashboardStats
            statsData={statsData}
            chartView={chartView}
            setChartView={setChartView}
            chartData={chartData}
          />
        )}
      </PageContainer>
    </div>
  );
}
