'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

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

import { formatCurrency } from '@/lib/i18n/format';
import { intlTagOf } from '@/lib/i18n/locale-registry';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useOrganizerStatistics } from '@/hooks/queries/useStats';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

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
      // Only sent by a backend that counts the overpaid status (card #631).
      overpaid?: number;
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

function formatChartDate(dateString: string, locale: EnabledLocale): string {
  return new Date(dateString).toLocaleDateString(intlTagOf(locale), {
    day: '2-digit',
    month: '2-digit',
  });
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
  const locale = useAppLocale();
  return (
    <AreaChart data={data}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="date" />
      <YAxis />
      <Tooltip formatter={(value) => formatCurrency(Number(value), locale)} />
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
  return <span className="ms-1 text-gray-500">({((count / total) * 100).toFixed(0)}%)</span>;
}

function buildChartData(statsData: StatsData, locale: EnabledLocale) {
  return statsData.timeline.map((item) => ({
    date: formatChartDate(item.date, locale),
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
  const translate = useTranslations('bookings.statistics');
  const locale = useAppLocale();
  const chartData = buildChartData(statsData, locale);
  const countDataKey: 'bookings' | 'pilgrims' = chartView === 'bookings' ? 'bookings' : 'pilgrims';

  return (
    <div className="mb-8 rounded-xl bg-white p-6 shadow-sm">
      <div className="mb-6 flex items-center justify-between">
        <SectionTitle title={translate('chart.title')} />
        <div className="flex gap-2">
          <ChartButton
            view="revenue"
            current={chartView}
            label={translate('chart.revenue')}
            onClick={onChartViewChange}
          />
          <ChartButton
            view="bookings"
            current={chartView}
            label={translate('chart.bookings')}
            onClick={onChartViewChange}
          />
          <ChartButton
            view="pilgrims"
            current={chartView}
            label={translate('chart.pilgrims')}
            onClick={onChartViewChange}
          />
        </div>
      </div>
      <div dir="ltr">
        <ResponsiveContainer width="100%" height={400}>
          {chartView === 'revenue' ? (
            <RevenueChart data={chartData} />
          ) : (
            <CountChart data={chartData} dataKey={countDataKey} />
          )}
        </ResponsiveContainer>
      </div>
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
  const translate = useTranslations('bookings.statistics');
  const locale = useAppLocale();
  if (topTrips.length === 0) {
    return null;
  }
  return (
    <div>
      <div className="mb-2 text-base text-gray-600">{translate('trips.top')}</div>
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
              <div className="text-base text-gray-600">
                {translate('trips.bookingCount', { count: trip.booking_count })}
              </div>
            </div>
            <div className="text-end">
              <div className="font-semibold text-gray-900">
                <bdi>{formatCurrency(trip.revenue, locale)}</bdi>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface StatistiekenPageData {
  statsData: StatsData | null;
  loading: boolean;
  pageError: string | null;
}

function useStatistiekenData(
  dateRange: DateRange,
  customStartDate: string,
  customEndDate: string,
): StatistiekenPageData {
  const { data: user, isPending: userPending } = useCurrentUser();

  const { start, end } = resolveDateRange(dateRange, customStartDate, customEndDate);
  const statsQuery = useOrganizerStatistics(user?.organization_id ?? null, { start, end });

  useDashboardGuard();

  return {
    statsData: (statsQuery.data as StatsData | undefined) ?? null,
    loading: userPending || statsQuery.isPending,
    pageError: statsQuery.error?.message ?? null,
  };
}

function OverpaidCountRow({ count }: { count: number | undefined }) {
  const translate = useTranslations('bookings.statistics');
  if (!count) {
    return null;
  }
  return (
    <div className="flex justify-between">
      <span className="text-base text-gray-600">{translate('paymentStatus.credit')}</span>
      <span className="text-base font-semibold text-blue-600">{count}</span>
    </div>
  );
}

export default function StatistiekenPage() {
  const translate = useTranslations('bookings.statistics');
  const locale = useAppLocale();
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [chartView, setChartView] = useState<ChartView>('revenue');

  const { statsData, loading, pageError } = useStatistiekenData(
    dateRange,
    customStartDate,
    customEndDate,
  );

  if (loading && !statsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen-statistieken" />
        <PageContainer>
          <div className="text-center">{translate('loading')}</div>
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
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <PageTitle title={translate('title')} />

          {/* Date Range Selector */}
          <div className="flex flex-wrap items-center gap-4">
            <select
              aria-label={translate('period.aria')}
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="today">{translate('period.today')}</option>
              <option value="7days">{translate('period.days7')}</option>
              <option value="30days">{translate('period.days30')}</option>
              <option value="year">{translate('period.year')}</option>
              <option value="custom">{translate('period.custom')}</option>
            </select>

            {dateRange === 'custom' && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label={translate('period.startDate')}
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">{translate('period.to')}</span>
                <input
                  type="date"
                  aria-label={translate('period.endDate')}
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
                <div className="mb-2 text-base text-gray-600">{translate('kpi.bookings')}</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_bookings}
                </div>
              </div>

              {/* Rij 1: Pelgrims */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">{translate('kpi.pilgrims')}</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.total_pilgrims}
                </div>
              </div>

              {/* Rij 1: Omzet */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">{translate('kpi.revenue')}</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  <bdi>{formatCurrency(statsData.kpis.total_revenue, locale)}</bdi>
                </div>
              </div>

              {/* Rij 1: Annuleringen */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">{translate('kpi.cancellations')}</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.cancelled_bookings}
                </div>
              </div>

              {/* Rij 2: Gemiddelde omzet per boeking */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">
                  {translate('kpi.averageRevenue')}
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  <bdi>{formatCurrency(statsData.kpis.average_revenue, locale)}</bdi>
                </div>
              </div>

              {/* Rij 2: Gemiddeld aantal pelgrims per boeking */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">
                  {translate('kpi.averagePilgrims')}
                </div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {statsData.kpis.average_pilgrims_per_booking.toFixed(1)}
                </div>
              </div>

              {/* Rij 2: Boeking voor vertrek */}
              <div className="rounded-xl bg-white p-6 text-center shadow-sm">
                <div className="mb-2 text-base text-gray-600">{translate('kpi.leadTime')}</div>
                <div className="mb-1 text-4xl font-bold text-yellow-400">
                  {translate('kpi.leadTimeDays', { count: statsData.kpis.average_lead_time })}
                </div>
                <div className="text-base text-gray-500">{translate('kpi.leadTimeHint')}</div>
              </div>

              {/* Rij 2: Betaalstatus */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <div className="mb-2 text-center text-base text-gray-600">
                  {translate('paymentStatus.title')}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">
                      {translate('paymentStatus.paid')}
                    </span>
                    <span className="text-base font-semibold text-green-600">
                      {statsData.kpis.payment_status_counts.paid}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">
                      {translate('paymentStatus.partlyPaid')}
                    </span>
                    <span className="text-base font-semibold text-orange-600">
                      {statsData.kpis.payment_status_counts.deposit_paid}
                    </span>
                  </div>
                  <OverpaidCountRow count={statsData.kpis.payment_status_counts.overpaid} />
                  <div className="flex justify-between">
                    <span className="text-base text-gray-600">
                      {translate('paymentStatus.unpaid')}
                    </span>
                    <span className="text-base font-semibold text-red-600">
                      {statsData.kpis.payment_status_counts.unpaid}
                    </span>
                  </div>
                  {statsData.kpis.overdue_count > 0 && (
                    <div className="mt-2 flex justify-between border-t pt-2">
                      <span className="text-base text-gray-600">
                        {translate('paymentStatus.overdue')}
                      </span>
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
                <SectionTitle title={translate('trips.title')} className="mb-4" />
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">{translate('trips.total')}</div>
                  <div className="text-2xl font-bold text-yellow-400">
                    {statsData.trips.total_active_trips}
                  </div>
                </div>
                <TopTripsList topTrips={statsData.trips.top_trips ?? []} />
              </div>

              {/* Pelgrims in boekingen Block */}
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <SectionTitle title={translate('pilgrimsBlock.title')} className="mb-4" />
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">
                    {translate('pilgrimsBlock.total')}
                  </div>
                  <div className="text-2xl font-bold text-yellow-400">
                    {statsData.pilgrims.total_for_demo}
                  </div>
                </div>

                {/* Gender Distribution */}
                <div className="mb-4">
                  <div className="mb-2 text-base text-gray-600">
                    {translate('pilgrimsBlock.gender')}
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-base text-gray-700">
                        {translate('pilgrimsBlock.male')}
                      </span>
                      <span className="text-base font-semibold text-gray-900">
                        {statsData.pilgrims.gender_counts.male}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-base text-gray-700">
                        {translate('pilgrimsBlock.female')}
                      </span>
                      <span className="text-base font-semibold text-gray-900">
                        {statsData.pilgrims.gender_counts.female}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Average Age */}
                <div className="mb-4">
                  <div className="mb-1 text-base text-gray-600">
                    {translate('pilgrimsBlock.averageAge')}
                  </div>
                  <div className="text-xl font-bold text-yellow-400">
                    {translate('pilgrimsBlock.years', {
                      age: statsData.pilgrims.average_age.toFixed(1),
                    })}
                  </div>
                </div>

                {/* Medical & Mobility */}
                <div className="space-y-2 border-t border-gray-200 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-base text-gray-700">
                      {translate('pilgrimsBlock.medical')}
                    </span>
                    <span className="text-base font-semibold text-gray-900">
                      {statsData.pilgrims.medical_count}
                      <PilgrimPercentage
                        count={statsData.pilgrims.medical_count}
                        total={statsData.pilgrims.total_for_demo}
                      />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-base text-gray-700">
                      {translate('pilgrimsBlock.mobility')}
                    </span>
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
