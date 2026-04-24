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

import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { User } from '@supabase/supabase-js';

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
type ChartView = 'revenue' | 'bookings' | 'pilgrims';

interface DateRangeResult {
  start: string;
  end: string;
}

function createDateRangeFromDaysAgo(daysAgo: number, endDate: Date): DateRangeResult {
  const start = new Date(endDate);
  start.setDate(start.getDate() - daysAgo);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: endDate.toISOString() };
}

function createYearStartRange(endDate: Date): DateRangeResult {
  const yearStart = new Date(endDate.getFullYear(), 0, 1, 0, 0, 0);
  return { start: yearStart.toISOString(), end: endDate.toISOString() };
}

function createCustomRange(
  customStartDate: string,
  customEndDate: string,
  fallbackEnd: Date,
): DateRangeResult {
  if (!customStartDate || !customEndDate) {
    return createYearStartRange(fallbackEnd);
  }
  const start = new Date(customStartDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(customEndDate);
  end.setHours(23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
}

function computeDateRange(
  range: DateRange,
  customStartDate: string,
  customEndDate: string,
): DateRangeResult {
  const now = new Date();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  if (range === 'today') {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    return { start: todayStart.toISOString(), end: endOfDay.toISOString() };
  }
  if (range === '7days') {
    return createDateRangeFromDaysAgo(7, endOfDay);
  }
  if (range === '30days') {
    return createDateRangeFromDaysAgo(30, endOfDay);
  }
  if (range === 'custom') {
    return createCustomRange(customStartDate, customEndDate, endOfDay);
  }
  return createYearStartRange(endOfDay);
}

interface ChartDataPoint {
  date: string;
  revenue: number;
  bookings: number;
  pilgrims: number;
}

function RevenueChart({ data }: { data: ChartDataPoint[] }) {
  const formatCurrencyValue = (value: number) => {
    return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(value);
  };

  return (
    <AreaChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip formatter={(value: number) => formatCurrencyValue(value)} />
      <Area type="monotone" dataKey="revenue" stroke="#eab308" fill="#eab308" fillOpacity={0.6} />
    </AreaChart>
  );
}

function BookingsChart({ data }: { data: ChartDataPoint[] }) {
  return (
    <BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip />
      <Bar dataKey="bookings" fill="#eab308" />
    </BarChart>
  );
}

function PilgrimsChart({ data }: { data: ChartDataPoint[] }) {
  return (
    <BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip />
      <Bar dataKey="pilgrims" fill="#eab308" />
    </BarChart>
  );
}

const CHART_COMPONENTS: Record<ChartView, React.FC<{ data: ChartDataPoint[] }>> = {
  revenue: RevenueChart,
  bookings: BookingsChart,
  pilgrims: PilgrimsChart,
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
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

function formatShortDate(dateString: string) {
  const date = new Date(dateString);
  return date.toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
}

function computeRevenuePercentage(partAmount: number, totalRevenue: number) {
  return totalRevenue > 0 ? (partAmount / totalRevenue) * 100 : 0;
}

function getInactiveLoginText(lastLoginDate: string | null) {
  if (!lastLoginDate) {
    return 'Nog nooit ingelogd';
  }
  return `Laatste login: ${formatDateTime(lastLoginDate)}`;
}

function ActieveOrganisatiesList({ list }: { list: StatsData['organisations']['active_list'] }) {
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Actieve Organisaties" className="mb-4" />
      {list.length > 0 ? (
        <div className="max-h-96 space-y-3 overflow-y-auto">
          {list.map((org, index) => (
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
        <p className="text-base text-gray-500">Geen actieve organisaties in de afgelopen 5 dagen</p>
      )}
    </div>
  );
}

function InactieveOrganisatiesList({
  list,
}: {
  list: StatsData['organisations']['inactive_list'];
}) {
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Inactieve Organisaties" className="mb-4" />
      {list.length > 0 ? (
        <div className="max-h-96 space-y-3 overflow-y-auto">
          {list.map((org, index) => (
            <div
              key={index}
              className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
            >
              <div>
                <div className="font-medium text-gray-900">{org.name}</div>
                <div className="text-base text-gray-600">
                  {getInactiveLoginText(org.lastLoginDate)}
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
  );
}

function OmzetVerdelingCard({ kpis }: { kpis: StatsData['kpis'] }) {
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Omzet Verdeling" className="mb-4" />
      <div className="space-y-4">
        <div>
          <div className="mb-2 flex justify-between">
            <span className="text-base text-gray-600">Kamers</span>
            <span className="text-base font-semibold text-gray-900">
              {formatCurrency(kpis.total_rooms_amount)}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-200">
            <div
              className="h-2 rounded-full bg-yellow-400"
              style={{
                width: `${computeRevenuePercentage(kpis.total_rooms_amount, kpis.total_revenue)}%`,
              }}
            ></div>
          </div>
        </div>
        <div>
          <div className="mb-2 flex justify-between">
            <span className="text-base text-gray-600">Extra&apos;s</span>
            <span className="text-base font-semibold text-gray-900">
              {formatCurrency(kpis.total_extras_amount)}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-200">
            <div
              className="h-2 rounded-full bg-yellow-500"
              style={{
                width: `${computeRevenuePercentage(kpis.total_extras_amount, kpis.total_revenue)}%`,
              }}
            ></div>
          </div>
        </div>
        <div className="border-t border-gray-200 pt-4">
          <div className="flex justify-between">
            <span className="text-base font-semibold text-gray-900">Totaal</span>
            <span className="text-lg font-bold text-yellow-400">
              {formatCurrency(kpis.total_revenue)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function TopOrganisatiesCard({ organisations }: { organisations: StatsData['top_organisations'] }) {
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Top 5 Organisaties" className="mb-4" />
      {organisations.length > 0 ? (
        <div className="space-y-2">
          {organisations.map((org, index) => (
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
                <div className="font-semibold text-gray-900">{formatCurrency(org.revenue)}</div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-base text-gray-500">Geen data beschikbaar</p>
      )}
    </div>
  );
}

function BetalingsStatusCard({ paymentStatus }: { paymentStatus: StatsData['payment_status'] }) {
  return (
    <div className="rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Betalingsstatus" className="mb-4" />
      <div className="space-y-1">
        <div className="flex justify-between">
          <span className="text-base text-gray-600">Betaald:</span>
          <span className="text-base font-semibold text-green-600">{paymentStatus.paid}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-base text-gray-600">Aanbetaald:</span>
          <span className="text-base font-semibold text-orange-600">
            {paymentStatus.deposit_paid}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-base text-gray-600">Openstaand:</span>
          <span className="text-base font-semibold text-red-600">{paymentStatus.unpaid}</span>
        </div>
      </div>
    </div>
  );
}

export default function AdminStatistiekenPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [chartView, setChartView] = useState<ChartView>('revenue');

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
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };
    getUser();
  }, [router]);

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const { start, end } = computeDateRange(dateRange, customStartDate, customEndDate);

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
    } catch (err: unknown) {
      console.error('Error loading stats:', err);
      setError(
        err instanceof Error
          ? err.message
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

  const getChartData = () => {
    if (!statsData?.timeline) {
      return [];
    }
    return statsData.timeline.map((item) => ({
      date: formatShortDate(item.date),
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
            {/* KPI Cards */}
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-sm text-gray-600">Totale Omzet</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatCurrency(statsData.kpis.total_revenue)}
                </div>
              </div>
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Aantal Boekingen</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_bookings}
                </div>
              </div>
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Actieve Pelgrims</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_pilgrims}
                </div>
                <div className="text-base text-gray-500">Nu op reis/gepland</div>
              </div>
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-base text-gray-600">Actieve Organisaties</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.active_organisations}
                </div>
                <div className="text-base text-gray-500">Laatste 5 dagen</div>
              </div>
            </div>

            {/* Organisatie Activiteit Monitor */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ActieveOrganisatiesList list={statsData.organisations.active_list} />
              <InactieveOrganisatiesList list={statsData.organisations.inactive_list} />
            </div>

            {/* Omzet & Grafieken */}
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <OmzetVerdelingCard kpis={statsData.kpis} />

              <div className="rounded-xl bg-white p-6 shadow-sm lg:col-span-2">
                <div className="mb-6 flex items-center justify-between">
                  <SectionTitle title="Overzicht" className="mb-0" />
                  <div className="flex gap-2">
                    <button
                      type="button"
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
                      type="button"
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
                      type="button"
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
                  {(() => {
                    const ChartComponent = CHART_COMPONENTS[chartView];
                    return <ChartComponent data={getChartData()} />;
                  })()}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Lijsten */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <TopOrganisatiesCard organisations={statsData.top_organisations} />
              <BetalingsStatusCard paymentStatus={statsData.payment_status} />
            </div>
          </>
        )}
      </PageContainer>
    </div>
  );
}
