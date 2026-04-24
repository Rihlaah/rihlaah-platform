'use client';

import { useEffect, useState } from 'react';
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
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

interface StatsData {
  kpis: {
    total_bookings: number;
    total_pilgrims: number;
    total_revenue: number;
    cancelled_bookings: number;
    average_revenue: number;
    average_pilgrims_per_booking: number;
    average_lead_time: number;
    payment_status_counts: {
      paid: number;
      deposit_paid: number;
      unpaid: number;
    };
    overdue_count: number;
  };
  timeline: Array<{
    date: string;
    revenue: number;
    bookings: number;
    pilgrims: number;
    cancellations: number;
  }>;
  trips: {
    total_active_trips: number;
    top_trips: Array<{
      name: string;
      booking_count: number;
      revenue: number;
    }>;
  };
  pilgrims: {
    gender_counts: {
      man: number;
      vrouw: number;
    };
    average_age: number;
    medical_count: number;
    mobility_count: number;
    total_for_demo: number;
  };
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

export default function StatistiekenPage() {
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
          // Fallback to year if custom dates not set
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
        `/api/organizer/statistieken?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`,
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

  const getChartData = () => {
    if (!statsData?.timeline) {
      return [];
    }
    return statsData.timeline.map((item) => ({
      date: formatDate(item.date),
      revenue: item.revenue,
      bookings: item.bookings,
      pilgrims: item.pilgrims,
      cancellations: item.cancellations,
    }));
  };

  if (loading && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-statistieken" />
        <PageContainer>
          <div className="text-center">Laden...</div>
        </PageContainer>
      </div>
    );
  }

  if (error && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-statistieken" />
        <PageContainer>
          <div className="text-center text-red-600">{error}</div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen-statistieken" />

      <PageContainer>
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Statistieken" />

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
            {/* KPI Cards - Grid 4 kolommen, 2 rijen */}
            <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
              {/* Rij 1: Boekingen */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Boekingen</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_bookings}
                </div>
              </div>

              {/* Rij 1: Pelgrims */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Pelgrims</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_pilgrims}
                </div>
              </div>

              {/* Rij 1: Omzet */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Omzet</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatCurrency(statsData.kpis.total_revenue)}
                </div>
              </div>

              {/* Rij 1: Annuleringen */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Annuleringen</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.cancelled_bookings}
                </div>
              </div>

              {/* Rij 2: Gemiddelde omzet per boeking */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Gemiddelde omzet per boeking</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {formatCurrency(statsData.kpis.average_revenue)}
                </div>
              </div>

              {/* Rij 2: Gemiddeld aantal pelgrims per boeking */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Gem. pelgrims/boeking</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.average_pilgrims_per_booking.toFixed(1)}
                </div>
              </div>

              {/* Rij 2: Boeking voor vertrek */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">Boeking voor vertrek</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.average_lead_time} dagen
                </div>
                <div className="text-base text-gray-500">
                  Gemiddelde tijd tussen boeking en reis
                </div>
              </div>

              {/* Rij 2: Betaalstatus */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-center text-base text-gray-600">Betaalstatus</div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Betaald:</span>
                    <span className="text-base font-semibold text-green-600">
                      {statsData.kpis.payment_status_counts.paid}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Aanbetaald:</span>
                    <span className="text-base font-semibold text-orange-600">
                      {statsData.kpis.payment_status_counts.deposit_paid}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">Niet betaald:</span>
                    <span className="text-base font-semibold text-red-600">
                      {statsData.kpis.payment_status_counts.unpaid}
                    </span>
                  </div>
                  {statsData.kpis.overdue_count > 0 && (
                    <div className="mt-2 flex justify-between border-t pt-2">
                      <span className="text-base text-gray-600">Achterstallig:</span>
                      <span className="text-base font-semibold text-red-600">
                        {statsData.kpis.overdue_count}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Chart Section */}
            <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-6 flex items-center justify-between">
                <SectionTitle title="Overzicht" />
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
                    Pelgrims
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

            {/* Detail Blocks Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Reizen Block */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Reizen" className="mb-4" />
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">Totaal aantal reizen</div>
                  <div className="text-2xl font-bold text-yellow-400">
                    {statsData.trips.total_active_trips}
                  </div>
                </div>
                {statsData.trips.top_trips && statsData.trips.top_trips.length > 0 && (
                  <div>
                    <div className="mb-2 text-base text-gray-600">Top 3 reizen</div>
                    <div className="space-y-2">
                      {statsData.trips.top_trips.map((trip, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
                        >
                          <div>
                            <div className="font-medium text-gray-900">
                              {index + 1}. {trip.name}
                            </div>
                            <div className="text-base text-gray-600">
                              {trip.booking_count} boekingen
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-gray-900">
                              {formatCurrency(trip.revenue)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Pelgrims in boekingen Block */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title="Pelgrims in boekingen" className="mb-4" />
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">Totaal aantal</div>
                  <div className="text-2xl font-bold text-yellow-400">
                    {statsData.pilgrims.total_for_demo}
                  </div>
                </div>

                {/* Gender Distribution */}
                <div className="mb-4">
                  <div className="mb-2 text-base text-gray-600">Geslacht</div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base text-gray-700">Man</span>
                      <span className="text-base font-semibold text-gray-900">
                        {statsData.pilgrims.gender_counts.man}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-base text-gray-700">Vrouw</span>
                      <span className="text-base font-semibold text-gray-900">
                        {statsData.pilgrims.gender_counts.vrouw}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Average Age */}
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">Gemiddelde leeftijd</div>
                  <div className="text-xl font-bold text-yellow-400">
                    {statsData.pilgrims.average_age.toFixed(1)} jaar
                  </div>
                </div>

                {/* Medical & Mobility */}
                <div className="space-y-2 border-t border-gray-200 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-base text-gray-700">Medisch</span>
                    <span className="text-base font-semibold text-gray-900">
                      {statsData.pilgrims.medical_count}
                      {statsData.pilgrims.total_for_demo > 0 && (
                        <span className="ml-1 text-gray-500">
                          (
                          {(
                            (statsData.pilgrims.medical_count / statsData.pilgrims.total_for_demo) *
                            100
                          ).toFixed(0)}
                          %)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-base text-gray-700">Mobiliteit</span>
                    <span className="text-base font-semibold text-gray-900">
                      {statsData.pilgrims.mobility_count}
                      {statsData.pilgrims.total_for_demo > 0 && (
                        <span className="ml-1 text-gray-500">
                          (
                          {(
                            (statsData.pilgrims.mobility_count /
                              statsData.pilgrims.total_for_demo) *
                            100
                          ).toFixed(0)}
                          %)
                        </span>
                      )}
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
