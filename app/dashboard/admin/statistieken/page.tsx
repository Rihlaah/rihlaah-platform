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

import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

interface StatsData {
  kpis: {
    total_revenue: number;
    total_rooms_amount: number;
    total_extras_amount: number;
    total_bookings: number;
    active_pilgrims: number;
    active_organisations: number;
  };
  organisations: {
    active_count: number;
    active_list: Array<{
      name: string;
      last_login_date: string;
    }>;
    inactive_list: Array<{
      name: string;
      lastLoginDate: string | null;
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
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

export default function AdminStatistiekenPage() {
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
        setUser(authUser);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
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
          <PageTitle title="Statistieken" className="mb-0" />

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
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-sm text-gray-600">Totale Omzet</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatCurrency(statsData.kpis.total_revenue)}
                </div>
              </div>

              {/* Aantal Boekingen */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Aantal Boekingen</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_bookings}
                </div>
              </div>

              {/* Actieve Pelgrims */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Actieve Pelgrims</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_pilgrims}
                </div>
                <div className="text-base text-gray-500">Nu op reis/gepland</div>
              </div>

              {/* Actieve Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Actieve Organisaties</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_organisations}
                </div>
                <div className="text-base text-gray-500">Laatste 5 dagen</div>
              </div>
            </div>

            {/* Organisatie Activiteit Monitor - Rij 2 */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Actieve Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Actieve Organisaties" className="mb-4" />
                {statsData.organisations.active_list.length > 0 ? (
                  <div className="max-h-96 space-y-3 overflow-y-auto">
                    {statsData.organisations.active_list.map((org, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
                      >
                        <div>
                          <div className="font-medium text-gray-900">{org.name}</div>
                          <div className="text-base text-gray-600">
                            Laatste login: {formatDateTime(org.last_login_date)}
                          </div>
                        </div>
                        <div className="h-3 w-3 rounded-full bg-green-500"></div>
                      </div>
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
                <SectionTitle title="Inactieve Organisaties" className="mb-4" />
                {statsData.organisations.inactive_list.length > 0 ? (
                  <div className="max-h-96 space-y-3 overflow-y-auto">
                    {statsData.organisations.inactive_list.map((org, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
                      >
                        <div>
                          <div className="font-medium text-gray-900">{org.name}</div>
                          <div className="text-base text-gray-600">
                            {org.lastLoginDate
                              ? `Laatste login: ${formatDateTime(org.lastLoginDate)}`
                              : 'Nog nooit ingelogd'}
                          </div>
                        </div>
                        <div className="h-3 w-3 rounded-full bg-red-500"></div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-base text-gray-500">Alle organisaties zijn actief</p>
                )}
              </div>
            </div>

            {/* Omzet & Grafieken - Rij 3 */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Omzet Verdeling Card */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Omzet Verdeling" className="mb-4" />
                <div className="space-y-4">
                  <div>
                    <div className="mb-2 flex justify-between">
                      <span className="text-base text-gray-600">Kamers</span>
                      <span className="text-base font-semibold text-gray-900">
                        {formatCurrency(statsData.kpis.total_rooms_amount)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-200">
                      <div
                        className="h-2 rounded-full bg-yellow-400"
                        style={{
                          width: `${
                            statsData.kpis.total_revenue > 0
                              ? (statsData.kpis.total_rooms_amount / statsData.kpis.total_revenue) *
                                100
                              : 0
                          }%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 flex justify-between">
                      <span className="text-base text-gray-600">Extra's</span>
                      <span className="text-base font-semibold text-gray-900">
                        {formatCurrency(statsData.kpis.total_extras_amount)}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-200">
                      <div
                        className="h-2 rounded-full bg-yellow-500"
                        style={{
                          width: `${
                            statsData.kpis.total_revenue > 0
                              ? (statsData.kpis.total_extras_amount /
                                  statsData.kpis.total_revenue) *
                                100
                              : 0
                          }%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div className="border-t border-gray-200 pt-4">
                    <div className="flex justify-between">
                      <span className="text-base font-semibold text-gray-900">Totaal</span>
                      <span className="text-lg font-bold text-yellow-400">
                        {formatCurrency(statsData.kpis.total_revenue)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Grote Grafiek */}
              <div className="rounded-xl bg-white p-6 shadow-sm lg:col-span-2">
                <div className="mb-6 flex items-center justify-between">
                  <SectionTitle title="Overzicht" className="mb-0" />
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
            </div>

            {/* Lijsten - Rij 4 */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Top 5 Organisaties */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Top 5 Organisaties" className="mb-4" />
                {statsData.top_organisations.length > 0 ? (
                  <div className="space-y-2">
                    {statsData.top_organisations.map((org, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
                      >
                        <div>
                          <div className="font-medium text-gray-900">
                            {index + 1}. {org.name}
                          </div>
                          <div className="text-base text-gray-600">{org.bookings} boekingen</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-gray-900">
                            {formatCurrency(org.revenue)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-base text-gray-500">Geen data beschikbaar</p>
                )}
              </div>

              {/* Betalingsstatus */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Betalingsstatus" className="mb-4" />
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Betaald:</span>
                    <span className="text-base font-semibold text-green-600">
                      {statsData.payment_status.paid}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Aanbetaald:</span>
                    <span className="text-base font-semibold text-orange-600">
                      {statsData.payment_status.deposit_paid}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Openstaand:</span>
                    <span className="text-base font-semibold text-red-600">
                      {statsData.payment_status.unpaid}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </PageContainer>
    </div>
  );
}
