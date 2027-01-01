'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { guideService, userService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';

interface GuideTripRecord {
  trip_name: string;
  status: string;
}

export interface GuideGroupRecord {
  group_name: string;
  trip_id: string;
  trip: GuideTripRecord | GuideTripRecord[] | null;
}

export interface GuideListRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  profile_photo_url: string | null;
  group_id: string | null;
  activeGroupInfo?: { trip_name: string; group_name: string } | null;
}

// --- Read helpers (copied verbatim from the begeleiders page enrichment) ---

function resolveTrip(trip: GuideTripRecord | GuideTripRecord[] | null): GuideTripRecord | null {
  if (!trip) {
    return null;
  }
  if (Array.isArray(trip)) {
    return trip[0] ?? null;
  }
  return trip;
}

function isActiveTrip(trip: GuideTripRecord | null): boolean {
  return trip !== null && (trip.status === 'on_trip' || trip.status === 'planned');
}

export function extractActiveGroupInfo(
  groups: GuideGroupRecord[] | null,
): { trip_name: string; group_name: string } | null {
  if (!groups || groups.length === 0) {
    return null;
  }

  const activeGroup = groups.find((group) => isActiveTrip(resolveTrip(group.trip)));
  if (!activeGroup) {
    return null;
  }

  const trip = resolveTrip(activeGroup.trip);
  if (!trip) {
    return null;
  }
  return { trip_name: trip.trip_name, group_name: activeGroup.group_name };
}

interface GuideWithGroupsRow extends Omit<GuideListRow, 'activeGroupInfo'> {
  group_guides: { group: GuideGroupRecord | null }[] | null;
}

// One request: the guide's groups (and their trips) are embedded
// through group_guides (card #610) instead of one groups query per guide. RLS applies to
// the embedded rows exactly as to a direct groups/trips query. Not many-to-many
// (groups!group_guides): see GROUP_GUIDES_EMBED.
const GUIDES_WITH_GROUPS_SELECT = `
  id,
  first_name,
  last_name,
  email,
  mobile,
  profile_photo_url,
  group_id,
  group_guides(
    group:groups(
      group_name,
      trip_id,
      trip:trips(
        trip_name,
        status
      )
    )
  )
`;

function toGuideListRow({ group_guides: links, ...guide }: GuideWithGroupsRow): GuideListRow {
  const groups = (links ?? []).map((link) => link.group).filter((group) => group !== null);
  return { ...guide, activeGroupInfo: extractActiveGroupInfo(groups) };
}

async function fetchEnrichedGuides(organizationId: string): Promise<GuideListRow[]> {
  const { data, error } = await supabase
    .from('guides')
    .select(GUIDES_WITH_GROUPS_SELECT)
    .eq('organization_id', organizationId);

  if (error) {
    throw error;
  }
  return ((data ?? []) as unknown as GuideWithGroupsRow[]).map(toGuideListRow);
}

// --- Query hooks ---

/** Guides for one org, each enriched with its active reisgroep (verbatim page logic). */
export function useGuides(organizationId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.guides.list(organizationId ?? ''),
    queryFn: () => fetchEnrichedGuides(organizationId!),
    enabled: Boolean(organizationId),
    staleTime: staleTimes.standard,
  });
}

/** Single guide record. */
export function useGuide(guideId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.guides.detail(guideId ?? ''),
    queryFn: () => guideService.getById(guideId!),
    enabled: Boolean(guideId),
    staleTime: staleTimes.standard,
  });
}

/** Documents uploaded for a guide. */
export function useGuideDocuments(guideId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.guides.documents(guideId ?? ''),
    queryFn: () => guideService.getDocumentsByGuideId(guideId!),
    enabled: Boolean(guideId),
    staleTime: staleTimes.standard,
  });
}

/** Trips a guide leads or is grouped on. */
export function useGuideTravels(guideId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.guides.trips(guideId ?? ''),
    queryFn: () => guideService.getTravelsByGuideId(guideId!),
    enabled: Boolean(guideId),
    staleTime: staleTimes.standard,
  });
}

// --- Mutation helpers (write calls copied verbatim from the guide detail page) ---

type UpdateGuideData = Parameters<typeof guideService.update>[1];
type GuideUserStatus = Parameters<typeof userService.updateStatus>[1];

interface GuideDocumentUpload {
  guideId: string;
  file: File;
  documentName: string;
  documentType: string;
}

interface OverwriteGuideDocumentVars {
  guideId: string;
  documentId: string;
  file: File;
}

async function deleteGuideById(guideId: string): Promise<void> {
  const response = await fetch(`/api/guides/${guideId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

interface ConvertGuideVars {
  guideId: string;
  /** Null when the guide is not on an upcoming trip. */
  roomType: string | null;
}

/** Answers the id of the new pilgrim; throws with the server's text, or an empty one. */
async function convertGuideToCompanion({ guideId, roomType }: ConvertGuideVars): Promise<string> {
  const response = await fetch(`/api/guides/${guideId}/travel-companion`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room_type: roomType }),
  });
  const body = (await response.json().catch(() => ({}))) as { pilgrim_id?: string; error?: string };
  if (!response.ok || !body.pilgrim_id) {
    throw new Error(body.error ?? '');
  }
  return body.pilgrim_id;
}

async function uploadGuideDocument(params: GuideDocumentUpload): Promise<void> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('guideId', params.guideId);
  formData.append('documentName', params.documentName);
  if (params.documentType) {
    formData.append('documentType', params.documentType);
  }
  const response = await fetch('/api/upload/guide-document', { method: 'POST', body: formData });
  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
  }
}

async function overwriteGuideDocument(vars: OverwriteGuideDocumentVars): Promise<void> {
  const formData = new FormData();
  formData.append('file', vars.file);
  formData.append('documentId', vars.documentId);
  const response = await fetch('/api/upload/guide-document-overwrite', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
  }
}

async function deleteGuideDocument(documentId: string): Promise<void> {
  const response = await fetch(`/api/guides/documents/${documentId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

// --- Mutation hooks (all invalidate the guides root per the README map) ---

/** Update a guide's profile fields. */
export function useUpdateGuide() {
  const queryClient = useQueryClient();
  return useMutation({
    // Card #587: a login e-mail change goes through change-account-email
    // (ReauthDialog) before this runs; this only writes the guides row.
    mutationFn: (vars: { guideId: string; formData: UpdateGuideData }) =>
      guideService.update(vars.guideId, vars.formData),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}

/** Delete a guide; also touches groups. */
export function useDeleteGuide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (guideId: string) => deleteGuideById(guideId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.root }),
      ]),
  });
}

/** Card #869: a guide becomes a travel companion; touches pilgrims, staff, groups and trips too. */
export function useConvertGuideToCompanion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: ConvertGuideVars) => convertGuideToCompanion(vars),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Upload a new guide document. */
export function useUploadGuideDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: GuideDocumentUpload) => uploadGuideDocument(params),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}

/** Overwrite an existing guide document file. */
export function useOverwriteGuideDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: OverwriteGuideDocumentVars) => overwriteGuideDocument(vars),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}

/** Delete a guide document. */
export function useDeleteGuideDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) => deleteGuideDocument(documentId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}

/** Persist a guide's uploaded profile photo URL (step 2 of the upload flow). */
export function useUpdateGuideProfilePhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { guideId: string; photoUrl: string }) =>
      guideService.updateProfilePhoto(vars.guideId, vars.photoUrl),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}

/** Toggle the guide's linked user account status. */
export function useUpdateGuideUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { userId: string; status: GuideUserStatus }) =>
      userService.updateStatus(vars.userId, vars.status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.guides.root }),
  });
}
