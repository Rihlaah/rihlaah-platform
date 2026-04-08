'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import {
  roomAssignmentService,
  roomAvailabilityService,
  roomTypeCountsService,
  tripService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';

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

function countRoomTypeOccurrences(rooms: RoomAvailability[]): Map<string, number> {
  const counts = new Map<string, number>();
  rooms.forEach((room) => {
    counts.set(room.room_type, (counts.get(room.room_type) ?? 0) + 1);
  });
  return counts;
}

function buildRoomTypeCountRecords(
  accommodationId: string,
  counts: Map<string, number>,
): Array<{ accommodation_id: string; room_type: string; count: number; remarks: string }> {
  return Array.from(counts.entries()).map(([type, count]) => ({
    accommodation_id: accommodationId,
    room_type: type,
    count,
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

export function resolveOccupancyButtonTitle(
  selectedRoom: RoomAvailability | null,
  pilgrim: Pilgrim,
): string {
  if (!selectedRoom) {
    return 'Selecteer eerst een kamer';
  }
  if (!isBedUser(pilgrim)) {
    return 'Baby toevoegen aan kamer';
  }
  return isRoomFull(selectedRoom, pilgrim) ? 'Kamer is vol' : 'Pelgrim toevoegen aan kamer';
}

export function buildUserName(user: User | null): string {
  if (user?.voornaam && user?.achternaam) {
    return `${user.voornaam} ${user.achternaam}`;
  }
  return 'organisator';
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
  const roomTypeCounts = countRoomTypeOccurrences(currentRooms);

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
  } catch (err: unknown) {
    console.error('Error updating room type counts, trying fallback:', err);
    const currentRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
    const roomTypeCounts = countRoomTypeOccurrences(currentRooms);
    const fallbackCounts = Array.from(roomTypeCounts.entries()).map(([type, count]) => ({
      room_type: type,
      count,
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

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useEditRoomAssignment(): {
  state: EditRoomAssignmentState;
  handlers: EditRoomAssignmentHandlers;
} {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = params.accommodationId as string;

  const [user, setUser] = useState<User | null>(null);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [accommodation, setAccommodation] = useState<TripAccommodation | null>(null);
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailability[]>([]);
  const [unassignedPilgrims, setUnassignedPilgrims] = useState<Pilgrim[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingRoomName, setEditingRoomName] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDeleteRoomModal, setShowDeleteRoomModal] = useState(false);

  useEffect(() => {
    const resolveUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        const userData = await userService.getById(authUser.id);
        if (!userData) {
          router.push('/login');
          return;
        }
        setUser(userData);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };
    resolveUser();
  }, [router]);

  const loadRoomData = useCallback(
    async (showLoader: boolean = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        }
        const enrichedRooms = await fetchEnrichedRooms(accommodationId, tripId);
        setRoomAvailability(enrichedRooms);
        const assignedIds = collectAssignedPilgrimIds(enrichedRooms);
        setUnassignedPilgrims(
          (trip?.pilgrims ?? []).filter((pilgrim) => !assignedIds.has(pilgrim.id)),
        );
        setSelectedRoom((prev) => resolveSelectedRoomAfterReload(enrichedRooms, prev));
      } catch (err: unknown) {
        console.error('Error loading room data:', err);
        if (showLoader) {
          setError('Fout bij het laden van kamergegevens');
        }
      } finally {
        if (showLoader) {
          setLoading(false);
        }
      }
    },
    [accommodationId, tripId, trip?.pilgrims],
  );

  const loadTrip = useCallback(async () => {
    try {
      const tripData = await tripService.getWithDetails(tripId);
      setTrip(tripData);
      if (tripData.status === 'gearchiveerd') {
        setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
        setTimeout(() => {
          router.push(`/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}`);
        }, 2000);
        return;
      }
      setAccommodation(tripData.accommodations.find((acc) => acc.id === accommodationId) ?? null);
    } catch (err: unknown) {
      console.error('Error loading trip:', err);
      setError('Fout bij het laden van reisgegevens');
    }
  }, [tripId, accommodationId, router]);

  useEffect(() => {
    if (user && tripId) {
      loadTrip();
    }
  }, [user, tripId, loadTrip]);

  useEffect(() => {
    if (trip) {
      loadRoomData();
    }
  }, [trip, loadRoomData]);

  const handleRoomSelect = useCallback((room: RoomAvailability) => {
    setSelectedRoom(room);
    setEditingRoomName(false);
    setNewRoomName('');
  }, []);

  const handleEditRoomName = useCallback(() => {
    setSelectedRoom((prev) => {
      if (prev) {
        setNewRoomName(prev.room_number);
        setEditingRoomName(true);
      }
      return prev;
    });
  }, []);

  const handleSaveRoomName = useCallback(async () => {
    if (!selectedRoom || !newRoomName.trim()) {
      return;
    }
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    try {
      setSaving(true);
      await roomAvailabilityService.update(selectedRoom.id, { room_number: newRoomName.trim() });
      await loadRoomData();
      const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
      const updated = updatedRooms.find((room) => room.id === selectedRoom.id);
      if (updated) {
        setSelectedRoom(updated);
      }
      setEditingRoomName(false);
      setNewRoomName('');
    } catch (err: unknown) {
      console.error('Error updating room name:', err);
      setError('Fout bij het bijwerken van kamernaam');
    } finally {
      setSaving(false);
    }
  }, [selectedRoom, newRoomName, trip?.status, loadRoomData, accommodationId]);

  const handleCancelEditRoomName = useCallback(() => {
    setEditingRoomName(false);
    setNewRoomName('');
  }, []);

  const confirmDeleteRoom = useCallback(async () => {
    if (!selectedRoom) {
      return;
    }
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    try {
      setSaving(true);
      await removeAllAssignmentsFromRoom(selectedRoom, buildUserName(user));
      await roomAvailabilityService.delete(selectedRoom.id);
      await loadRoomData();
      await syncRoomTypeCountsWithFallback(accommodationId);
      setEditingRoomName(false);
      setNewRoomName('');
      const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
      setSelectedRoom(updatedRooms.length > 0 ? updatedRooms[0] : null);
      setShowDeleteRoomModal(false);
    } catch (err: unknown) {
      console.error('Error deleting room:', err);
      setError('Fout bij het verwijderen van de kamer');
    } finally {
      setSaving(false);
    }
  }, [selectedRoom, trip?.status, user, loadRoomData, accommodationId]);

  const pilgrimAssignmentRead = useMemo(
    () => ({
      trip,
      roomAvailability,
      unassignedPilgrims,
      selectedRoom,
      user,
    }),
    [trip, roomAvailability, unassignedPilgrims, selectedRoom, user],
  );

  const pilgrimAssignmentActions = useMemo(
    () => ({
      setRoomAvailability,
      setUnassignedPilgrims,
      setSelectedRoom,
      setError: (msg: string) => {
        setError(msg);
      },
      setSaving,
      loadRoomData,
    }),
    [loadRoomData],
  );

  const { handleRemovePilgrim, handleAddPilgrim } = usePilgrimAssignment(
    pilgrimAssignmentRead,
    pilgrimAssignmentActions,
  );

  const state: EditRoomAssignmentState = {
    user,
    trip,
    accommodation,
    roomAvailability,
    unassignedPilgrims,
    selectedRoom,
    loading,
    error,
    saving,
    editingRoomName,
    newRoomName,
    searchQuery,
    showDeleteRoomModal,
  };

  const handlers: EditRoomAssignmentHandlers = {
    handleRoomSelect,
    handleEditRoomName,
    handleSaveRoomName,
    handleCancelEditRoomName,
    handleDeleteRoom: useCallback(() => {
      setShowDeleteRoomModal(true);
    }, []),
    confirmDeleteRoom,
    handleRemovePilgrim,
    handleAddPilgrim,
    setSearchQuery,
    setNewRoomName,
    setShowDeleteRoomModal,
    navigateBack: useCallback(() => {
      router.back();
    }, [router]),
  };

  return { state, handlers };
}
