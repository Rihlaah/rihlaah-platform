'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { organizationService, organizerService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

import type { OrganizationFormData, OrganizerFormData } from '@/lib/types';
import type { QueryClient } from '@tanstack/react-query';

type PeriodType = 'day' | 'week' | 'month' | 'year';

interface CanAddResponse {
  canAdd: boolean;
  reason?: string;
}

async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function fetchCanAddOrganizer(organizationId: string): Promise<CanAddResponse> {
  const accessToken = await getAccessToken();
  const response = await fetch(`/api/organisatoren/can-add?organization_id=${organizationId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Fout bij controleren van limiet');
  }
  return (await response.json()) as CanAddResponse;
}

async function requestDelete(url: string): Promise<void> {
  const response = await fetch(url, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

function invalidateOrganizerScopes(queryClient: QueryClient, organizationId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.organizers.byOrganization(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(organizationId) });
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** All organizations (admin list). */
export function useOrganizations() {
  return useQuery({
    queryKey: queryKeys.organizations.list(),
    queryFn: () => organizationService.getAll(),
    staleTime: staleTimes.standard,
  });
}

/** Single organization by id. */
export function useOrganization(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organizations.detail(organizationId ?? ''),
    queryFn: () => organizationService.getById(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}

/** Count of active organizations (admin dashboard KPI). */
export function useActiveOrganizationCount() {
  return useQuery({
    queryKey: [...queryKeys.organizations.root, 'active-count'],
    queryFn: () => organizationService.getActiveCount(),
    staleTime: staleTimes.standard,
  });
}

/** Organization signup activity series (admin dashboard chart). */
export function useOrganizationActivity(periods?: number, periodType?: PeriodType) {
  return useQuery({
    queryKey: [...queryKeys.organizations.root, 'activity', periods ?? null, periodType ?? null],
    queryFn: () => organizationService.getActivityData(periods, periodType),
    staleTime: staleTimes.standard,
  });
}

/** Organizers (users holding the organizer role) for an organization. */
export function useOrganizers(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organizers.byOrganization(organizationId ?? ''),
    queryFn: () => organizerService.getByOrganizationId(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}

/** Single organizer by id. */
export function useOrganizer(organizerId: string | null) {
  return useQuery({
    queryKey: queryKeys.organizers.detail(organizerId ?? ''),
    queryFn: () => organizerService.getById(organizerId as string),
    enabled: !!organizerId,
    staleTime: staleTimes.standard,
  });
}

/** Active organizer count for an organization. */
export function useActiveOrganizerCount(organizationId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.organizers.byOrganization(organizationId ?? ''), 'active-count'],
    queryFn: () => organizerService.getActiveCountByOrganizationId(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}

/** Whether the org's subscription still allows adding an organizer. */
export function useCanAddOrganizer(organizationId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.organizers.byOrganization(organizationId ?? ''), 'can-add'],
    queryFn: () => fetchCanAddOrganizer(organizationId as string),
    enabled: !!organizationId,
    staleTime: staleTimes.standard,
  });
}

// ── Mutations ────────────────────────────────────────────────────────────────

interface UpdateOrganizationVars {
  organizationId: string;
  formData: Partial<OrganizationFormData>;
}

/** Update an organization (organizer self-service + admin). */
export function useUpdateOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, formData }: UpdateOrganizationVars) =>
      organizationService.update(organizationId, formData),
    onSuccess: (_data, { organizationId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organizationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.list() });
      queryClient.invalidateQueries({ queryKey: queryKeys.session.root });
    },
  });
}

/** Delete an organization (admin). */
export function useDeleteOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (organizationId: string) =>
      requestDelete(`/api/admin/organisaties/${organizationId}`),
    onSuccess: (_data, organizationId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.root });
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizers.byOrganization(organizationId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.root });
    },
  });
}

interface CreateOrganizationVars {
  organizationData: OrganizationFormData;
  organizersData: OrganizerFormData[];
}

interface CreateOrganizationResult {
  organizationId: string;
}

const CREATE_ORGANIZATION_ERROR = 'Er is een fout opgetreden bij het opslaan van de organisatie.';

// Creation runs on the server route so the privileged writes use the
// service-role admin client and the enforced organizer-limit check; the
// browser never holds those keys. created_by is derived from the session
// server-side, so it is intentionally not sent from here.
async function postCreateOrganization({
  organizationData,
  organizersData,
}: CreateOrganizationVars): Promise<CreateOrganizationResult> {
  const response = await fetch('/api/admin/organisaties', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ organization: organizationData, organizers: organizersData }),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(
      response.status === 422 && body?.error ? body.error : CREATE_ORGANIZATION_ERROR,
    );
  }

  return (await response.json()) as CreateOrganizationResult;
}

/** Create an organization together with its organizers + auth users (admin). */
export function useCreateOrganizationWithOrganizers() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: postCreateOrganization,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.root });
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizers.byOrganization(result.organizationId),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.subscriptions.root });
    },
  });
}

interface CreateOrganizerVars {
  organizationId: string;
  formData: OrganizerFormData;
  authUserId: string;
  createdBy?: string | null;
}

/** Attach the organizer role to (or create) a user for an organization. */
export function useCreateOrganizerWithUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, formData, authUserId, createdBy }: CreateOrganizerVars) =>
      organizerService.createWithUser(organizationId, formData, authUserId, createdBy),
    onSuccess: (_data, { organizationId }) =>
      invalidateOrganizerScopes(queryClient, organizationId),
  });
}

interface UpdateOrganizerVars {
  organizerId: string;
  organizationId: string;
  formData: Partial<OrganizerFormData>;
}

/** Update an organizer's profile/status. */
export function useUpdateOrganizer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizerId, formData }: UpdateOrganizerVars) =>
      organizerService.update(organizerId, formData),
    onSuccess: (_data, { organizationId }) =>
      invalidateOrganizerScopes(queryClient, organizationId),
  });
}

interface DeleteOrganizerVars {
  organizerId: string;
  organizationId: string;
}

/** Delete an organizer (admin). */
export function useDeleteOrganizer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizerId }: DeleteOrganizerVars) =>
      requestDelete(`/api/organisatoren/${organizerId}`),
    onSuccess: (_data, { organizationId }) =>
      invalidateOrganizerScopes(queryClient, organizationId),
  });
}
