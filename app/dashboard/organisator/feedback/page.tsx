'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Star, StarHalf } from 'lucide-react';

import { userService } from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DashboardTable from '@/components/dashboard/DashboardTable';
import MultiSelect from '@/components/forms/MultiSelect';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { Column } from '@/components/dashboard/DashboardTable';

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom';

// Category keys used in the app (match survey_questions.category)
const CATEGORY_KEYS = [
  'organisatie',
  'communicatie',
  'begeleiding',
  'reisschema',
  'accommodatie',
  'transport',
  'religieuze_begeleiding',
  'aanbeveling',
] as const;

const CATEGORY_LABELS: Record<string, string> = {
  organisatie: 'Organisatie',
  communicatie: 'Communicatie',
  begeleiding: 'Begeleiding',
  reisschema: 'Reisschema',
  accommodatie: 'Accomodatie',
  transport: 'Transport',
  religieuze_begeleiding: 'Religieuze beg.',
  aanbeveling: 'Aanbeveling',
};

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
    trip?: { reisnaam?: string } | null;
  } | null;
}

// Grouped submission with category averages
export interface FeedbackRow {
  submission_id: string;
  pilgrim_name: string;
  trip_name: string;
  trip_id: string;
  submitted_at: string;
  organisatie: number;
  communicatie: number;
  begeleiding: number;
  reisschema: number;
  accommodatie: number;
  transport: number;
  religieuze_begeleiding: number;
  aanbeveling: number; // NPS 0-10, display with 2 decimals
}

/** Group flat answer rows by submission_id and compute per-category averages (Communicatie = avg of its 2 questions). */
function groupAnswersBySubmission(
  rows: SurveyAnswerRow[],
  pilgrimsMap: Record<string, string>,
): FeedbackRow[] {
  const bySubmission = new Map<string, SurveyAnswerRow[]>();
  for (const row of rows) {
    if (!row.submission_id) {
      continue;
    }
    const list = bySubmission.get(row.submission_id) || [];
    list.push(row);
    bySubmission.set(row.submission_id, list);
  }

  const result: FeedbackRow[] = [];
  for (const [submissionId, answers] of bySubmission) {
    const submission = answers[0]?.submission;
    const trip = submission?.trip;
    const pilgrim_name = pilgrimsMap[submission?.user_id || ''] || 'Onbekend';
    const trip_name = trip?.reisnaam ?? 'Onbekende reis';

    const byCategory = new Map<string, number[]>();
    for (const a of answers) {
      const cat = (a.question?.category ?? '').toLowerCase().replace(/\s+/g, '_');
      if (!cat) {
        continue;
      }
      const list = byCategory.get(cat) || [];
      list.push(Number(a.rating_value));
      byCategory.set(cat, list);
    }

    const avg = (key: string): number => {
      const list = byCategory.get(key) || [];
      if (list.length === 0) {
        return 0;
      }
      return list.reduce((s, n) => s + n, 0) / list.length;
    };

    result.push({
      submission_id: submissionId,
      pilgrim_name,
      trip_name,
      trip_id: submission?.trip_id || '',
      submitted_at: submission?.submitted_at || new Date().toISOString(),
      organisatie: avg('organisatie'),
      communicatie: avg('communicatie'),
      begeleiding: avg('begeleiding'),
      reisschema: avg('reisschema'),
      accommodatie: avg('accommodatie'),
      transport: avg('transport'),
      religieuze_begeleiding: avg('religieuze_begeleiding'),
      aanbeveling: avg('aanbeveling'),
    });
  }
  return result;
}

/** Compute overall category averages (1-5 stars) across all rows. Big star = organisatie only. */
function summaryAverages(rows: FeedbackRow[]): {
  categoryAverages: Record<string, number>;
  organisatieAverage: number;
} {
  const sums: Record<string, number> = {};
  const counts: Record<string, number> = {};
  for (const key of CATEGORY_KEYS) {
    sums[key] = 0;
    counts[key] = 0;
  }
  let organisatieSum = 0;
  let organisatieCount = 0;

  for (const row of rows) {
    for (const key of CATEGORY_KEYS) {
      const v = row[key as keyof FeedbackRow];
      if (typeof v === 'number' && !Number.isNaN(v)) {
        sums[key] += v;
        counts[key] += 1;
      }
    }
    if (typeof row.organisatie === 'number' && !Number.isNaN(row.organisatie)) {
      organisatieSum += row.organisatie;
      organisatieCount += 1;
    }
  }

  const categoryAverages: Record<string, number> = {};
  for (const key of CATEGORY_KEYS) {
    categoryAverages[key] = counts[key] ? sums[key] / counts[key] : 0;
  }
  const organisatieAverage = organisatieCount ? organisatieSum / organisatieCount : 0;
  return { categoryAverages, organisatieAverage };
}

