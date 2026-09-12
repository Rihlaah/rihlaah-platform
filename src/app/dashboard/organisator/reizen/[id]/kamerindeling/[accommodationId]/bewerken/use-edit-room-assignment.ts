'use client';

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useParams, useRouter } from 'next/navigation';

import { useQueryClient } from '@tanstack/react-query';

import {
  roomAssignmentService,
  roomAvailabilityService,
  roomTypeCountsService,
} from '@/lib/database';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase/client';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import { useTripDetails } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import { usePilgrimAssignment } from './use-pilgrim-assignment';

import type {
  Pilgrim,
  RoomAvailability,
  TripAccommodation,
  TripWithDetails,
  User,
} from '@/lib/types';

// ─── Data Types ─────────────────────────────────────────────────────────────

interface TripBookingRow {
  pilgrim_id: string;
  room_type_booked: string | null;
}

// ─── Pure Helpers ────────────────────────────────────────────────────────────

function buildBookingMap(bookings: TripBookingRow[] | null): Map<string, string | null> {
  return new Map((bookings ?? []).map((booking) => [booking.pilgrim_id, booking.room_type_booked]));
}

function enrichAssignment(
  assignment: NonNullable<RoomAvailability['assignments']>[0],
  bookingMap: Map<string, string | null>,
) {
  const roomTypeBooked = bookingMap.get(assignment.pilgrim?.id ?? '') ?? null;
  return {
    ...assignment,
    pilgrim: assignment.pilgrim
      ? { ...assignment.pilgrim, room_type_booked: roomTypeBooked }
      : assignment.pilgrim,
  };
}

function enrichRoomsWithBookingData(
  rooms: RoomAvailability[],
  bookingMap: Map<string, string | null>,
): RoomAvailability[] {
  return rooms.map((room) => ({
    ...room,
    assignments: room.assignments?.map((assignment) => enrichAssignment(assignment, bookingMap)),
  })) as RoomAvailability[];
}

function collectAssignedPilgrimIds(rooms: RoomAvailability[]): Set<string> {
  const assignedIds = new Set<string>();
  rooms.forEach((room) => {
    room.assignments?.forEach((assignment) => {
      assignedIds.add(assignment.pilgrim_id);
    });
  });
  return assignedIds;
}

export function resolveSelectedRoomAfterReload(
  enrichedRooms: RoomAvailability[],
  selectedRoom: RoomAvailability | null,
): RoomAvailability | null {
  if (enrichedRooms.length > 0 && !selectedRoom) {
    return enrichedRooms[0];
  }
  if (selectedRoom) {
    return enrichedRooms.find((room) => room.id === selectedRoom.id) ?? selectedRoom;
  }
  return null;
}

interface RoomTypeTally {
  count: number;
  places: number;
}

/** Rooms are the source of truth here: places mirror their `max_occupancy`. */
function tallyRoomTypes(rooms: RoomAvailability[]): Map<string, RoomTypeTally> {
  const tallies = new Map<string, RoomTypeTally>();
  rooms.forEach((room) => {
    const current = tallies.get(room.room_type);
    tallies.set(room.room_type, {
      count: (current?.count ?? 0) + 1,
      places: Math.max(current?.places ?? 0, room.max_occupancy),
    });
  });
  return tallies;
}

function buildRoomTypeCountRecords(
  accommodationId: string,
  tallies: Map<string, RoomTypeTally>,
): Array<{
  accommodation_id: string;
  room_type: string;
  count: number;
  places: number;
  remarks: string;
}> {
  return Array.from(tallies.entries()).map(([type, tally]) => ({
    accommodation_id: accommodationId,
    room_type: type,
    count: tally.count,
    places: tally.places,
    remarks: '',
  }));
}

export function isBedUser(pilgrim: Pilgrim | undefined): boolean {
  return Boolean(pilgrim?.room_type_booked);
}

function countBedUsers(room: RoomAvailability): number {
  return (room.assignments ?? []).filter((assignment) => isBedUser(assignment.pilgrim)).length;
}

export function isRoomFull(room: RoomAvailability, pilgrim: Pilgrim): boolean {
  if (!isBedUser(pilgrim)) {
    return false;
  }
  return countBedUsers(room) >= room.max_occupancy;
}

