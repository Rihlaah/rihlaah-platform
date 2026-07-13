'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';

import { ChevronLeft, ChevronRight, Star, StarHalf } from 'lucide-react';

import { userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';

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
    return <div className="rounded-lg bg-[#FCEBAE] px-4 py-3 text-gray-800">{textVal}</div>;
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

function parseAnswerRow(row: AnswerRow) {
  const question = row.question;
  const questionText = question?.question_text ?? 'Vraag';
  const questionType = (question?.question_type ?? '').toLowerCase();
  const isNps = questionType === 'nps' || questionType === 'aanbeveling';
  const ratingVal = row.rating_value != null ? Number(row.rating_value) : null;
  const textVal = row.text_value?.trim() ?? null;
  const sortOrder = question?.sort_order;
  return { questionText, isNps, ratingVal, textVal, sortOrder };
}

function AnswerCard({ row, index, currentId }: AnswerCardProps) {
  const { questionText, isNps, ratingVal, textVal, sortOrder } = parseAnswerRow(row);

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

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
}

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
  return { name: name || 'Onbekend', id: record.id };
}

async function fetchAnswersBySubmission(submissionId: string): Promise<{
  answers: AnswerRow[];
  tripName: string;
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
    console.error('Feedback detail fetch error:', supabaseError.message);
    return { answers: [], tripName: 'Onbekende reis', tripId: null, userId: null };
  }

  const typed = (rawAnswers ?? []) as unknown as AnswerRow[];
  return { answers: typed, ...extractSubmissionMeta(typed[0]) };
}

function extractSubmissionMeta(firstAnswer: AnswerRow | undefined) {
  const submission = firstAnswer?.submission;
  return {
    tripName: submission?.trip?.trip_name ?? 'Onbekende reis',
    tripId: submission?.trip_id ?? null,
    userId: submission?.user_id ?? null,
  };
}

function FeedbackDetailContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentId = params.id as string;
  const listParam = searchParams.get('list') ?? '';
  const listIds = useMemo(
    () => (listParam ? listParam.split(',').filter(Boolean) : []),
    [listParam],
  );

  const [answers, setAnswers] = useState<AnswerRow[]>([]);
  const [pilgrimName, setPilgrimName] = useState<string>('Onbekend');
  const [tripName, setTripName] = useState<string>('Onbekende reis');
  const [pilgrimId, setPilgrimId] = useState<string | null>(null);
  const [tripId, setTripId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const currentIndex = listIds.indexOf(currentId);
  const canPrev = currentIndex > 0;
  const canNext = currentIndex >= 0 && currentIndex < listIds.length - 1;
  const prevId = canPrev ? listIds[currentIndex - 1] : null;
  const nextId = canNext ? listIds[currentIndex + 1] : null;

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
        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }
      } catch (err: unknown) {
        console.error(err);
        router.push('/login');
      }
    };
    init();
  }, [router]);

  useEffect(() => {
    if (!currentId) {
      return;
    }
    const fetchDetail = async () => {
      setLoading(true);
      setPilgrimId(null);
      setTripId(null);
      try {
        const {
          answers: fetchedAnswers,
          tripName: fetchedTripName,
          tripId: fetchedTripId,
          userId,
        } = await fetchAnswersBySubmission(currentId);

        setAnswers(fetchedAnswers);
        setTripName(fetchedTripName);
        if (fetchedTripId) {
          setTripId(fetchedTripId);
        }

        if (userId) {
          const pilgrim = await fetchPilgrimByUserId(userId);
          if (pilgrim) {
            setPilgrimName(pilgrim.name);
            setPilgrimId(pilgrim.id);
          }
        }
      } catch (err: unknown) {
        console.error(err);
        setAnswers([]);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [currentId]);

  const sortedAnswers = useMemo(() => {
    return [...answers].sort((answerA, answerB) => {
      const orderA = answerA.question?.sort_order ?? 999;
      const orderB = answerB.question?.sort_order ?? 999;
      return orderA - orderB;
    });
  }, [answers]);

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
            aria-label="Vorige"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
          <div className="mx-4 flex flex-1 flex-wrap items-center justify-center gap-1 truncate text-center text-lg font-semibold text-gray-800">
            {pilgrimId ? (
              <Link
                href={`/dashboard/organisator/pelgrims/${pilgrimId}`}
                className="transition-colors hover:text-[#F4B201] hover:underline"
              >
                {pilgrimName}
              </Link>
            ) : (
              <span>{pilgrimName}</span>
            )}
            <span className="mx-2 text-gray-400">—</span>
            {tripId ? (
              <Link
                href={`/dashboard/organisator/reizen/${tripId}`}
                className="transition-colors hover:text-[#F4B201] hover:underline"
              >
                {tripName}
              </Link>
            ) : (
              <span>{tripName}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleNext}
            disabled={!canNext}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
            aria-label="Volgende"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>

        {/* Questions card */}
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="space-y-6 p-6">
            {sortedAnswers.length === 0 ? (
              <p className="py-8 text-center text-gray-500">
                Geen antwoorden beschikbaar voor deze inzending.
              </p>
            ) : (
              sortedAnswers.map((row, index) => (
                <AnswerCard
                  key={`${currentId}-${index}`}
                  row={row}
                  index={index}
                  currentId={currentId}
                />
              ))
            )}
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