function renderStars(avg: number, maxStars = 5) {
  // Rond af op de dichtstbijzijnde halve ster (bijv. 4.2 -> 4.0, 4.4 -> 4.5, 4.8 -> 5.0)
  const roundedAvg = Math.round(avg * 2) / 2;
  const full = Math.floor(roundedAvg);
  const hasHalf = roundedAvg % 1 !== 0;

  const stars = [];
  for (let i = 0; i < maxStars; i++) {
    if (i < full) {
      stars.push(<Star key={i} className="h-5 w-5 fill-amber-400 text-amber-400" />);
    } else if (i === full && hasHalf) {
      // Echte halve ster
      stars.push(<StarHalf key={i} className="h-5 w-5 fill-amber-400 text-amber-400" />);
    } else {
      // Lege ster (lichter grijs gemaakt voor beter contrast)
      stars.push(<Star key={i} className="h-5 w-5 text-gray-300" />);
    }
  }
  return stars;
}

export default function FeedbackPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [trips, setTrips] = useState<
    { id: string; reisnaam: string; startdatum?: string | null }[]
  >([]);
  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<DateRange>('year');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  useEffect(() => {
    const init = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }
        setUser(userData);
      } catch (e) {
        console.error(e);
        router.push('/login');
      }
    };
    init();
  }, [router]);

  useEffect(() => {
    if (!user?.organisatie_id) {
      return;
    }
    const fetchFeedback = async () => {
      setLoading(true);
      try {
        // 1. Fetch survey data (without profile join)
        const { data: rawData, error } = await supabase.from('survey_answers').select(`
            submission_id,
            rating_value,
            question:survey_questions!inner(category),
            submission:survey_submissions!inner(
              id,
              user_id,
              trip_id,
              submitted_at,
              trip:trips(reisnaam)
            )
          `);

        if (error) {
          console.warn('Feedback fetch error:', error.message);
          setRows([]);
          return;
        }

        const typed = (rawData || []) as unknown as SurveyAnswerRow[];

        // 2. Extract unique user_ids from submissions
        const userIds = [
          ...new Set(typed.map((r) => r.submission?.user_id).filter(Boolean)),
        ] as string[];

        // 3. Fetch pilgrim names
        const pilgrimsMap: Record<string, string> = {};
        if (userIds.length > 0) {
          const { data: pilgrimsData } = await supabase
            .from('pilgrims')
            .select('auth_user_id, voornaam, achternaam')
            .in('auth_user_id', userIds);

          if (pilgrimsData) {
            pilgrimsData.forEach((p) => {
              const fullName = [p.voornaam, p.achternaam].filter(Boolean).join(' ');
              if (p.auth_user_id) {
                pilgrimsMap[p.auth_user_id] = fullName;
              }
            });
          }
        }

        // 4. Group data and pass the map
        const grouped = groupAnswersBySubmission(typed, pilgrimsMap);
        setRows(grouped);
      } catch (e) {
        console.error(e);
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    fetchFeedback();
  }, [user?.organisatie_id]);

  useEffect(() => {
    if (!user?.organisatie_id) {
      return;
    }
    const loadTrips = async () => {
      const { data } = await supabase
        .from('trips')
        .select('id, reisnaam, startdatum')
        .eq('organisatie_id', user.organisatie_id)
        .order('startdatum', { ascending: false });

      if (data) {
        const sortedTrips = [...data].sort((a, b) => {
          const dateA = a.startdatum ? new Date(a.startdatum).getTime() : 0;
          const dateB = b.startdatum ? new Date(b.startdatum).getTime() : 0;
          return dateB - dateA;
        });
        setTrips(sortedTrips);
      }
    };
    loadTrips();
  }, [user?.organisatie_id]);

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

  const visibleRows = rows.filter((row) => {
    const { start, end } = getDateRange();
    const submitDate = new Date(row.submitted_at);
    const isWithinDateRange = submitDate >= new Date(start) && submitDate <= new Date(end);
    const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(row.trip_id);
    return isWithinDateRange && matchesTrip;
  });

  const { categoryAverages, organisatieAverage } = summaryAverages(visibleRows);

  const columns: Column<FeedbackRow>[] = [
    {
      header: 'Pelgrim',
      accessor: 'pilgrim_name',
      className: '!px-2 !text-sm whitespace-normal min-w-[120px]',
    },
    {
      header: 'Reis',
      accessor: 'trip_name',
      className: '!px-2 !text-sm whitespace-normal min-w-[140px]',
    },
    ...(
      [
        'organisatie',
        'communicatie',
        'begeleiding',
        'reisschema',
        'accommodatie',
        'transport',
        'religieuze_begeleiding',
      ] as const
    ).map((key) => ({
      header: CATEGORY_LABELS[key] || key,
      className: '!px-2 !text-sm',
      render: (item: FeedbackRow) => {
        const v = item[key];
        const isLow = typeof v === 'number' && v < 4;
        return typeof v === 'number' && !Number.isNaN(v) ? (
          isLow ? (
            <span className="rounded-sm bg-red-400 px-3 py-1 font-medium text-white">
              {v.toFixed(1).replace('.', ',')}
            </span>
          ) : (
            <span className="text-gray-700">{v.toFixed(1).replace('.', ',')}</span>
          )
        ) : (
          <span className="text-gray-700">-</span>
        );
      },
    })),
    {
      header: 'Aanbeveling',
      className: '!px-2 !text-sm',
      render: (item: FeedbackRow) => {
        return typeof item.aanbeveling === 'number' && !Number.isNaN(item.aanbeveling) ? (
          <span className="text-gray-700">{item.aanbeveling.toFixed(2).replace('.', ',')}</span>
        ) : (
          <span className="text-gray-700">-</span>
        );
      },
    },
  ];

  if (loading && !rows.length) {
    return (
      <div className="min-h-screen bg-gray-100">
        <OrganisatorHeader currentPage="feedback" />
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
      <OrganisatorHeader currentPage="feedback" />
      <PageContainer>
        {/* Header: Title + Filters */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <PageTitle title="Feedback" />
          <div className="flex items-center gap-4">
            <div className="w-[300px]">
              <MultiSelect
                options={trips.map((trip) => ({
                  value: trip.id,
                  label: trip.reisnaam,
                }))}
                selectedValues={selectedTripIds}
                onChange={setSelectedTripIds}
                placeholder="Alle reizen"
                singularLabel="reis"
                pluralLabel="reizen"
              />
            </div>

            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="rounded-lg border border-gray-300 bg-white px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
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
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
                <span className="text-gray-600">t/m</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            )}
          </div>
        </div>

        {/* Summary card - white, light theme */}
        <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-semibold text-gray-800">Samenvatting</h2>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex flex-wrap gap-8">
              {CATEGORY_KEYS.map((key) => (
                <div key={key} className="flex flex-col items-center gap-1">
                  <span className="text-sm text-gray-600">{CATEGORY_LABELS[key] || key}</span>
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
                {organisatieAverage > 0 ? organisatieAverage.toFixed(2).replace('.', ',') : '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Table card - white, light theme */}
        <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="bg-[#F4B201] px-6 py-3">
            <h2 className="text-lg font-semibold text-white">Feedback</h2>
          </div>
          {visibleRows.length === 0 ? (
            <div className="bg-white p-8 text-center text-gray-500">
              Nog geen feedback beschikbaar.
            </div>
          ) : (
            <DashboardTable
              data={visibleRows}
              columns={columns}
              getRowId={(row) => row.submission_id}
              showActionColumn={true}
              onRowClick={(item) => {
                const allIds = visibleRows.map((r) => r.submission_id).join(',');
                router.push(`/dashboard/organisator/feedback/${item.submission_id}?list=${allIds}`);
              }}
            />
          )}
        </div>
      </PageContainer>
    </div>
  );
}
