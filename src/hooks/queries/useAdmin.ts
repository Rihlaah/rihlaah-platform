'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { updateInvoiceStatus } from '@/lib/actions/finance';
import { userService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';

import type { UpdateInvoiceInput } from '@/lib/actions/finance';
import type { QueryClient } from '@tanstack/react-query';

interface AdminStatsFilters {
  start: string;
  end: string;
}

interface AdminFinanceFilters {
  month: number;
  year: number;
}

interface UpdateAdminUserVars {
  userId: string;
  formData: unknown;
}

async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function fetchWithToken(url: string): Promise<unknown> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new Error('No session found');
  }
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorData.error ?? `HTTP ${response.status}`);
  }
  return response.json();
}

async function fetchGroupGuide(userId: string): Promise<unknown> {
  const response = await fetch(`/api/users/${userId}/group-guide`);
  if (!response.ok) {
    return { groupName: null, guideName: null };
  }
  return response.json();
}

async function fetchGuideTrips(userId: string): Promise<unknown> {
  const response = await fetch(`/api/users/${userId}/guide-trips`);
  if (!response.ok) {
    return [];
  }
  return response.json();
}

async function patchUser({ userId, formData }: UpdateAdminUserVars): Promise<void> {
  const accessToken = await getAccessToken();
  const response = await fetch(`/api/users/${userId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(formData),
  });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorData.error ?? 'Failed to update user');
  }
}

async function requestUserDelete(userId: string): Promise<unknown> {
  const response = await fetch(`/api/users/${userId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(errorData.error ?? 'Failed to delete user');
  }
  return response.json();
}

function invalidateAdminUserScopes(queryClient: QueryClient): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.guides.root });
  queryClient.invalidateQueries({ queryKey: queryKeys.organizers.root });
}

// ── Queries ──────────────────────────────────────────────────────────────────

/** All system users (admin list). */
export function useAdminUsers() {
  return useQuery({
    queryKey: queryKeys.adminUsers.list(),
    queryFn: () => fetchWithToken('/api/admin/users'),
    staleTime: staleTimes.standard,
  });
}

/** Single user by database id (admin detail). */
export function useAdminUser(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.adminUsers.detail(userId ?? ''),
    queryFn: () => userService.getByDatabaseId(userId as string),
    enabled: !!userId,
    staleTime: staleTimes.standard,
  });
}

/** Group + guide names for a pilgrim user (admin detail). */
export function useUserGroupGuide(userId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.adminUsers.detail(userId ?? ''), 'group-guide'],
    queryFn: () => fetchGroupGuide(userId as string),
    enabled: !!userId,
    staleTime: staleTimes.standard,
  });
}

/** Trips a guide user is assigned to (admin detail). */
export function useUserGuideTrips(userId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.adminUsers.detail(userId ?? ''), 'guide-trips'],
    queryFn: () => fetchGuideTrips(userId as string),
    enabled: !!userId,
    staleTime: staleTimes.standard,
  });
}

/** Admin platform statistics for a date range. Volatile. */
export function useAdminStatistics({ start, end }: AdminStatsFilters) {
  return useQuery({
    queryKey: queryKeys.stats.admin({ start, end }),
    queryFn: () =>
      fetchWithToken(
        `/api/admin/statistieken?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`,
      ),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

/** Admin monthly finance overview. Volatile. */
export function useAdminFinance({ month, year }: AdminFinanceFilters) {
  return useQuery({
    queryKey: queryKeys.stats.adminFinance({ month, year }),
    queryFn: () => fetchWithToken(`/api/admin/finance?month=${month}&year=${year}`),
    staleTime: staleTimes.volatile,
    refetchOnMount: 'always',
  });
}

// ── Mutations ────────────────────────────────────────────────────────────────

/** Update a user's profile/role/status (admin). */
export function useUpdateAdminUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: patchUser,
    onSuccess: () => invalidateAdminUserScopes(queryClient),
  });
}

/** Delete a user (admin). */
export function useDeleteAdminUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => requestUserDelete(userId),
    onSuccess: () => invalidateAdminUserScopes(queryClient),
  });
}

/** Toggle an organization's monthly invoice status (admin finance). */
export function useUpdateInvoiceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateInvoiceInput) => updateInvoiceStatus(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.stats.adminFinance() });
    },
  });
}
