'use client';

import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Star, StarHalf } from 'lucide-react';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

interface AnswerRow {
  rating_value: number | null;
  text_value: string | null;
  question?: {
    question_text: string | null;
    question_type: string | null;
    sort_order: number | null;
  } | null;
  submission?: {
    user_id: string | null;
    trip_id?: string | null;
    trip?: { trip_name?: string | null } | null;
  } | null;
}

interface AnswerCardProps {
  row: AnswerRow;
  index: number;
  currentId: string;
}

function renderStars(avg: number, maxStars = 5, sizeClass = 'w-8 h-8') {
  const roundedAvg = Math.round(avg * 2) / 2;
  const full = Math.floor(roundedAvg);
  const hasHalf = roundedAvg % 1 !== 0;

  const stars = [];
  for (let starIndex = 0; starIndex < maxStars; starIndex++) {
    if (starIndex < full) {
      stars.push(<Star key={starIndex} className={`${sizeClass} fill-amber-400 text-amber-400`} />);
    } else if (starIndex === full && hasHalf) {
      stars.push(
        <StarHalf key={starIndex} className={`${sizeClass} fill-amber-400 text-amber-400`} />,
      );
    } else {
      stars.push(<Star key={starIndex} className={`${sizeClass} text-gray-300`} />);
    }
  }
  return stars;
}

function renderAnswerValue(
  ratingVal: number | null,
  textVal: string | null,
  isNps: boolean,
): React.ReactNode {
  if (textVal) {
    return (
      <div dir="auto" className="rounded-lg bg-[#FCEBAE] px-4 py-3 text-gray-800" data-ph-mask>
        {textVal}
      </div>
    );
  }
  if (ratingVal != null) {
    return (
      <div className="flex items-center gap-0.5">
        {isNps ? renderStars(ratingVal / 2, 5, 'w-8 h-8') : renderStars(ratingVal, 5, 'w-8 h-8')}
      </div>
    );
  }
  return <span className="text-gray-500">—</span>;
}

function parseAnswerRow(row: AnswerRow, questionFallback: string) {
  const question = row.question;
  const questionText = question?.question_text ?? questionFallback;
  const questionType = (question?.question_type ?? '').toLowerCase();
  const isNps = questionType === 'nps' || questionType === 'aanbeveling';
  const ratingVal = row.rating_value != null ? Number(row.rating_value) : null;
  const textVal = row.text_value?.trim() ?? null;
  const sortOrder = question?.sort_order;
  return { questionText, isNps, ratingVal, textVal, sortOrder };
}

function AnswerCard({ row, index, currentId }: AnswerCardProps) {
  const translate = useTranslations('pilgrims.feedback.detail');
  const { questionText, isNps, ratingVal, textVal, sortOrder } = parseAnswerRow(
    row,
    translate('question'),
  );

  return (
    <div
      key={`${currentId}-${index}-${sortOrder ?? index}`}
      className="border-b border-gray-100 pb-6 last:border-0 last:pb-0"
    >
      <p className="mb-3 font-medium text-gray-800">
        {index + 1}. {questionText}
      </p>
      {renderAnswerValue(ratingVal, textVal, isNps)}
    </div>
  );
}

interface AnswerListProps {
  answers: AnswerRow[];
  currentId: string;
}

function AnswerList({ answers, currentId }: AnswerListProps) {
  const translate = useTranslations('pilgrims.feedback.detail');
  if (answers.length === 0) {
    return <p className="py-8 text-center text-gray-500">{translate('noAnswers')}</p>;
  }
  return (
    <>
      {answers.map((row, index) => (
        <AnswerCard key={`${currentId}-${index}`} row={row} index={index} currentId={currentId} />
      ))}
    </>
  );
}

interface HeaderCrumbProps {
  id: string | null;
  label: string;
  hrefBase: string;
  isPersonal?: boolean;
}

function HeaderCrumb({ id, label, hrefBase, isPersonal }: HeaderCrumbProps) {
  if (!id) {
    return <span data-ph-mask={isPersonal || undefined}>{label}</span>;
  }
  return (
    <Link
      href={`${hrefBase}/${id}`}
      data-ph-mask={isPersonal || undefined}
      className="transition-colors hover:text-[#F4B201] hover:underline"
    >
      {label}
    </Link>
  );
}

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
}

// The names stay empty when unknown: the fallback text is chosen at display time, in the reader's language.
async function fetchPilgrimByUserId(userId: string): Promise<{ name: string; id: string } | null> {
  const { data: pilgrim } = await supabase
    .from('pilgrims')
    .select('id, first_name, last_name')
    .eq('auth_user_id', userId)
    .single();
  if (!pilgrim) {
    return null;
  }
  const record = pilgrim as PilgrimRecord;
  const name = [record.first_name, record.last_name].filter(Boolean).join(' ').trim();
  return { name, id: record.id };
}

async function fetchAnswersBySubmission(submissionId: string): Promise<{
  answers: AnswerRow[];
  tripName: string | null;
  tripId: string | null;
  userId: string | null;
}> {
  const { data: rawAnswers, error: supabaseError } = await supabase
    .from('survey_answers')
    .select(
      `
      rating_value, text_value,
      question:survey_questions!inner(question_text, question_type, sort_order),
      submission:survey_submissions!inner(user_id, trip_id, trip:trips(trip_name))
    `,
    )
    .eq('submission_id', submissionId);

  if (supabaseError) {
    return { answers: [], tripName: null, tripId: null, userId: null };
  }

  const typed = (rawAnswers ?? []) as unknown as AnswerRow[];
  return { answers: typed, ...extractSubmissionMeta(typed[0]) };
}

