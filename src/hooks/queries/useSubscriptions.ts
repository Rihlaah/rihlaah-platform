'use client';

import { useQuery } from '@tanstack/react-query';

import { organizationSubscriptionService, subscriptionPlanService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

interface PlanLimitsResponse {
  limits: { maxOrganizers?: number; maxActieveReizen?: number } | null;
}

async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function fetchPlanLimits(organizationId: string) {
  const accessToken = await getAccessToken();
  const response = await fetch(`/api/subscription-plans/limits?organization_id=${organizationId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error('Fout bij ophalen van abonnementslimieten');
  }
  const data = (await response.json()) as PlanLimitsResponse;
  return data.limits;
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** Single subscription plan by id. */
export function usePlan(planId: string | null) {
  return useQuery({
    queryKey: queryKeys.plans.detail(planId ?? ''),
    queryFn: () => subscriptionPlanService.getById(planId as string),
    enabled: !!planId,
    staleTime: staleTimes.static,
  });
}

/** Plan limits for an org via the service (anon client). */
export function usePlanLimits(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.plans.limits(organizationId ?? ''),
    queryFn: () => subscriptionPlanService.getLimitsForOrganization(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.static,
  });
}

/** Plan limits for an org via the Bearer-token API route (same cache key). */
export function usePlanLimitsViaApi(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.plans.limits(organizationId ?? ''),
    queryFn: () => fetchPlanLimits(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.static,
  });
}

/** Current subscription for a single organization. */
export function useOrganizationSubscriptionByOrg(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.subscriptions.byOrganization(organizationId ?? ''),
    queryFn: () => organizationSubscriptionService.getByOrganizationId(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}
