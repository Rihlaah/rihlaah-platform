'use client';

import { useEffect,useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { checkUserRole } from '@/lib/auth-utils';
import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardRow from '@/components/dashboard/DashboardRow';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

interface StatsData {
  kpis: {
    total_revenue: number;
    rooms_revenue: number;
    extras_revenue: number;
    total_bookings: number;
    active_pilgrims: number;
    active_organisations: number;
  };
  organisations: {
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
  top_organisations: Array<{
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

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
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
          // Redirect to appropriate dashboard based on role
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

  useEffect(() => {
    if (user) {
      loadStats();
    }
  }, [user, dateRange, customStartDate, customEndDate]);

  const getDateRange = (): { start: string; end: string } => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    switch (dateRange) {
      case 'today':
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
        return {
          start: todayStart.toISOString(),
          end: end.toISOString(),
        };
      case '7days':
        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - 7);
        weekStart.setHours(0, 0, 0, 0);
        return {
          start: weekStart.toISOString(),
          end: end.toISOString(),
        };
      case '30days':
        const monthStart = new Date(now);
        monthStart.setDate(monthStart.getDate() - 30);
        monthStart.setHours(0, 0, 0, 0);
        return {
          start: monthStart.toISOString(),
          end: end.toISOString(),
        };
      case 'year':
        const yearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
        return {
          start: yearStart.toISOString(),
          end: end.toISOString(),
        };
      case 'custom':
        if (!customStartDate || !customEndDate) {
          const fallbackStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
          return {
            start: fallbackStart.toISOString(),
            end: end.toISOString(),
          };
        }
        const customStart = new Date(customStartDate);
        customStart.setHours(0, 0, 0, 0);
        const customEnd = new Date(customEndDate);
        customEnd.setHours(23, 59, 59, 999);
        return {
          start: customStart.toISOString(),
          end: customEnd.toISOString(),
        };
      default:
        const defaultStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
        return {
          start: defaultStart.toISOString(),
          end: end.toISOString(),
        };
    }
  };

  const loadStats = async () => {
    try {
      setLoading(true);
      setError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const { start, end } = getDateRange();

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

      const data = await response.json();
      setStatsData(data);
    } catch (error: any) {
      console.error('Error loading stats:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de statistieken');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getChartData = () => {
    if (!statsData?.timeline) {return [];}
    return statsData.timeline.map((item) => ({
      date: formatDate(item.date),
      revenue: item.revenue,
      bookings: item.bookings,
      pilgrims: item.pilgrims,
    }));
  };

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
          <>
            {/* KPI Cards - Rij 1 */}
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              {/* Totale Omzet */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <SectionTitle title="Totale omzet" className="mb-2" />
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatCurrency(statsData.kpis.total_revenue)}
                </div>
              </div>

              {/* Aantal Boekingen */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <SectionTitle title="Aantal boekingen" className="mb-2" />
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_bookings}
                </div>
              </div>

              {/* Actieve Pelgrims */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <SectionTitle title="Actieve pelgrims" className="mb-2" />
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_pilgrims}
                </div>
                <div className="text-sm text-gray-500">Nu op reis/gepland</div>
              </div>

              {/* Actieve Organisaties */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <SectionTitle title="Actieve organisaties" className="mb-2" />
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_organisations}
                </div>
                <div className="text-sm text-gray-500">Laatste 5 dagen</div>
              </div>
            </div>

            {/* Activiteiten Monitor - Rij 2 */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Actieve Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Actief" />
                {statsData.organisations.active_list.length > 0 ? (
                  <div className="max-h-96 overflow-y-auto">
                    {statsData.organisations.active_list.map((org, index) => (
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
                    Geen actieve organisaties in de afgelopen 5 dagen
                  </p>
                )}
              </div>

              {/* Inactieve Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Aandacht vereist" />
                {statsData.organisations.inactive_list.length > 0 ? (
                  <div className="max-h-96 overflow-y-auto">
                    {statsData.organisations.inactive_list.map((org, index) => (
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
                  <p className="text-base text-gray-500">Alle organisaties zijn actief</p>
                )}
              </div>
            </div>

            {/* Main Chart & Breakdown - Rij 3 */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Grote Grafiek */}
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
                  {chartView === 'revenue' ? (
                    <AreaChart data={getChartData()}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip formatter={(value: number) => formatCurrency(value)} />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#eab308"
                        fill="#eab308"
                        fillOpacity={0.6}
                      />
                    </AreaChart>
                  ) : chartView === 'bookings' ? (
                    <BarChart data={getChartData()}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="bookings" fill="#eab308" />
                    </BarChart>
                  ) : (
                    <BarChart data={getChartData()}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="pilgrims" fill="#eab308" />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>

              {/* Omzet Verdeling Card */}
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
                        style={{
                          width: `${
                            statsData.kpis.total_revenue > 0
                              ? (statsData.kpis.rooms_revenue / statsData.kpis.total_revenue) * 100
                              : 0
                          }%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex justify-between">
                      <span className="text-base text-gray-600">Extra's</span>
                      <span className="text-base font-medium text-gray-900">
                        {formatCurrency(statsData.kpis.extras_revenue)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-200">
                      <div
                        className="h-2 rounded-full bg-yellow-500"
                        style={{
                          width: `${
                            statsData.kpis.total_revenue > 0
                              ? (statsData.kpis.extras_revenue / statsData.kpis.total_revenue) * 100
                              : 0
                          }%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Details & Financiën - Rij 4 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Top 5 Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Top 5 organisaties" />
                {statsData.top_organisations.length > 0 ? (
                  <div>
                    {statsData.top_organisations.map((org, index) => (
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

              {/* Betalingsstatus */}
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

              {/* Betaalmethodes */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Betaalmethodes" />
                {statsData.payment_providers && statsData.payment_providers.length > 0 ? (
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
        )}
      </PageContainer>
    </div>
  );
}