function extractSubmissionMeta(firstAnswer: AnswerRow | undefined) {
  const submission = firstAnswer?.submission;
  return {
    tripName: submission?.trip?.trip_name ?? null,
    tripId: submission?.trip_id ?? null,
    userId: submission?.user_id ?? null,
  };
}

/** Resolve the feedback-detail query result to page-friendly fields with defaults. */
function resolveFeedbackDetail(
  data: Awaited<ReturnType<typeof fetchAnswersBySubmission>> | undefined,
  unknownTrip: string,
) {
  return {
    answers: data?.answers ?? [],
    tripName: data?.tripName || unknownTrip,
    tripId: data?.tripId ?? null,
    userId: data?.userId ?? null,
  };
}

/** Resolve the pilgrim-lookup query result to page-friendly fields with defaults. */
function resolvePilgrimDisplay(
  data: Awaited<ReturnType<typeof fetchPilgrimByUserId>> | undefined,
  unknownPilgrim: string,
) {
  return {
    pilgrimName: data?.name || unknownPilgrim,
    pilgrimId: data?.id ?? null,
  };
}

/** Prev/next navigation state derived from the `list` query-param ids. */
function resolveNavigationState(listIds: string[], currentId: string) {
  const currentIndex = listIds.indexOf(currentId);
  const canPrev = currentIndex > 0;
  const canNext = currentIndex >= 0 && currentIndex < listIds.length - 1;
  return {
    canPrev,
    canNext,
    prevId: canPrev ? listIds[currentIndex - 1] : null,
    nextId: canNext ? listIds[currentIndex + 1] : null,
  };
}

function sortAnswersByQuestionOrder(answers: AnswerRow[]): AnswerRow[] {
  return [...answers].sort((answerA, answerB) => {
    const orderA = answerA.question?.sort_order ?? 999;
    const orderB = answerB.question?.sort_order ?? 999;
    return orderA - orderB;
  });
}

function FeedbackDetailContent() {
  const translate = useTranslations('pilgrims.feedback');
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentId = params.id as string;
  const listParam = searchParams.get('list') ?? '';
  const listIds = useMemo(
    () => (listParam ? listParam.split(',').filter(Boolean) : []),
    [listParam],
  );

  const { canPrev, canNext, prevId, nextId } = resolveNavigationState(listIds, currentId);

  useDashboardGuard();

  const detailQuery = useQuery({
    queryKey: queryKeys.feedback.detail(currentId),
    queryFn: () => fetchAnswersBySubmission(currentId),
    enabled: !!currentId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
  const { answers, tripName, tripId, userId } = resolveFeedbackDetail(
    detailQuery.data,
    translate('unknownTrip'),
  );
  const loading = detailQuery.isPending;

  const pilgrimQuery = useQuery({
    queryKey: [...queryKeys.feedback.detail(currentId), 'pilgrim'] as const,
    queryFn: () => fetchPilgrimByUserId(userId as string),
    enabled: !!userId,
    staleTime: staleTimes.standard,
  });
  const { pilgrimName, pilgrimId } = resolvePilgrimDisplay(
    pilgrimQuery.data,
    translate('unknownPilgrim'),
  );

  const sortedAnswers = useMemo(() => sortAnswersByQuestionOrder(answers), [answers]);

  const handlePrev = () => {
    if (prevId) {
      router.push(`/dashboard/organisator/feedback/${prevId}?list=${listParam}`);
    }
  };
  const handleNext = () => {
    if (nextId) {
      router.push(`/dashboard/organisator/feedback/${nextId}?list=${listParam}`);
    }
  };

  if (loading && answers.length === 0) {
    return (
      <div className="min-h-screen bg-gray-100">
        <OrganizerHeader currentPage="feedback" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-14 rounded-xl bg-gray-200" />
            <div className="h-64 rounded-xl bg-gray-200" />
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <OrganizerHeader currentPage="feedback" />
      <PageContainer>
        {/* Navigation bar */}
        <div className="mb-6 flex items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
          <button
            type="button"
            onClick={handlePrev}
            disabled={!canPrev}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label={translate('detail.previous')}
          >
            <ChevronLeft className="h-6 w-6 rtl:rotate-180" />
          </button>
          <div className="mx-4 flex flex-1 flex-wrap items-center justify-center gap-1 truncate text-center text-lg font-semibold text-gray-800">
            <HeaderCrumb
              id={pilgrimId}
              label={pilgrimName}
              isPersonal
              hrefBase="/dashboard/organisator/pelgrims"
            />
            <span className="mx-2 text-gray-400">—</span>
            <HeaderCrumb id={tripId} label={tripName} hrefBase="/dashboard/organisator/reizen" />
          </div>
          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label={translate('detail.next')}
          >
            <ChevronRight className="h-6 w-6 rtl:rotate-180" />
          </button>
        </div>

        {/* Questions card */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="space-y-6 p-6">
            <AnswerList answers={sortedAnswers} currentId={currentId} />
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

export default function FeedbackDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900" />
        </div>
      }
    >
      <FeedbackDetailContent />
    </Suspense>
  );
}