/** `bedlessPersonTypeName` names the type a bedless pilgrim booked, e.g. "Baby". */
export function resolveOccupancyButtonTitle(
  selectedRoom: RoomAvailability | null,
  pilgrim: Pilgrim,
  bedlessPersonTypeName: string,
): string {
  if (!selectedRoom) {
    return 'Selecteer eerst een kamer';
  }
  if (!isBedUser(pilgrim)) {
    return `${bedlessPersonTypeName} toevoegen aan kamer`;
  }
  return isRoomFull(selectedRoom, pilgrim) ? 'Kamer is vol' : 'Pelgrim toevoegen aan kamer';
}

export function buildUserName(user: User | null): string {
  if (user?.first_name && user?.last_name) {
    return `${user.first_name} ${user.last_name}`;
  }
  return 'organizer';
}

// ─── Async Operations ────────────────────────────────────────────────────────

async function removeAllAssignmentsFromRoom(
  room: RoomAvailability,
  userName: string,
): Promise<void> {
  if (!room.assignments || room.assignments.length === 0) {
    return;
  }
  const reason = `Kamer verwijderd door ${userName}`;
  for (const assignment of room.assignments) {
    await roomAssignmentService.removePilgrimWithReason(assignment.id, reason);
  }
}

async function syncRoomTypeCounts(accommodationId: string): Promise<void> {
  const currentRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
  const roomTypeCounts = tallyRoomTypes(currentRooms);

  const { error: deleteError } = await supabase
    .from('room_type_counts')
    .delete()
    .eq('accommodation_id', accommodationId);

  if (deleteError) {
    throw new Error(`Database error: ${deleteError.message}`);
  }

  const newCounts = buildRoomTypeCountRecords(accommodationId, roomTypeCounts);
  if (newCounts.length === 0) {
    return;
  }

  const { error: insertError } = await supabase.from('room_type_counts').insert(newCounts).select();

  if (insertError) {
    throw new Error(`Database error: ${insertError.message}`);
  }
}

async function syncRoomTypeCountsWithFallback(accommodationId: string): Promise<void> {
  try {
    await syncRoomTypeCounts(accommodationId);
  } catch {
    const currentRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
    const roomTypeCounts = tallyRoomTypes(currentRooms);
    const fallbackCounts = Array.from(roomTypeCounts.entries()).map(([type, tally]) => ({
      room_type: type,
      count: tally.count,
      places: tally.places,
      remarks: '',
    }));
    if (fallbackCounts.length > 0) {
      await roomTypeCountsService.upsert(accommodationId, fallbackCounts);
    }
  }
}

async function fetchEnrichedRooms(
  accommodationId: string,
  tripId: string,
): Promise<RoomAvailability[]> {
  const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
  const { data: bookings } = await supabase
    .from('trip_pilgrims')
    .select('pilgrim_id, room_type_booked')
    .eq('trip_id', tripId);
  const bookingMap = buildBookingMap(bookings as TripBookingRow[] | null);
  return enrichRoomsWithBookingData(rooms, bookingMap);
}

// ─── Public Interface ────────────────────────────────────────────────────────

export interface EditRoomAssignmentState {
  user: User | null;
  trip: TripWithDetails | null;
  accommodation: TripAccommodation | null;
  roomAvailability: RoomAvailability[];
  unassignedPilgrims: Pilgrim[];
  selectedRoom: RoomAvailability | null;
  loading: boolean;
  error: string | null;
  saving: boolean;
  editingRoomName: boolean;
  newRoomName: string;
  searchQuery: string;
  showDeleteRoomModal: boolean;
}

export interface EditRoomAssignmentHandlers {
  handleRoomSelect: (room: RoomAvailability) => void;
  handleEditRoomName: () => void;
  handleSaveRoomName: () => Promise<void>;
  handleCancelEditRoomName: () => void;
  handleDeleteRoom: () => void;
  confirmDeleteRoom: () => Promise<void>;
  handleRemovePilgrim: (assignmentId: string, pilgrimId: string) => Promise<void>;
  handleAddPilgrim: (pilgrimId: string) => Promise<void>;
  setSearchQuery: (query: string) => void;
  setNewRoomName: (name: string) => void;
  setShowDeleteRoomModal: (show: boolean) => void;
  navigateBack: () => void;
}

