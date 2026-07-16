'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { organizationSubscriptionService, subscriptionPlanService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

import type { OrganizationSubscriptionFormData, SubscriptionPlanFormData } from '@/lib/types';
import type { QueryClient } from '@tanstack/react-query';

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

interface UpdatePlanVars {
  planId: string;
  formData: SubscriptionPlanFormData;
}

async function updatePlanViaApi({ planId, formData }: UpdatePlanVars): Promise<void> {
  const accessToken = await getAccessToken();
  const response = await fetch(`/api/subscription-plans/${planId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(formData),
  });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(errorData.message ?? 'Fout bij het opslaan van het plan');
  }
}

function invalidateSubscriptionScopes(queryClient: QueryClient, organizationId?: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.organizations.root });
  queryClient.invalidateQueries({
    queryKey: organizationId ? queryKeys.plans.limits(organizationId) : queryKeys.plans.root,
  });
}

function invalidatePlanScopes(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.plans.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.root });
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** All subscription plans (static reference data). */
export function usePlans() {
  return useQuery({
    queryKey: queryKeys.plans.list(),
    queryFn: () => subscriptionPlanService.getAll(),
    staleTime: staleTimes.static,
  });
}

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

/** All organization subscriptions with details. */
export function useOrganizationSubscriptions() {
  return useQuery({
    queryKey: queryKeys.subscriptions.list(),
    queryFn: () => organizationSubscriptionService.getAll(),
    staleTime: staleTimes.standard,
  });
}

/** All organizations paired with their current subscription (admin overview). */
export function useOrganizationsWithSubscriptions() {
  return useQuery({
    queryKey: [...queryKeys.subscriptions.root, 'organizations-with-subscriptions'],
    queryFn: () => organizationSubscriptionService.getAllOrganizationsWithSubscriptions(),
    staleTime: staleTimes.standard,
  });
}

/** Single organization subscription by id. */
export function useOrganizationSubscription(subscriptionId: string | null) {
  return useQuery({
    queryKey: queryKeys.subscriptions.detail(subscriptionId ?? ''),
    queryFn: () => organizationSubscriptionService.getById(subscriptionId as string),
    enabled: !!subscriptionId,
    staleTime: staleTimes.standard,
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

// ── Mutations ────────────────────────────────────────────────────────────────

interface CreateSubscriptionVars {
  organizationId: string;
  formData: OrganizationSubscriptionFormData;
}

/** Create an organization subscription. */
export function useCreateOrganizationSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, formData }: CreateSubscriptionVars) =>
      organizationSubscriptionService.create(formData, organizationId),
    onSuccess: (_data, { organizationId }) =>
      invalidateSubscriptionScopes(queryClient, organizationId),
  });
}

interface UpdateSubscriptionVars {
  subscriptionId: string;
  organizationId?: string;
  formData: Partial<OrganizationSubscriptionFormData>;
}

/** Update an organization subscription. */
export function useUpdateOrganizationSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ subscriptionId, formData }: UpdateSubscriptionVars) =>
      organizationSubscriptionService.update(subscriptionId, formData),
    onSuccess: (_data, { organizationId }) =>
      invalidateSubscriptionScopes(queryClient, organizationId),
  });
}

/** Create a subscription plan. */
export function useCreatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (formData: SubscriptionPlanFormData) => subscriptionPlanService.create(formData),
    onSuccess: () => invalidatePlanScopes(queryClient),
  });
}

/** Update a subscription plan via the Bearer-token API route. */
export function useUpdatePlanViaApi() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updatePlanViaApi,
    onSuccess: () => invalidatePlanScopes(queryClient),
  });
}

/** Delete a subscription plan. */
export function useDeletePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (planId: string) => subscriptionPlanService.delete(planId),
    onSuccess: () => invalidatePlanScopes(queryClient),
  });
}
