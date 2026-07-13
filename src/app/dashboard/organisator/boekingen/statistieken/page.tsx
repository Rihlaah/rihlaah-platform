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

import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { User as SupabaseUser } from '@supabase/supabase-js';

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
      male: number;
      female: number;
    };
    average_age: number;
    medical_count: number;
    mobility_count: number;
    total_for_demo: number;
  };
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';
type ChartView = 'revenue' | 'bookings' | 'pilgrims';

interface DateRangeResult {
  start: string;
  end: string;
}

function buildEndOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
}

function buildTodayRange(now: Date): DateRangeResult {
  const end = buildEndOfDay(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildWeekRange(now: Date): DateRangeResult {
  const end = buildEndOfDay(now);
  const start = new Date(now);
  start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildMonthRange(now: Date): DateRangeResult {
  const end = buildEndOfDay(now);
  const start = new Date(now);
  start.setDate(start.getDate() - 30);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildYearRange(now: Date): DateRangeResult {
  const end = buildEndOfDay(now);
  const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildCustomRange(now: Date, startDate: string, endDate: string): DateRangeResult {
  if (!startDate || !endDate) {
    return buildYearRange(now);
  }
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);
  return { start: start.toISOString(), end: end.toISOString() };
}

function resolveDateRange(
  range: DateRange,
  customStartDate: string,
  customEndDate: string,
): DateRangeResult {
  const now = new Date();
  switch (range) {
    case 'today':
      return buildTodayRange(now);
    case '7days':
      return buildWeekRange(now);
    case '30days':
      return buildMonthRange(now);
    case 'year':
      return buildYearRange(now);
    case 'custom':
      return buildCustomRange(now, customStartDate, customEndDate);
    default:
      return buildYearRange(now);
  }
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function formatChartDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('nl-NL', { day: '2-digit', month: '2-digit' });
}

interface ChartButtonProps {
  view: ChartView;
  current: ChartView;
  label: string;
  onClick: (view: ChartView) => void;
}

function ChartButton({ view, current, label, onClick }: ChartButtonProps) {
  const isActive = view === current;
  const activeClass = 'bg-yellow-400 text-black hover:bg-yellow-500';
  const inactiveClass = 'bg-gray-100 text-gray-700 hover:bg-gray-200';
  return (
    <button
      type="button"
      onClick={() => onClick(view)}
      className={`rounded-lg px-4 py-2 font-medium transition-colors ${isActive ? activeClass : inactiveClass}`}
    >
      {label}
    </button>
  );
}

interface RevenueChartProps {
  data: ReturnType<typeof buildChartData>;
}

function RevenueChart({ data }: RevenueChartProps) {
  return (
    <AreaChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip formatter={(value: number) => formatCurrency(value)} />
      <Area type="monotone" dataKey="revenue" stroke="#eab308" fill="#eab308" fillOpacity={0.6} />
    </AreaChart>
  );
}

interface CountChartProps {
  data: ReturnType<typeof buildChartData>;
  dataKey: 'bookings' | 'pilgrims';
}

function CountChart({ data, dataKey }: CountChartProps) {
  return (
    <BarChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip />
      <Bar dataKey={dataKey} fill="#eab308" />
    </BarChart>
  );
}

interface PilgrimPercentageProps {
  count: number;
  total: number;
}

function PilgrimPercentage({ count, total }: PilgrimPercentageProps) {
  if (total <= 0) {
    return null;
  }
  return <span className="ml-1 text-gray-500">({((count / total) * 100).toFixed(0)}%)</span>;
}

function buildChartData(statsData: StatsData) {
  return statsData.timeline.map((item) => ({
    date: formatChartDate(item.date),
    revenue: item.revenue,
    bookings: item.bookings,
    pilgrims: item.pilgrims,
    cancellations: item.cancellations,
  }));
}

interface ChartSectionProps {
  statsData: StatsData;
  chartView: ChartView;
  onChartViewChange: (view: ChartView) => void;
}

function ChartSection({ statsData, chartView, onChartViewChange }: ChartSectionProps) {
  const chartData = buildChartData(statsData);
  const countDataKey: 'bookings' | 'pilgrims' = chartView === 'bookings' ? 'bookings' : 'pilgrims';

  return (
    <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <SectionTitle title="Overzicht" />
        <div className="flex gap-2">
          <ChartButton
            view="revenue"
            current={chartView}
            label="Omzet"
            onClick={onChartViewChange}
          />
          <ChartButton
            view="bookings"
            current={chartView}
            label="Boekingen"
            onClick={onChartViewChange}
          />
          <ChartButton
            view="pilgrims"
            current={chartView}
            label="Pelgrims"
            onClick={onChartViewChange}
          />
        </div>
      </div>
      <ResponsiveContainer width="100%" height={400}>
        {chartView === 'revenue' ? (
          <RevenueChart data={chartData} />
        ) : (
          <CountChart data={chartData} dataKey={countDataKey} />
        )}
      </ResponsiveContainer>
    </div>
  );
}

interface TopTripEntry {
  name: string;
  booking_count: number;
  revenue: number;
}

interface TopTripsListProps {
  topTrips: TopTripEntry[];
}

function TopTripsList({ topTrips }: TopTripsListProps) {
  if (topTrips.length === 0) {
    return null;
  }
  return (
    <div>
      <div className="mb-2 text-base text-gray-600">Top 3 reizen</div>
      <div className="space-y-2">
        {topTrips.map((trip, index) => (
          <div
            key={index}
            className="flex items-center justify-between border-b border-gray-100 py-2 last:border-0"
          >
            <div>
              <div className="font-medium text-gray-900">
                {index + 1}. {trip.name}
              </div>
              <div className="text-base text-gray-600">{trip.booking_count} boekingen</div>
            </div>
            <div className="text-right">
              <div className="font-semibold text-gray-900">{formatCurrency(trip.revenue)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StatistiekenPage() {
  const router = useRouter();
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [statsData, setStatsData] = useState<StatsData | null>(null);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [chartView, setChartView] = useState<ChartView>('revenue');

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      setPageError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const { start, end } = resolveDateRange(dateRange, customStartDate, customEndDate);

      const organizationId = getCurrentOrganizationId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      };
      if (organizationId) {
        headers['X-Organization-Id'] = organizationId;
      }
      const response = await fetch(
        `/api/organizer/statistieken?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`,
        { headers },
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
      }

      const data: StatsData = await response.json();
      setStatsData(data);
    } catch (err: unknown) {
      console.error('Error loading stats:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het laden van de statistieken';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, [dateRange, customStartDate, customEndDate]);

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

  useEffect(() => {
    if (user) {
      loadStats();
    }
  }, [user, loadStats]);

  if (loading && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen-statistieken" />
        <PageContainer>
          <div className="text-center">Laden...</div>
        </PageContainer>
      </div>
    );
  }

  if (pageError && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen-statistieken" />
        <PageContainer>
          <div className="text-center text-red-600">{pageError}</div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-statistieken" />

      <PageContainer>
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title="Statistieken" />

          {/* Date Range Selector */}
          <div className="flex items-center gap-4">
            <select
              aria-label="Periode selecteren"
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
                  aria-label="Startdatum"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">t/m</span>
                <input
                  type="date"
                  aria-label="Einddatum"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            )}
          </div>
        </div>

        {pageError && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{pageError}</p>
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
            <ChartSection
              statsData={statsData}
              chartView={chartView}
              onChartViewChange={setChartView}
            />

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
                <TopTripsList topTrips={statsData.trips.top_trips ?? []} />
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
                        {statsData.pilgrims.gender_counts.male}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-base text-gray-700">Vrouw</span>
                      <span className="text-base font-semibold text-gray-900">
                        {statsData.pilgrims.gender_counts.female}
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
                      <PilgrimPercentage
                        count={statsData.pilgrims.medical_count}
                        total={statsData.pilgrims.total_for_demo}
                      />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-base text-gray-700">Mobiliteit</span>
                    <span className="text-base font-semibold text-gray-900">
                      {statsData.pilgrims.mobility_count}
                      <PilgrimPercentage
                        count={statsData.pilgrims.mobility_count}
                        total={statsData.pilgrims.total_for_demo}
                      />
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
