'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  makePilgrimIndependent,
  resendPassportUpdateLink,
  updatePilgrimDocumentStatus,
  updatePilgrimUserStatus,
} from '@/lib/actions/pilgrims';
import { pilgrimService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';

import type { PilgrimDependentInfo } from '@/lib/repositories/pilgrim-repository';
import type { Pilgrim } from '@/lib/types';

const PILGRIM_PAGE_SIZE = 50;

interface TripInfo {
  trip_name: string;
  status: string;
}

interface TripPilgrimEntry {
  pilgrim_id: string;
  trips: TripInfo | null;
}

interface PilgrimWithTrips extends Pilgrim {
  trip_pilgrims?: TripPilgrimEntry[];
}

export interface PilgrimWithDependentInfo extends PilgrimWithTrips {
  // Absent = not a dependent (no badge). Present (incl. null) = dependent,
  // value is the raw booking_pilgrims.person_type_label.
  dependent_person_type_label?: string | null;
}

interface PilgrimListOptions {
  organizationId: string | undefined;
  page: number;
  search: string;
  sortField: string | null;
  sortDirection: 'asc' | 'desc';
}

// --- Read helpers (copied verbatim from the pelgrims page query logic) ---

async function enrichPilgrimsWithTrips(
  basicPilgrims: PilgrimWithTrips[],
): Promise<PilgrimWithTrips[]> {
  if (basicPilgrims.length === 0) {
    return basicPilgrims;
  }

  const pilgrimIds = basicPilgrims.map((pilgrim) => pilgrim.id);

  const { data: tripData } = await supabase
    .from('trip_pilgrims')
    .select('pilgrim_id, trips ( trip_name, status )')
    .in('pilgrim_id', pilgrimIds);

  const tripsMap: Record<string, TripPilgrimEntry[]> = {};
  (tripData as TripPilgrimEntry[] | null)?.forEach((item) => {
    if (!tripsMap[item.pilgrim_id]) {
      tripsMap[item.pilgrim_id] = [];
    }
    tripsMap[item.pilgrim_id].push(item);
  });

  return basicPilgrims.map((pilgrim) => ({
    ...pilgrim,
    trip_pilgrims: tripsMap[pilgrim.id] || [],
  }));
}

async function enrichPilgrimsWithDependentLabel(
  basicPilgrims: PilgrimWithTrips[],
): Promise<PilgrimWithDependentInfo[]> {
  if (basicPilgrims.length === 0) {
    return basicPilgrims;
  }

  const pilgrimIds = basicPilgrims.map((pilgrim) => pilgrim.id);
  const labelMap = await pilgrimService.getDependentLabelsByPilgrimIds(pilgrimIds);

  return basicPilgrims.map((pilgrim) =>
    labelMap.has(pilgrim.id)
      ? { ...pilgrim, dependent_person_type_label: labelMap.get(pilgrim.id) ?? null }
      : pilgrim,
  );
}

async function fetchPilgrimPage(options: PilgrimListOptions): Promise<PilgrimWithDependentInfo[]> {
  const { organizationId, page, search, sortField, sortDirection } = options;
  const term = search ? `%${search}%` : null;

  let dataQuery = supabase
    .from('pilgrims')
    .select('id, first_name, last_name, email, mobile, profile_photo_url, created_at, is_staff')
    .eq('organization_id', organizationId!)
    .range(page * PILGRIM_PAGE_SIZE, page * PILGRIM_PAGE_SIZE + PILGRIM_PAGE_SIZE - 1);

  if (term) {
    dataQuery = dataQuery.ilike('search_text', term);
  }

  if (sortField && ['first_name', 'last_name', 'email'].includes(sortField)) {
    dataQuery = dataQuery.order(sortField, { ascending: sortDirection === 'asc' });
  } else {
    dataQuery = dataQuery.order('created_at', { ascending: false });
  }
  // Unique final key: ties (equal names, rows created in one statement) must not change
  // order between requests or between pages.
  dataQuery = dataQuery.order('id', { ascending: true });

  const { data, error } = await dataQuery;
  if (error) {
    throw error;
  }
  const withTrips = await enrichPilgrimsWithTrips((data ?? []) as PilgrimWithTrips[]);
  return enrichPilgrimsWithDependentLabel(withTrips);
}

async function fetchPilgrimCount(
  organizationId: string | undefined,
  search: string,
): Promise<number> {
  const term = search ? `%${search}%` : null;
  let countQuery = supabase
    .from('pilgrims')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId!);

  if (term) {
    countQuery = countQuery.ilike('search_text', term);
  }

  const { count, error } = await countQuery;
  if (error) {
    throw error;
  }
  return count ?? 0;
}

// --- Query hooks ---

