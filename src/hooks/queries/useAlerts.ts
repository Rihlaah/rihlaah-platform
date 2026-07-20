'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

interface AlertRow {
  id: string;
  resolved_by: string | null;
  [key: string]: unknown;
}

type ResolvedByUserMap = Record<string, { first_name: string | null }>;

interface AlertsListResult {
  alerts: AlertRow[];
  resolvedByUserMap: ResolvedByUserMap;
}

interface AlertsSummaryResult {
  alerts: AlertRow[];
  count: number;
}

interface SurveyAnswerRow {
  submission: { user_id: string | null } | null;
  [key: string]: unknown;
}

interface FeedbackResult {
  answers: SurveyAnswerRow[];
  pilgrimsMap: Record<string, string>;
}

const SURVEY_ANSWER_SELECT = `
  submission_id,
  rating_value,
  question:survey_questions!inner(category),
  submission:survey_submissions!inner(
    id,
    user_id,
    trip_id,
    submitted_at,
    trip:trips(trip_name)
  )
`;

// Copied verbatim from meldingen/feedback pages: resolve resolved_by → name.
async function fetchResolvedByUserMap(alerts: AlertRow[]): Promise<ResolvedByUserMap> {
  const resolvedByUserIds = [
    ...new Set(alerts.filter((alert) => alert.resolved_by).map((alert) => alert.resolved_by)),
  ] as string[];

  if (resolvedByUserIds.length === 0) {
    return {};
  }

  const { data } = await supabase
    .from('users')
    .select('auth_user_id, first_name')
    .in('auth_user_id', resolvedByUserIds);

  if (!data) {
    return {};
  }

  return (data as { auth_user_id: string; first_name: string | null }[]).reduce<ResolvedByUserMap>(
    (accumulator, user) => {
      accumulator[user.auth_user_id] = { first_name: user.first_name };
      return accumulator;
    },
    {},
  );
}

async function fetchAlerts(
  organizationId: string,
  isResolved?: boolean,
): Promise<AlertsListResult> {
  let query = supabase.from('org_alerts').select('*').eq('organization_id', organizationId);
  if (isResolved !== undefined) {
    query = query.eq('is_resolved', isResolved);
  }
  const { data, error } = await query;
  if (error) {
    throw error;
  }
  const alerts = (data ?? []) as AlertRow[];
  const resolvedByUserMap = await fetchResolvedByUserMap(alerts);
  return { alerts, resolvedByUserMap };
}

async function fetchDashboardAlerts(organizationId: string): Promise<AlertsSummaryResult> {
  const { data, error, count } = await supabase
    .from('org_alerts')
    .select('*', { count: 'estimated' })
    .eq('organization_id', organizationId)
    .eq('is_resolved', false)
    .order('created_at', { ascending: false });
  if (error) {
    throw error;
  }
  return { alerts: (data ?? []) as AlertRow[], count: count ?? 0 };
}

async function fetchPilgrimsMap(userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) {
    return {};
  }
  const { data } = await supabase
    .from('pilgrims')
    .select('auth_user_id, first_name, last_name')
    .in('auth_user_id', userIds);

  const map: Record<string, string> = {};
  if (data) {
    type PilgrimRow = {
      auth_user_id: string | null;
      first_name: string | null;
      last_name: string | null;
    };
    (data as PilgrimRow[]).forEach((pilgrim) => {
      const fullName = [pilgrim.first_name, pilgrim.last_name].filter(Boolean).join(' ');
      if (pilgrim.auth_user_id) {
        map[pilgrim.auth_user_id] = fullName;
      }
    });
  }
  return map;
}

async function fetchFeedback(organizationId: string): Promise<FeedbackResult> {
  const { data: tripsForOrg, error: tripsError } = await supabase
    .from('trips')
    .select('id')
    .eq('organization_id', organizationId);
  if (tripsError) {
    throw tripsError;
  }

  const tripIds = (tripsForOrg ?? []).map((row) => row.id as string);
  if (tripIds.length === 0) {
    return { answers: [], pilgrimsMap: {} };
  }

  const { data, error } = await supabase
    .from('survey_answers')
    .select(SURVEY_ANSWER_SELECT)
    .in('survey_submissions.trip_id', tripIds);
  if (error) {
    throw error;
  }

  const answers = (data ?? []) as unknown as SurveyAnswerRow[];
  const userIds = [
    ...new Set(answers.map((row) => row.submission?.user_id).filter(Boolean)),
  ] as string[];
  const pilgrimsMap = await fetchPilgrimsMap(userIds);
  return { answers, pilgrimsMap };
}

interface ResolveAlertVars {
  alertId: string;
  currentStatus: boolean;
  userId: string;
}

async function resolveAlert({ alertId, currentStatus, userId }: ResolveAlertVars): Promise<void> {
  const updateData = currentStatus
    ? { is_resolved: false, resolved_at: null, resolved_by: null }
    : { is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: userId };
  const { error } = await supabase.from('org_alerts').update(updateData).eq('id', alertId);
  if (error) {
    throw error;
  }
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** org_alerts list for the meldingen page (+ resolvedBy name map). Volatile. */
export function useAlerts(organizationId: string | null, isResolved?: boolean) {
  return useQuery({
    queryKey: queryKeys.alerts.list(organizationId ?? '', { isResolved }),
    queryFn: () => fetchAlerts(organizationId as string, isResolved),
    enabled: !!organizationId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Unresolved-alert summary (count + rows) for the organizer dashboard. Volatile. */
export function useDashboardAlerts(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.alerts.list(organizationId ?? '', { view: 'dashboard' }),
    queryFn: () => fetchDashboardAlerts(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Survey feedback rows for an organization. Volatile (written by pilgrims). */
export function useFeedback(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.feedback.list(organizationId ?? ''),
    queryFn: () => fetchFeedback(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

// ── Mutations ────────────────────────────────────────────────────────────────

/** Toggle an alert's resolved state. Invalidates alerts + feedback (same table). */
export function useResolveAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resolveAlert,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.alerts.root });
      queryClient.invalidateQueries({ queryKey: queryKeys.feedback.root });
    },
  });
}
