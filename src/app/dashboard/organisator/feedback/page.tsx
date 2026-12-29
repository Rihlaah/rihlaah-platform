'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Star, StarHalf } from 'lucide-react';

import { formatNumber } from '@/lib/i18n/format';
import DashboardTable from '@/components/dashboard/DashboardTable';
import MultiSelect from '@/components/forms/MultiSelect';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import { useFeedback } from '@/hooks/queries/useAlerts';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripList } from '@/hooks/queries/useTrips';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Column } from '@/components/dashboard/DashboardTable';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

// Category keys used in the app (match survey_questions.category)
const CATEGORY_KEYS = [
  'organization',
  'communicatie',
  'begeleiding',
  'reisschema',
  'accommodatie',
  'transport',
  'religieuze_begeleiding',
  'aanbeveling',
] as const;

interface FeedbackContext {
  pilgrimsMap: Record<string, string>;
  unknownPilgrim: string;
  unknownTrip: string;
}

// Raw row from Supabase (flat: one row per answer)
interface SurveyAnswerRow {
  submission_id: string;
  rating_value: number;
  question?: { category: string } | null;
  submission?: {
    id: string;
    user_id: string;
    trip_id: string;
    submitted_at: string;
    trip?: { trip_name?: string } | null;
  } | null;
}

// Grouped submission with category averages
export interface FeedbackRow {
  submission_id: string;
  pilgrim_name: string;
  trip_name: string;
  trip_id: string;
  submitted_at: string;
  organization: number;
  communicatie: number;
  begeleiding: number;
  reisschema: number;
  accommodatie: number;
  transport: number;
  religieuze_begeleiding: number;
  aanbeveling: number; // NPS 0-10, display with 2 decimals
}

function buildCategoryAverages(answers: SurveyAnswerRow[]): Map<string, number[]> {
  const byCategory = new Map<string, number[]>();
  for (const answer of answers) {
    const category = (answer.question?.category ?? '').toLowerCase().replace(/\s+/g, '_');
    if (!category) {
      continue;
    }
    const existing = byCategory.get(category) ?? [];
    existing.push(Number(answer.rating_value));
    byCategory.set(category, existing);
  }
  return byCategory;
}