// ─── Sub-hooks ───────────────────────────────────────────────────────────────

function useAuthUser(): User | null {
  const { data: user } = useCurrentUser();
  useDashboardGuard();
  return user ?? null;
}

interface TripLoaderParams {
  tripId: string;
  accommodationId: string;
  router: ReturnType<typeof useRouter>;
  onError: (msg: string) => void;
}

interface TripLoaderResult {
  trip: TripWithDetails | null;
  accommodation: TripAccommodation | null;
}

function useTripLoader({
  tripId,
  accommodationId,
  router,
  onError,
}: TripLoaderParams): TripLoaderResult {
  const { data: tripData, error } = useTripDetails(tripId);
  const trip = tripData ?? null;
  const isArchivedTrip = trip?.status === 'archived';

  useEffect(() => {
    if (error) {
      onError('Fout bij het laden van reisgegevens');
    }
  }, [error, onError]);

  useEffect(() => {
    if (!isArchivedTrip) {
      return;
    }
    onError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
    const timer = setTimeout(() => {
      router.push(`/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}`);
    }, 2000);
    return () => clearTimeout(timer);
  }, [isArchivedTrip, tripId, accommodationId, router, onError]);

  const accommodation = useMemo<TripAccommodation | null>(() => {
    if (!trip || isArchivedTrip) {
      return null;
    }
    return trip.accommodations.find((acc) => acc.id === accommodationId) ?? null;
  }, [trip, isArchivedTrip, accommodationId]);

  return { trip, accommodation };
}

interface RoomDataLoaderResult {
  roomAvailability: RoomAvailability[];
  setRoomAvailability: Dispatch<SetStateAction<RoomAvailability[]>>;
  unassignedPilgrims: Pilgrim[];
  setUnassignedPilgrims: Dispatch<SetStateAction<Pilgrim[]>>;
  selectedRoom: RoomAvailability | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomAvailability | null>>;
  loading: boolean;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
}

interface RoomDataLoaderParams {
  accommodationId: string;
  tripId: string;
  trip: TripWithDetails | null;
  onError: (msg: string) => void;
}

interface RoomStateUpdaters {
  setRoomAvailability: Dispatch<SetStateAction<RoomAvailability[]>>;
  setUnassignedPilgrims: Dispatch<SetStateAction<Pilgrim[]>>;
  setSelectedRoom: Dispatch<SetStateAction<RoomAvailability | null>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
}

interface FetchRoomStateParams {
  accommodationId: string;
  tripId: string;
  pilgrims: Pilgrim[];
  showLoader: boolean;
  updaters: RoomStateUpdaters;
  onError: (msg: string) => void;
}

async function fetchAndUpdateRoomState({
  accommodationId,
  tripId,
  pilgrims,
  showLoader,
  updaters,
  onError,
}: FetchRoomStateParams): Promise<void> {
  try {
    if (showLoader) {
      updaters.setLoading(true);
    }
    const enrichedRooms = await fetchEnrichedRooms(accommodationId, tripId);
    updaters.setRoomAvailability(enrichedRooms);
    const assignedIds = collectAssignedPilgrimIds(enrichedRooms);
    updaters.setUnassignedPilgrims(pilgrims.filter((pilgrim) => !assignedIds.has(pilgrim.id)));
    updaters.setSelectedRoom((prev) => resolveSelectedRoomAfterReload(enrichedRooms, prev));
  } catch {
    if (showLoader) {
      onError('Fout bij het laden van kamergegevens');
    }
  } finally {
    if (showLoader) {
      updaters.setLoading(false);
    }
  }
}