/** Paginated + searched pilgrims list (with trip enrichment) for one org. */
export function usePilgrims(options: PilgrimListOptions) {
  const { organizationId, page, search, sortField, sortDirection } = options;
  return useQuery({
    queryKey: queryKeys.pilgrims.list(organizationId ?? '', {
      search,
      page,
      sortField,
      sortDirection,
    }),
    queryFn: () => fetchPilgrimPage(options),
    enabled: Boolean(organizationId),
    placeholderData: keepPreviousData,
    staleTime: staleTimes.standard,
  });
}

/** Background exact count for the pilgrims list (search-scoped, page-agnostic). */
export function usePilgrimsCount(organizationId: string | undefined, search: string) {
  return useQuery({
    queryKey: queryKeys.pilgrims.list(organizationId ?? '', { search, count: true }),
    queryFn: () => fetchPilgrimCount(organizationId, search),
    enabled: Boolean(organizationId),
    staleTime: staleTimes.standard,
  });
}

/** Single pilgrim record. */
export function usePilgrim(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.detail(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getById(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Dependent-pilgrim info (type label + main booker) for the profile page notice/label. */
export function usePilgrimDependentInfo(pilgrimId: string | undefined) {
  return useQuery<PilgrimDependentInfo | null>({
    queryKey: [...queryKeys.pilgrims.detail(pilgrimId ?? ''), 'dependent-info'] as const,
    queryFn: () => pilgrimService.getDependentInfo(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Pilgrims eligible to join a trip (excludes overlapping-trip members). */
export function useAvailablePilgrimsForTrip(options: {
  tripId: string | undefined;
  organizationId: string | undefined;
}) {
  const { tripId, organizationId } = options;
  return useQuery({
    queryKey: queryKeys.pilgrims.list(organizationId ?? '', { availableForTrip: tripId }),
    queryFn: () => pilgrimService.getAvailableForTrip(tripId!, organizationId!),
    enabled: Boolean(tripId) && Boolean(organizationId),
    staleTime: staleTimes.standard,
  });
}

/** Trips a pilgrim is linked to. */
export function usePilgrimTrips(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.trips(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getTripsByPilgrimId(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Uploaded documents for a pilgrim. */
export function usePilgrimDocuments(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.documents(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getDocumentsByPilgrimId(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Notes for a pilgrim. */
export function usePilgrimNotes(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.notes(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getNotesByPilgrimId(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Related pilgrims (co-bookers) for a pilgrim. */
export function usePilgrimRelationships(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.relationships(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getRelatedPilgrims(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

/** Bookings a pilgrim appears on. */
export function usePilgrimBookings(pilgrimId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pilgrims.bookings(pilgrimId ?? ''),
    queryFn: () => pilgrimService.getBookingsByPilgrimId(pilgrimId!),
    enabled: Boolean(pilgrimId),
    staleTime: staleTimes.standard,
  });
}

// --- Mutation helpers (write calls copied verbatim from the pelgrims pages) ---

type UpdatePilgrimData = Parameters<typeof pilgrimService.update>[1];
type CreatePilgrimNoteData = Parameters<typeof pilgrimService.createNote>[2];

interface PilgrimDocumentUpload {
  pilgrimId: string;
  file: File;
  documentName: string;
  documentType: string;
}

interface OverwritePilgrimDocumentVars {
  pilgrimId: string;
  documentId: string;
  file: File;
}

async function deletePilgrimById(pilgrimId: string): Promise<void> {
  const response = await fetch(`/api/pilgrims/${pilgrimId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

async function uploadPilgrimDocument(params: PilgrimDocumentUpload): Promise<void> {
  const formData = new FormData();
  formData.append('file', params.file);
  formData.append('pilgrimId', params.pilgrimId);
  formData.append('documentName', params.documentName);
  if (params.documentType) {
    formData.append('documentType', params.documentType);
  }
  const response = await fetch('/api/upload/pilgrim-document', { method: 'POST', body: formData });
  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
  }
}

async function overwritePilgrimDocument(vars: OverwritePilgrimDocumentVars): Promise<void> {
  const formData = new FormData();
  formData.append('file', vars.file);
  formData.append('documentId', vars.documentId);
  const response = await fetch('/api/upload/pilgrim-document-overwrite', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    throw new Error(await readUploadErrorMessage(response, 'Upload mislukt'));
  }
}

async function deletePilgrimDocument(documentId: string): Promise<void> {
  const response = await fetch(`/api/pilgrims/documents/${documentId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

async function patchPilgrimNote(noteId: string, data: unknown): Promise<void> {
  const response = await fetch(`/api/pilgrims/notes/${noteId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Bijwerken mislukt');
  }
}

async function deletePilgrimNote(noteId: string): Promise<void> {
  const response = await fetch(`/api/pilgrims/notes/${noteId}`, { method: 'DELETE' });
  if (!response.ok) {
    const errorData = (await response.json()) as { error?: string };
    throw new Error(errorData.error ?? 'Verwijderen mislukt');
  }
}

// --- Mutation hooks ---

interface UpdatePilgrimVars {
  pilgrimId: string;
  data: UpdatePilgrimData;
  /** Card #735 (findings): a new main spoken language chosen as "Voorkeurstaal". */
  mainSpokenLanguage?: string;
}

/** Update a pilgrim's profile; invalidates the pilgrim list + detail. */
export function useUpdatePilgrim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: UpdatePilgrimVars) => {
      const updated = await pilgrimService.update(vars.pilgrimId, vars.data);
      // After the update, so the mirrored preferred_language is not overwritten by the form's copy.
      if (vars.mainSpokenLanguage) {
        await pilgrimService.setMainSpokenLanguage(vars.pilgrimId, vars.mainSpokenLanguage);
      }
      return updated;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
  });
}

/** Delete a pilgrim; cascades to rooms and trips. */
export function useDeletePilgrim() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (pilgrimId: string) => deletePilgrimById(pilgrimId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.rooms.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.trips.root }),
      ]),
  });
}

/** Upload a new pilgrim document. */
export function useUploadPilgrimDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (params: PilgrimDocumentUpload) => uploadPilgrimDocument(params),
    onSuccess: (_data, params) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.documents(params.pilgrimId) }),
  });
}

/** Overwrite an existing pilgrim document file. */
export function useOverwritePilgrimDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: OverwritePilgrimDocumentVars) => overwritePilgrimDocument(vars),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.documents(vars.pilgrimId) }),
  });
}

/** Delete a pilgrim document. */
export function useDeletePilgrimDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; documentId: string }) =>
      deletePilgrimDocument(vars.documentId),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.documents(vars.pilgrimId) }),
  });
}

/** Create a note on a pilgrim. */
export function useCreatePilgrimNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; userId: string; noteData: CreatePilgrimNoteData }) =>
      pilgrimService.createNote(vars.pilgrimId, vars.userId, vars.noteData),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.notes(vars.pilgrimId) }),
  });
}

/** Edit an existing pilgrim note. */
export function useUpdatePilgrimNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; noteId: string; data: unknown }) =>
      patchPilgrimNote(vars.noteId, vars.data),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.notes(vars.pilgrimId) }),
  });
}

/** Delete a pilgrim note. */
export function useDeletePilgrimNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; noteId: string }) => deletePilgrimNote(vars.noteId),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.notes(vars.pilgrimId) }),
  });
}

/** Create or update a pilgrim relationship (co-booker link). */
export function useUpdatePilgrimRelationship() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: {
      pilgrimId: string;
      relatedPilgrimId: string;
      tripId: string;
      relationshipType: string;
    }) =>
      pilgrimService.updatePilgrimRelationship(
        vars.pilgrimId,
        vars.relatedPilgrimId,
        vars.tripId,
        vars.relationshipType,
      ),
    onSuccess: (_data, vars) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.relationships(vars.pilgrimId) }),
  });
}

/** Toggle a pilgrim user account status (active/inactive/pending). */
export function useUpdatePilgrimUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { userId: string; status: 'active' | 'inactive' | 'pending' }) =>
      updatePilgrimUserStatus(vars.userId, vars.status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
  });
}

/** Set a pilgrim's document verification status. */
export function useUpdatePilgrimDocumentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; status: 'Complete' | 'Incomplete' }) =>
      updatePilgrimDocumentStatus(vars.pilgrimId, vars.status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
  });
}

/**
 * Give a dependent pilgrim its own account, email and mobile. The page's
 * dependent-info, user and reinvite-window queries all live under
 * `queryKeys.pilgrims.root`, so one invalidation refreshes them; booking
 * queries are refreshed too because the RPC rewrites the pilgrim's
 * `booking_pilgrims` email/phone.
 */
export function useMakePilgrimIndependent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { pilgrimId: string; email: string; mobile: string; countryCode: string }) =>
      makePilgrimIndependent(vars.pilgrimId, {
        email: vars.email,
        mobile: vars.mobile,
        countryCode: vars.countryCode,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.pilgrims.root }),
        queryClient.invalidateQueries({ queryKey: queryKeys.bookings.root }),
      ]),
  });
}

/** Revoke any existing passport-update link and send a fresh one. */
export function useResendPassportUpdateLink() {
  return useMutation({
    mutationFn: (pilgrimId: string) => resendPassportUpdateLink(pilgrimId),
  });
}