function computeCategoryAverage(categoryMap: Map<string, number[]>, key: string): number {
  const values = categoryMap.get(key) ?? [];
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function buildCategoryScores(categoryMap: Map<string, number[]>): Record<string, number> {
  const avg = (key: string) => computeCategoryAverage(categoryMap, key);
  return {
    organization: avg('organization'),
    communicatie: avg('communicatie'),
    begeleiding: avg('begeleiding'),
    reisschema: avg('reisschema'),
    accommodatie: avg('accommodatie'),
    transport: avg('transport'),
    religieuze_begeleiding: avg('religieuze_begeleiding'),
    aanbeveling: avg('aanbeveling'),
  };
}

function resolveSubmissionFields(submission: SurveyAnswerRow['submission'], unknownTrip: string) {
  return {
    userId: submission?.user_id ?? '',
    tripName: submission?.trip?.trip_name ?? unknownTrip,
    tripId: submission?.trip_id ?? '',
    submittedAt: submission?.submitted_at ?? new Date().toISOString(),
  };
}

function extractFeedbackSubmissionMeta(answers: SurveyAnswerRow[], context: FeedbackContext) {
  const fields = resolveSubmissionFields(answers[0]?.submission, context.unknownTrip);
  return {
    pilgrim_name: context.pilgrimsMap[fields.userId] ?? context.unknownPilgrim,
    trip_name: fields.tripName,
    trip_id: fields.tripId,
    submitted_at: fields.submittedAt,
  };
}

function buildFeedbackRowFromAnswers(
  submissionId: string,
  answers: SurveyAnswerRow[],
  context: FeedbackContext,
): FeedbackRow {
  const meta = extractFeedbackSubmissionMeta(answers, context);
  const categoryMap = buildCategoryAverages(answers);
  const scores = buildCategoryScores(categoryMap);

  return {
    submission_id: submissionId,
    ...meta,
    ...(scores as Pick<
      FeedbackRow,
      | 'organization'
      | 'communicatie'
      | 'begeleiding'
      | 'reisschema'
      | 'accommodatie'
      | 'transport'
      | 'religieuze_begeleiding'
      | 'aanbeveling'
    >),
  };
}

/** Group flat answer rows by submission_id and compute per-category averages. */
function groupAnswersBySubmission(
  rows: SurveyAnswerRow[],
  context: FeedbackContext,
): FeedbackRow[] {
  const bySubmission = new Map<string, SurveyAnswerRow[]>();
  for (const row of rows) {
    if (!row.submission_id) {
      continue;
    }
    const existing = bySubmission.get(row.submission_id) ?? [];
    existing.push(row);
    bySubmission.set(row.submission_id, existing);
  }

  const result: FeedbackRow[] = [];
  for (const [submissionId, answers] of bySubmission) {
    result.push(buildFeedbackRowFromAnswers(submissionId, answers, context));
  }
  return result;
}

function accumulateCategorySums(
  row: FeedbackRow,
  sums: Record<string, number>,
  counts: Record<string, number>,
): void {
  for (const key of CATEGORY_KEYS) {
    const value = row[key as keyof FeedbackRow];
    if (typeof value === 'number' && !Number.isNaN(value)) {
      sums[key] += value;
      counts[key] += 1;
    }
  }
}

/** Compute overall category averages (1-5 stars) across all rows. */
function summaryAverages(rows: FeedbackRow[]): {
  categoryAverages: Record<string, number>;
  organizationAverage: number;
} {
  const sums: Record<string, number> = {};
  const counts: Record<string, number> = {};
  for (const key of CATEGORY_KEYS) {
    sums[key] = 0;
    counts[key] = 0;
  }

  for (const row of rows) {
    accumulateCategorySums(row, sums, counts);
  }

  const categoryAverages: Record<string, number> = {};
  for (const key of CATEGORY_KEYS) {
    categoryAverages[key] = counts[key] ? sums[key] / counts[key] : 0;
  }
  const organizationAverage = counts['organization']
    ? sums['organization'] / counts['organization']
    : 0;
  return { categoryAverages, organizationAverage };
}

function renderStars(avg: number, maxStars = 5) {
  const roundedAvg = Math.round(avg * 2) / 2;
  const full = Math.floor(roundedAvg);
  const hasHalf = roundedAvg % 1 !== 0;

  const stars = [];
  for (let index = 0; index < maxStars; index++) {
    if (index < full) {
      stars.push(<Star key={index} className="h-5 w-5 fill-amber-400 text-amber-400" />);
    } else if (index === full && hasHalf) {
      stars.push(<StarHalf key={index} className="h-5 w-5 fill-amber-400 text-amber-400" />);
    } else {
      stars.push(<Star key={index} className="h-5 w-5 text-gray-300" />);
    }
  }
  return stars;
}

function buildTodayRange(now: Date): { start: string; end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildWeekRange(now: Date): { start: string; end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  const start = new Date(now);
  start.setDate(start.getDate() - 7);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildMonthRange(now: Date): { start: string; end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  const start = new Date(now);
  start.setDate(start.getDate() - 30);
  start.setHours(0, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildYearRange(now: Date): { start: string; end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
  return { start: start.toISOString(), end: end.toISOString() };
}

function buildCustomRange(
  customStartDate: string,
  customEndDate: string,
  now: Date,
): { start: string; end: string } {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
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

function resolveDateRange(
  range: DateRange,
  customStartDate: string,
  customEndDate: string,
): { start: string; end: string } {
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
      return buildCustomRange(customStartDate, customEndDate, now);
    default:
      return buildYearRange(now);
  }
}

function formatScore(value: number, digits: number, locale: EnabledLocale): string {
  return formatNumber(value, locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function renderCategoryValue(value: number, locale: EnabledLocale) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return <span className="text-gray-700">-</span>;
  }
  if (value < 4) {
    return (
      <span className="rounded-sm bg-red-400 px-3 py-1 font-medium text-white">
        {formatScore(value, 1, locale)}
      </span>
    );
  }
  return <span className="text-gray-700">{formatScore(value, 1, locale)}</span>;
}

export default function FeedbackPage() {
  const translate = useTranslations('pilgrims.feedback');
  const locale = useAppLocale();
  const router = useRouter();
  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const { data: currentUser } = useCurrentUser();
  const organizationId = currentUser?.organization_id ?? null;

  useDashboardGuard();

  const feedbackQuery = useFeedback(organizationId);
  const tripListQuery = useTripList(organizationId ?? '');

  const rows = useMemo(() => {
    if (!feedbackQuery.data) {
      return [];
    }
    return groupAnswersBySubmission(feedbackQuery.data.answers as unknown as SurveyAnswerRow[], {
      pilgrimsMap: feedbackQuery.data.pilgrimsMap,
      unknownPilgrim: translate('unknownPilgrim'),
      unknownTrip: translate('unknownTrip'),
    });
  }, [feedbackQuery.data, translate]);

  const loading = feedbackQuery.isPending;

  const trips = useMemo(() => {
    const tripRows = (tripListQuery.data ?? []).map((trip) => ({
      id: trip.id,
      trip_name: trip.trip_name,
      start_date: trip.start_date as string | null | undefined,
    }));
    return [...tripRows].sort((tripA, tripB) => {
      const dateA = tripA.start_date ? new Date(tripA.start_date).getTime() : 0;
      const dateB = tripB.start_date ? new Date(tripB.start_date).getTime() : 0;
      return dateB - dateA;
    });
  }, [tripListQuery.data]);

  const visibleRows = rows.filter((row) => {
    const { start, end } = resolveDateRange(dateRange, customStartDate, customEndDate);
    const submitDate = new Date(row.submitted_at);
    const isWithinDateRange = submitDate >= new Date(start) && submitDate <= new Date(end);
    const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(row.trip_id);
    return isWithinDateRange && matchesTrip;
  });

  const { categoryAverages, organizationAverage } = summaryAverages(visibleRows);

  const columns: Column<FeedbackRow>[] = [
    {
      header: translate('columns.pilgrim'),
      accessor: 'pilgrim_name',
      className: '!px-2 !text-sm whitespace-normal min-w-[120px]',
    },
    {
      header: translate('columns.trip'),
      accessor: 'trip_name',
      className: '!px-2 !text-sm whitespace-normal min-w-[140px]',
    },
    ...(
      [
        'organization',
        'communicatie',
        'begeleiding',
        'reisschema',
        'accommodatie',
        'transport',
        'religieuze_begeleiding',
      ] as const
    ).map((key) => ({
      header: translate(`categories.${key}`),
      className: '!px-2 !text-sm',
      render: (item: FeedbackRow) => renderCategoryValue(item[key], locale),
    })),
    {
      header: translate('categories.aanbeveling'),
      className: '!px-2 !text-sm',
      render: (item: FeedbackRow) => {
        return typeof item.aanbeveling === 'number' && !Number.isNaN(item.aanbeveling) ? (
          <span className="text-gray-700">{formatScore(item.aanbeveling, 2, locale)}</span>
        ) : (
          <span className="text-gray-700">-</span>
        );
      },
    },
  ];

  if (loading && !rows.length) {
    return (
      <div className="min-h-screen bg-gray-100">
        <OrganizerHeader currentPage="feedback" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200" />
            <div className="mb-6 h-24 rounded-lg bg-gray-200" />
            <div className="h-96 rounded-lg bg-gray-200" />
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <OrganizerHeader currentPage="feedback" />
      <PageContainer>
        {/* Header: Title + Filters */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <PageTitle title={translate('title')} />
          <div className="flex items-center gap-4">
            <div className="w-[300px]">
              <MultiSelect
                options={trips.map((trip) => ({
                  value: trip.id,
                  label: trip.trip_name,
                }))}
                selectedValues={selectedTripIds}
                onChange={setSelectedTripIds}
                placeholder={translate('filters.allTrips')}
              />
            </div>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              aria-label={translate('filters.period')}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            >
              <option value="today">{translate('filters.today')}</option>
              <option value="7days">{translate('filters.sevenDays')}</option>
              <option value="30days">{translate('filters.thirtyDays')}</option>
              <option value="year">{translate('filters.thisYear')}</option>
              <option value="custom">{translate('filters.custom')}</option>
            </select>

            {dateRange === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  aria-label={translate('filters.startDate')}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">{translate('filters.until')}</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  aria-label={translate('filters.endDate')}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            )}
          </div>
        </div>

        {/* Summary card - white, light theme */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-800">{translate('summary')}</h2>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex flex-wrap gap-8">
              {CATEGORY_KEYS.map((key) => (
                <div key={key} className="flex flex-col items-center gap-1">
                  <span className="text-sm text-gray-600">{translate(`categories.${key}`)}</span>
                  <div className="flex gap-0.5">
                    {key === 'aanbeveling' ? (
                      <span className="font-medium text-amber-600">
                        {categoryAverages[key]?.toFixed(1) ?? '-'}
                      </span>
                    ) : (
                      renderStars(categoryAverages[key] ?? 0)
                    )}
                  </div>
                </div>
              ))}
            </div>
            {/* Total score highlight - accent card */}
            <div className="flex items-center gap-3 rounded-lg border border-yellow-200 bg-yellow-50 px-5 py-4">
              <Star className="h-12 w-12 fill-amber-400 text-amber-400" />
              <span className="text-4xl font-bold text-yellow-600">
                {organizationAverage > 0 ? formatScore(organizationAverage, 2, locale) : '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Table card - white, light theme */}
        <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="bg-[#F4B201] px-6 py-3">
            <h2 className="text-lg font-semibold text-white">{translate('title')}</h2>
          </div>
          {visibleRows.length === 0 ? (
            <div className="bg-white p-8 text-center text-gray-500">{translate('empty')}</div>
          ) : (
            <DashboardTable
              maskRows
              data={visibleRows}
              columns={columns}
              getRowId={(row) => row.submission_id}
              showActionColumn={true}
              onRowClick={(item) => {
                const allIds = visibleRows.map((row) => row.submission_id).join(',');
                router.push(`/dashboard/organisator/feedback/${item.submission_id}?list=${allIds}`);
              }}
            />
          )}
        </div>
      </PageContainer>
    </div>
  );
}