function useRoomDataLoader({
  accommodationId,
  tripId,
  trip,
  onError,
}: RoomDataLoaderParams): RoomDataLoaderResult {
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailability[]>([]);
  const [unassignedPilgrims, setUnassignedPilgrims] = useState<Pilgrim[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomAvailability | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRoomData = useCallback(
    async (showLoader: boolean = true) => {
      const updaters = { setRoomAvailability, setUnassignedPilgrims, setSelectedRoom, setLoading };
      await fetchAndUpdateRoomState({
        accommodationId,
        tripId,
        pilgrims: trip?.pilgrims ?? [],
        showLoader,
        updaters,
        onError,
      });
    },
    [accommodationId, tripId, trip?.pilgrims, onError],
  );

  useEffect(() => {
    if (trip) {
      loadRoomData();
    }
  }, [trip, loadRoomData]);

  return {
    roomAvailability,
    setRoomAvailability,
    unassignedPilgrims,
    setUnassignedPilgrims,
    selectedRoom,
    setSelectedRoom,
    loading,
    loadRoomData,
  };
}

interface RoomNameHandlerDeps {
  trip: TripWithDetails | null;
  selectedRoom: RoomAvailability | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomAvailability | null>>;
  accommodationId: string;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
  invalidateRoomCaches: () => void;
}

interface SaveRoomNameParams {
  selectedRoom: RoomAvailability;
  newRoomName: string;
  accommodationId: string;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: (msg: string) => void;
  setSelectedRoom: Dispatch<SetStateAction<RoomAvailability | null>>;
  setEditingRoomName: Dispatch<SetStateAction<boolean>>;
  setNewRoomName: Dispatch<SetStateAction<string>>;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
  invalidateRoomCaches: () => void;
}

async function persistRoomNameUpdate({
  selectedRoom,
  newRoomName,
  accommodationId,
  setSaving,
  setError,
  setSelectedRoom,
  setEditingRoomName,
  setNewRoomName,
  loadRoomData,
  invalidateRoomCaches,
}: SaveRoomNameParams): Promise<void> {
  try {
    setSaving(true);
    await roomAvailabilityService.update(selectedRoom.id, { room_number: newRoomName.trim() });
    invalidateRoomCaches();
    await loadRoomData();
    const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
    const updated = updatedRooms.find((room) => room.id === selectedRoom.id);
    if (updated) {
      setSelectedRoom(updated);
    }
    setEditingRoomName(false);
    setNewRoomName('');
  } catch {
    setError('Fout bij het bijwerken van kamernaam');
  } finally {
    setSaving(false);
  }
}

interface RoomNameHandlerResult {
  editingRoomName: boolean;
  newRoomName: string;
  setEditingRoomName: Dispatch<SetStateAction<boolean>>;
  setNewRoomName: Dispatch<SetStateAction<string>>;
  handleRoomSelect: (room: RoomAvailability) => void;
  handleEditRoomName: () => void;
  handleSaveRoomName: () => Promise<void>;
  handleCancelEditRoomName: () => void;
}

interface SaveRoomNameContext {
  deps: RoomNameHandlerDeps;
  selectedRoom: RoomAvailability | null;
  newRoomName: string;
  setEditingRoomName: Dispatch<SetStateAction<boolean>>;
  setNewRoomName: Dispatch<SetStateAction<string>>;
}

async function saveRoomNameWhenValid({
  deps,
  selectedRoom,
  newRoomName,
  setEditingRoomName,
  setNewRoomName,
}: SaveRoomNameContext): Promise<void> {
  if (!selectedRoom || !newRoomName.trim()) {
    return;
  }
  if (deps.trip?.status === 'archived') {
    deps.setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
    return;
  }
  await persistRoomNameUpdate({
    selectedRoom,
    newRoomName,
    accommodationId: deps.accommodationId,
    setSaving: deps.setSaving,
    setError: deps.setError,
    setSelectedRoom: deps.setSelectedRoom,
    setEditingRoomName,
    setNewRoomName,
    loadRoomData: deps.loadRoomData,
    invalidateRoomCaches: deps.invalidateRoomCaches,
  });
}

function useRoomNameHandlers(deps: RoomNameHandlerDeps): RoomNameHandlerResult {
  const { setSelectedRoom } = deps;
  const [editingRoomName, setEditingRoomName] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');

  const handleRoomSelect = useCallback(
    (room: RoomAvailability) => {
      setSelectedRoom(room);
      setEditingRoomName(false);
      setNewRoomName('');
    },
    [setSelectedRoom],
  );

  const handleEditRoomName = useCallback(() => {
    setSelectedRoom((prev) => {
      if (prev) {
        setNewRoomName(prev.room_number);
        setEditingRoomName(true);
      }
      return prev;
    });
  }, [setSelectedRoom]);

  const handleSaveRoomName = useCallback(async () => {
    await saveRoomNameWhenValid({
      deps,
      selectedRoom: deps.selectedRoom,
      newRoomName,
      setEditingRoomName,
      setNewRoomName,
    });
  }, [deps, newRoomName]);

  const handleCancelEditRoomName = useCallback(() => {
    setEditingRoomName(false);
    setNewRoomName('');
  }, []);

  return {
    editingRoomName,
    newRoomName,
    setEditingRoomName,
    setNewRoomName,
    handleRoomSelect,
    handleEditRoomName,
    handleSaveRoomName,
    handleCancelEditRoomName,
  };
}

interface DeleteRoomHandlerDeps {
  trip: TripWithDetails | null;
  selectedRoom: RoomAvailability | null;
  setSelectedRoom: Dispatch<SetStateAction<RoomAvailability | null>>;
  user: User | null;
  accommodationId: string;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: (msg: string) => void;
  loadRoomData: (showLoader?: boolean) => Promise<void>;
  setEditingRoomName: Dispatch<SetStateAction<boolean>>;
  setNewRoomName: Dispatch<SetStateAction<string>>;
  setShowDeleteRoomModal: Dispatch<SetStateAction<boolean>>;
  invalidateRoomCaches: () => void;
}

async function executeRoomDeletion(
  deps: DeleteRoomHandlerDeps,
  selectedRoom: RoomAvailability,
): Promise<void> {
  const {
    user,
    accommodationId,
    setSaving,
    setError,
    loadRoomData,
    setEditingRoomName,
    setNewRoomName,
    setSelectedRoom,
    setShowDeleteRoomModal,
    invalidateRoomCaches,
  } = deps;
  try {
    setSaving(true);
    await removeAllAssignmentsFromRoom(selectedRoom, buildUserName(user));
    await roomAvailabilityService.delete(selectedRoom.id);
    await loadRoomData();
    // syncRoomTypeCounts is raw-supabase orchestration with no matching hook;
    // invalidate the shared room/occupancy caches so the read-only view page
    // (which reads via useRooms/useTrips hooks) reflects the deletion.
    await syncRoomTypeCountsWithFallback(accommodationId);
    invalidateRoomCaches();
    setEditingRoomName(false);
    setNewRoomName('');
    const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
    setSelectedRoom(updatedRooms.length > 0 ? updatedRooms[0] : null);
    setShowDeleteRoomModal(false);
  } catch {
    setError('Fout bij het verwijderen van de kamer');
  } finally {
    setSaving(false);
  }
}

function useConfirmDeleteRoom(deps: DeleteRoomHandlerDeps) {
  const { trip, selectedRoom, setError } = deps;

  return useCallback(async () => {
    if (!selectedRoom) {
      return;
    }
    if (trip?.status === 'archived') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    await executeRoomDeletion(deps, selectedRoom);
  }, [deps, selectedRoom, trip?.status, setError]);
}

// ─── Assembled Output Builders ───────────────────────────────────────────────

interface AssembledStateParams {
  user: User | null;
  trip: TripWithDetails | null;
  accommodation: TripAccommodation | null;
  roomAvailability: RoomAvailability[];
  unassignedPilgrims: Pilgrim[];
  selectedRoom: RoomAvailability | null;
  loading: boolean;
  error: string | null;
  saving: boolean;
  editingRoomName: boolean;
  newRoomName: string;
  searchQuery: string;
  showDeleteRoomModal: boolean;
}

function buildRoomAssignmentState(params: AssembledStateParams): EditRoomAssignmentState {
  return { ...params };
}

interface AssembledHandlersParams {
  roomNameResult: RoomNameHandlerResult;
  confirmDeleteRoom: () => Promise<void>;
  handleRemovePilgrim: (assignmentId: string, pilgrimId: string) => Promise<void>;
  handleAddPilgrim: (pilgrimId: string) => Promise<void>;
  handleDeleteRoom: () => void;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  setNewRoomName: Dispatch<SetStateAction<string>>;
  setShowDeleteRoomModal: Dispatch<SetStateAction<boolean>>;
  navigateBack: () => void;
}

function buildRoomAssignmentHandlers(params: AssembledHandlersParams): EditRoomAssignmentHandlers {
  const { roomNameResult, confirmDeleteRoom, handleRemovePilgrim, handleAddPilgrim } = params;
  return {
    handleRoomSelect: roomNameResult.handleRoomSelect,
    handleEditRoomName: roomNameResult.handleEditRoomName,
    handleSaveRoomName: roomNameResult.handleSaveRoomName,
    handleCancelEditRoomName: roomNameResult.handleCancelEditRoomName,
    handleDeleteRoom: params.handleDeleteRoom,
    confirmDeleteRoom,
    handleRemovePilgrim,
    handleAddPilgrim,
    setSearchQuery: params.setSearchQuery,
    setNewRoomName: params.setNewRoomName,
    setShowDeleteRoomModal: params.setShowDeleteRoomModal,
    navigateBack: params.navigateBack,
  };
}

// ─── Sub-hooks ───────────────────────────────────────────────────────────────

interface CoreDataDeps {
  tripId: string;
  accommodationId: string;
  router: ReturnType<typeof useRouter>;
  setSaving: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  invalidateRoomCaches: () => void;
}

function useCoreData(deps: CoreDataDeps) {
  const { tripId, accommodationId, router, setSaving, setError, invalidateRoomCaches } = deps;

  const { trip, accommodation } = useTripLoader({
    tripId,
    accommodationId,
    router,
    onError: setError,
  });
  const roomData = useRoomDataLoader({ accommodationId, tripId, trip, onError: setError });

  const roomNameDeps = useMemo(
    () => ({
      trip,
      selectedRoom: roomData.selectedRoom,
      setSelectedRoom: roomData.setSelectedRoom,
      accommodationId,
      setSaving,
      setError,
      loadRoomData: roomData.loadRoomData,
      invalidateRoomCaches,
    }),
    [
      trip,
      roomData.selectedRoom,
      roomData.setSelectedRoom,
      accommodationId,
      roomData.loadRoomData,
      setSaving,
      setError,
      invalidateRoomCaches,
    ],
  );
  const roomNameResult = useRoomNameHandlers(roomNameDeps);

  return { trip, accommodation, roomData, roomNameResult };
}

function usePilgrimHandlers(
  roomData: ReturnType<typeof useRoomDataLoader>,
  deps: {
    trip: ReturnType<typeof useTripLoader>['trip'];
    user: ReturnType<typeof useAuthUser>;
    invalidateRoomCaches: () => void;
  },
) {
  const { trip, user, invalidateRoomCaches } = deps;
  const pilgrimRead = useMemo(
    () => ({
      trip,
      roomAvailability: roomData.roomAvailability,
      unassignedPilgrims: roomData.unassignedPilgrims,
      selectedRoom: roomData.selectedRoom,
      user,
    }),
    [trip, roomData.roomAvailability, roomData.unassignedPilgrims, roomData.selectedRoom, user],
  );
  const pilgrimActions = useMemo(
    () => ({
      setRoomAvailability: roomData.setRoomAvailability,
      setUnassignedPilgrims: roomData.setUnassignedPilgrims,
      setSelectedRoom: roomData.setSelectedRoom,
      setError: () => {},
      setSaving: () => {},
      loadRoomData: roomData.loadRoomData,
      invalidateRoomCaches,
    }),
    [
      roomData.setRoomAvailability,
      roomData.setUnassignedPilgrims,
      roomData.setSelectedRoom,
      roomData.loadRoomData,
      invalidateRoomCaches,
    ],
  );
  return usePilgrimAssignment(pilgrimRead, pilgrimActions);
}

// ─── Hook ────────────────────────────────────────────────────────────────────

function useDeleteRoom(
  roomData: ReturnType<typeof useRoomDataLoader>,
  roomNameResult: ReturnType<typeof useRoomNameHandlers>,
  deps: {
    trip: ReturnType<typeof useTripLoader>['trip'];
    user: ReturnType<typeof useAuthUser>;
    accommodationId: string;
    setSaving: Dispatch<SetStateAction<boolean>>;
    setError: Dispatch<SetStateAction<string | null>>;
    invalidateRoomCaches: () => void;
  },
) {
  const [showDeleteRoomModal, setShowDeleteRoomModal] = useState(false);
  const confirmDeleteRoom = useConfirmDeleteRoom({
    trip: deps.trip,
    selectedRoom: roomData.selectedRoom,
    setSelectedRoom: roomData.setSelectedRoom,
    user: deps.user,
    accommodationId: deps.accommodationId,
    setSaving: deps.setSaving,
    setError: deps.setError,
    loadRoomData: roomData.loadRoomData,
    setEditingRoomName: roomNameResult.setEditingRoomName,
    setNewRoomName: roomNameResult.setNewRoomName,
    setShowDeleteRoomModal,
    invalidateRoomCaches: deps.invalidateRoomCaches,
  });
  const handleDeleteRoom = useCallback(() => {
    setShowDeleteRoomModal(true);
  }, []);
  return { showDeleteRoomModal, setShowDeleteRoomModal, confirmDeleteRoom, handleDeleteRoom };
}

interface AssembleResultParams {
  user: ReturnType<typeof useAuthUser>;
  trip: ReturnType<typeof useTripLoader>['trip'];
  accommodation: ReturnType<typeof useTripLoader>['accommodation'];
  roomData: ReturnType<typeof useRoomDataLoader>;
  roomNameResult: ReturnType<typeof useRoomNameHandlers>;
  deleteRoom: ReturnType<typeof useDeleteRoom>;
  pilgrimHandlers: ReturnType<typeof usePilgrimHandlers>;
  error: string | null;
  saving: boolean;
  searchQuery: string;
  setSearchQuery: Dispatch<SetStateAction<string>>;
  navigateBack: () => void;
}

function assembleResult(params: AssembleResultParams): {
  state: EditRoomAssignmentState;
  handlers: EditRoomAssignmentHandlers;
} {
  const { roomData, roomNameResult, deleteRoom, pilgrimHandlers } = params;
  const state = buildRoomAssignmentState({
    user: params.user,
    trip: params.trip,
    accommodation: params.accommodation,
    roomAvailability: roomData.roomAvailability,
    unassignedPilgrims: roomData.unassignedPilgrims,
    selectedRoom: roomData.selectedRoom,
    loading: roomData.loading,
    error: params.error,
    saving: params.saving,
    editingRoomName: roomNameResult.editingRoomName,
    newRoomName: roomNameResult.newRoomName,
    searchQuery: params.searchQuery,
    showDeleteRoomModal: deleteRoom.showDeleteRoomModal,
  });
  const handlers = buildRoomAssignmentHandlers({
    roomNameResult,
    confirmDeleteRoom: deleteRoom.confirmDeleteRoom,
    handleRemovePilgrim: pilgrimHandlers.handleRemovePilgrim,
    handleAddPilgrim: pilgrimHandlers.handleAddPilgrim,
    handleDeleteRoom: deleteRoom.handleDeleteRoom,
    setSearchQuery: params.setSearchQuery,
    setNewRoomName: roomNameResult.setNewRoomName,
    setShowDeleteRoomModal: deleteRoom.setShowDeleteRoomModal,
    navigateBack: params.navigateBack,
  });
  return { state, handlers };
}

// The room read/write flow keeps its optimistic local state (README forbids
// replacing it with query-cache patches); invalidate the shared room and
// occupancy caches after each write so the read-only view page refreshes.
function useInvalidateRoomCaches(accommodationId: string, tripId: string): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.rooms.byAccommodation(accommodationId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.trips.occupancy(tripId) });
  }, [queryClient, accommodationId, tripId]);
}

export function useEditRoomAssignment(): {
  state: EditRoomAssignmentState;
  handlers: EditRoomAssignmentHandlers;
} {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = params.accommodationId as string;

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const invalidateRoomCaches = useInvalidateRoomCaches(accommodationId, tripId);

  const user = useAuthUser();
  const { trip, accommodation, roomData, roomNameResult } = useCoreData({
    tripId,
    accommodationId,
    router,
    setSaving,
    setError,
    invalidateRoomCaches,
  });

  const deleteRoom = useDeleteRoom(roomData, roomNameResult, {
    trip,
    user,
    accommodationId,
    setSaving,
    setError,
    invalidateRoomCaches,
  });
  const pilgrimHandlers = usePilgrimHandlers(roomData, { trip, user, invalidateRoomCaches });
  const navigateBack = useCallback(() => {
    router.back();
  }, [router]);

  return assembleResult({
    user,
    trip,
    accommodation,
    roomData,
    roomNameResult,
    deleteRoom,
    pilgrimHandlers,
    error,
    saving,
    searchQuery,
    setSearchQuery,
    navigateBack,
  });
}
