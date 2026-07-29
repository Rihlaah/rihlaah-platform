'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { groupService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

type QueryClientInstance = ReturnType<typeof useQueryClient>;

// The summary projection (getSummariesByTripId) and the full projection
// (getByTripId) share the same trip scope but return different shapes, so the
// summary variant extends the factory key with a leaf discriminator. Prefix
// invalidation (groups.byTrip / groups.root) still matches it.
const groupSummaryKey = (tripId: string) =>
  [...queryKeys.groups.byTrip(tripId), 'summary'] as const;

// ============================================================
// Invalidation helpers (per src/hooks/queries/README.md map)
// ============================================================

function invalidateGroupWrite(queryClient: QueryClientInstance, tripId: string): void {
  queryClient.invalidateQueries({ queryKey: queryKeys.groups.byTrip(tripId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
}

function invalidateGroupMembership(
  queryClient: QueryClientInstance,
  tripId: string,
  pilgrimId: string,
): void {
  invalidateGroupWrite(queryClient, tripId);
  queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.detail(pilgrimId) });
}

// ============================================================
// Query hooks
// ============================================================

/** Full groups (with pilgrims) for a trip (getByTripId). */
export function useGroupsByTrip(tripId: string, useAdmin = false) {
  return useQuery({
    queryKey: queryKeys.groups.byTrip(tripId),
    queryFn: () => groupService.getByTripId(tripId, useAdmin),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** Group summaries (name/guide/count) for a trip (getSummariesByTripId). */
export function useGroupSummaries(tripId: string, useAdmin = false) {
  return useQuery({
    queryKey: groupSummaryKey(tripId),
    queryFn: () => groupService.getSummariesByTripId(tripId, useAdmin),
    staleTime: staleTimes.standard,
    enabled: !!tripId,
  });
}

/** Single group with its pilgrims (getById). */
export function useGroup(groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.detail(groupId),
    queryFn: () => groupService.getById(groupId),
    staleTime: staleTimes.standard,
    enabled: !!groupId,
  });
}

// ============================================================
// Mutation hooks
// ============================================================

/** Create a group (groupService.create). */
export function useCreateGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof groupService.create>) => groupService.create(...args),
    onSuccess: () => invalidateGroupWrite(queryClient, tripId),
  });
}

/** Update a group's name/guide (groupService.update). */
export function useUpdateGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof groupService.update>) => groupService.update(...args),
    onSuccess: (_data, args) => {
      invalidateGroupWrite(queryClient, tripId);
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(args[0]) });
    },
  });
}

/** Delete a group (groupService.delete). */
export function useDeleteGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => groupService.delete(groupId),
    onSuccess: (_data, groupId) => {
      invalidateGroupWrite(queryClient, tripId);
      queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(groupId) });
    },
  });
}

/** Assign a pilgrim to a group (groupService.assignPilgrim). */
export function useAssignPilgrimToGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof groupService.assignPilgrim>) =>
      groupService.assignPilgrim(...args),
    onSuccess: (_data, args) => invalidateGroupMembership(queryClient, tripId, args[0].pilgrimId),
  });
}

/** Remove a pilgrim from a group (groupService.removePilgrim). */
export function useRemovePilgrimFromGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof groupService.removePilgrim>) =>
      groupService.removePilgrim(...args),
    onSuccess: (_data, args) => invalidateGroupMembership(queryClient, tripId, args[1]),
  });
}

/** Move a pilgrim between groups (groupService.movePilgrimToGroup). */
export function useMovePilgrimToGroup(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: Parameters<typeof groupService.movePilgrimToGroup>) =>
      groupService.movePilgrimToGroup(...args),
    onSuccess: (_data, args) => invalidateGroupMembership(queryClient, tripId, args[0].pilgrimId),
  });
}
