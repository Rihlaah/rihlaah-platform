'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { organizationService, organizerService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

import type { OrganizationFormData, OrganizerFormData } from '@/lib/types';
import type { QueryClient } from '@tanstack/react-query';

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

/** A delete the server refused on purpose (409); its message is meant for the user. */
export class DeleteRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DeleteRefusedError';
  }
}

async function requestDelete(url: string): Promise<void> {
  const response = await fetch(url, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    const message = errorData.error ?? 'Verwijderen mislukt';
    throw response.status === 409 ? new DeleteRefusedError(message) : new Error(message);
  }
}

function invalidateOrganizerScopes(queryClient: QueryClient, organizationId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.organizers.byOrganization(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organizationId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(organizationId) });
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** Single organization by id. */
export function useOrganization(organizationId: string | null) {
  return useQuery({
    queryKey: queryKeys.organizations.detail(organizationId ?? ''),
    queryFn: () => organizationService.getById(organizationId as string),
    enabled: !!organizationId,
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

/** Update an organization (organizer self-service). */
export function useUpdateOrganization() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizationId, formData }: UpdateOrganizationVars) =>
      organizationService.update(organizationId, formData),
    onSuccess: (_data, { organizationId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organizationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.session.root });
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

/** Delete an organizer. */
export function useDeleteOrganizer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ organizerId }: DeleteOrganizerVars) =>
      requestDelete(`/api/organisatoren/${organizerId}`),
    onSuccess: (_data, { organizationId }) =>
      invalidateOrganizerScopes(queryClient, organizationId),
  });
}
