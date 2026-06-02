'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import {
  roomAssignmentService,
  roomAvailabilityService,
  roomCopyService,
  roomTypeCountsService,
  tripService,
  unassignedPilgrimReasonsService,
  userService,
} from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

import type {
  Pilgrim,
  RoomAvailability,
  RoomTypeCount,
  TripAccommodation,
  TripWithDetails,
  User,
} from '@/lib/types';

export interface PendingRoomChanges {
  needsConfirmation: true;
  affectedRooms: Array<{ room_number: string; room_type: string; assignments?: unknown[] }>;
  totalAffectedPilgrims: number;
  changes: unknown;
  roomTypeCounts: unknown[];
}

export interface UnassignedPilgrimWithReason {
  pilgrim: Pilgrim;
  reason: string;
}

export interface ManualRemovalEntry {
  pilgrimId: string;
  reason: string;
}

export interface AccommodationOption {
  id: string;
  city: string;
  hotel_name: string;
  roomTypeCounts: number;
}

interface PilgrimReasonRecord {
  pilgrim_id: string;
  reason: string;
  pilgrim?: Pilgrim;
}

export interface RoomAvailabilityResult {
  unassigned: Pilgrim[];
  manualRemovalLog: ManualRemovalEntry[];
  enrichedData: RoomAvailability[];
}

export type RoomTypeEntry = { type: string; quantity: string; remarks: string };

const DEFAULT_ROOM_TYPES: RoomTypeEntry[] = [
  { type: '2-persoons', quantity: '', remarks: '' },
  { type: '3-persoons', quantity: '', remarks: '' },
  { type: '4-persoons', quantity: '', remarks: '' },
];

function resolveErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function buildRoomTypesFromCounts(counts: RoomTypeCount[]): RoomTypeEntry[] {
  const mapped = counts.map((rtc) => ({
    type: rtc.room_type,
    quantity: rtc.count.toString(),
    remarks: rtc.remarks || '',
  }));
  if (mapped.length === 0) {
    mapped.push({ type: '', quantity: '', remarks: '' });
  }
  return mapped;
}

interface BuildCombinedReasonsParams {
  unassigned: Pilgrim[];
  persistentReasons: PilgrimReasonRecord[];
  manualRemovalLog: ManualRemovalEntry[];
  hasExistingAssignments: boolean;
}

function buildCombinedReasons({
  unassigned,
  persistentReasons,
  manualRemovalLog,
  hasExistingAssignments,
}: BuildCombinedReasonsParams): UnassignedPilgrimWithReason[] {
  const combinedReasons: UnassignedPilgrimWithReason[] = [];

  for (const pr of persistentReasons) {
    if (pr.pilgrim) {
      combinedReasons.push({ pilgrim: pr.pilgrim, reason: pr.reason });
    }
  }

  for (const pilgrim of unassigned) {
    const hasPersistentReason = persistentReasons.some((pr) => pr.pilgrim_id === pilgrim.id);
    if (hasPersistentReason) {
      continue;
    }
    const manualRemoval = manualRemovalLog.find(
      (entry) =>
        entry.pilgrimId === pilgrim.id &&
        (entry.reason.includes('Handmatig uit kamer verwijderd') ||
          entry.reason.includes('Kamer verwijderd')),
    );

    if (manualRemoval) {
      combinedReasons.push({ pilgrim, reason: manualRemoval.reason });
    } else if (hasExistingAssignments) {
      combinedReasons.push({ pilgrim, reason: 'Niet toegewezen' });
    }
  }

  return combinedReasons;
}

function enrichRoomWithBookings(
  room: RoomAvailability,
  bookingMap: Map<string, string | null>,
): RoomAvailability {
  return {
    ...room,
    assignments: room.assignments?.map((assignment) => {
      const pilgrimId = assignment.pilgrim?.id;
      const roomTypeBooked = pilgrimId ? (bookingMap.get(pilgrimId) ?? null) : null;
      if (pilgrimId && !bookingMap.has(pilgrimId)) {
        console.warn(`Pilgrim ${pilgrimId} not found in booking map`);
      }
      return {
        ...assignment,
        pilgrim: assignment.pilgrim
          ? { ...assignment.pilgrim, room_type_booked: roomTypeBooked }
          : assignment.pilgrim,
      };
    }),
  } as RoomAvailability;
}

async function fetchEnrichedRoomData(
  accommodationId: string,
  tripId: string,
): Promise<RoomAvailability[]> {
  // Perf: the room availability fetch (keyed by accommodationId) and the
  // trip_pilgrims booking fetch (keyed by tripId) are independent. Run them
  // concurrently so the kamerindeling tab paints after the slower of the two
  // instead of their sum.
  const [rooms, bookingsResult] = await Promise.all([
    roomAvailabilityService.getByAccommodationId(accommodationId),
    supabase.from('trip_pilgrims').select('pilgrim_id, room_type_booked').eq('trip_id', tripId),
  ]);

  const { data: bookings, error: bookingsError } = bookingsResult;
  if (bookingsError) {
    console.error('Error loading bookings:', bookingsError);
  }

  const bookingMap = new Map<string, string | null>(
    bookings?.map((booking) => [booking.pilgrim_id, booking.room_type_booked]) ?? [],
  );

  return rooms.map((room) => enrichRoomWithBookings(room, bookingMap));
}

interface LoadRoomAvailabilityDataParams {
  accommodationId: string;
  tripId: string;
  tripPilgrims: Pilgrim[];
  onRoomAvailabilityLoaded: (data: RoomAvailability[]) => void;
  onUnassignedLoaded: (data: Pilgrim[]) => void;
}

async function loadRoomAvailabilityData({
  accommodationId,
  tripId,
  tripPilgrims,
  onRoomAvailabilityLoaded,
  onUnassignedLoaded,
}: LoadRoomAvailabilityDataParams): Promise<RoomAvailabilityResult> {
  const enrichedData = await fetchEnrichedRoomData(accommodationId, tripId);
  onRoomAvailabilityLoaded(enrichedData);

  const assignedPilgrimIds = new Set<string>();
  enrichedData.forEach((room) => {
    room.assignments?.forEach((assignment) => {
      assignedPilgrimIds.add(assignment.pilgrim_id);
    });
  });

  const unassigned = tripPilgrims.filter((pilgrim) => !assignedPilgrimIds.has(pilgrim.id));
  onUnassignedLoaded(unassigned);

  const manualRemovalLog: ManualRemovalEntry[] =
    typeof window !== 'undefined'
      ? (JSON.parse(sessionStorage.getItem('roomRemovalLog') || '[]') as ManualRemovalEntry[])
      : [];

  return { unassigned, manualRemovalLog, enrichedData };
}

async function loadAccommodationsWithRoomData(
  tripId: string,
  accommodationId: string,
): Promise<{ accommodations: unknown[]; hasData: boolean }> {
  try {
    const accommodations = await roomCopyService.getAccommodationsWithRoomData(
      tripId,
      accommodationId,
    );
    return { accommodations, hasData: accommodations.length > 0 };
  } catch (err: unknown) {
    console.error('Error checking accommodations with room data:', err);
    return { accommodations: [], hasData: false };
  }
}

export interface RoomManagementState {
  user: User | null;
  trip: TripWithDetails | null;
  accommodation: TripAccommodation | null;
  roomTypeCounts: RoomTypeCount[];
  loading: boolean;
  error: string | null;
  editingAvailability: boolean;
  showConfirmationModal: boolean;
  roomAvailability: RoomAvailability[];
  unassignedPilgrims: Pilgrim[];
  unassignedPilgrimsWithReasons: UnassignedPilgrimWithReason[];
  searchQuery: string;
  showRoomAssignmentButton: boolean;
  showRoomRemovalModal: boolean;
  pendingRoomChanges: PendingRoomChanges | null;
  isSavingAvailability: boolean;
  isAssigningRooms: boolean;
  isConfirmingRemoval: boolean;
  showCopyModal: boolean;
  showCopyConfirmationModal: boolean;
  availableAccommodations: AccommodationOption[];
  selectedSourceAccommodation: string;
  copying: boolean;
  hasAccommodationsWithRoomData: boolean;
  roomTypes: RoomTypeEntry[];
  tripId: string;
  accommodationId: string;
}

export interface RoomManagementHandlers {
  setSearchQuery: (value: string) => void;
  setSelectedSourceAccommodation: (value: string) => void;
  handleEditAvailability: () => void;
  handleSaveAvailability: () => Promise<void>;
  handleCancelAvailability: () => void;
  handleAddRoomType: () => void;
  handleRoomTypeChange: (
    index: number,
    field: 'type' | 'quantity' | 'remarks',
    value: string,
  ) => void;
  handleStartRoomAssignment: () => Promise<void>;
  handleCancelRoomAssignment: () => void;
  handleConfirmRoomRemoval: () => Promise<void>;
  handleCancelRoomRemoval: () => Promise<void>;
  handleShowCopyModal: () => Promise<void>;
  handleCopyRoomData: () => Promise<void>;
  handleConfirmCopy: () => void;
  handleCancelCopy: () => void;
  handleNavigateBack: () => void;
  handleNavigateToEdit: () => void;
}

// eslint-disable-next-line max-lines-per-function -- custom hook for page state management
export function useRoomManagement(): {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
} {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = params.accommodationId as string;

  const [user, setUser] = useState<User | null>(null);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [accommodation, setAccommodation] = useState<TripAccommodation | null>(null);
  const [roomTypeCounts, setRoomTypeCounts] = useState<RoomTypeCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingAvailability, setEditingAvailability] = useState(false);
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailability[]>([]);
  const [unassignedPilgrims, setUnassignedPilgrims] = useState<Pilgrim[]>([]);
  const [unassignedPilgrimsWithReasons, setUnassignedPilgrimsWithReasons] = useState<
    UnassignedPilgrimWithReason[]
  >([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRoomAssignmentButton, setShowRoomAssignmentButton] = useState(false);
  const [showRoomRemovalModal, setShowRoomRemovalModal] = useState(false);
  const [pendingRoomChanges, setPendingRoomChanges] = useState<PendingRoomChanges | null>(null);
  const [isSavingAvailability, setIsSavingAvailability] = useState(false);
  const [isAssigningRooms, setIsAssigningRooms] = useState(false);
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showCopyConfirmationModal, setShowCopyConfirmationModal] = useState(false);
  const [availableAccommodations, setAvailableAccommodations] = useState<AccommodationOption[]>([]);
  const [selectedSourceAccommodation, setSelectedSourceAccommodation] = useState<string>('');
  const [copying, setCopying] = useState(false);
  const [hasAccommodationsWithRoomData, setHasAccommodationsWithRoomData] = useState(false);
  const [roomTypes, setRoomTypes] = useState<RoomTypeEntry[]>(DEFAULT_ROOM_TYPES);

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
        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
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

  const loadRoomAvailability = useCallback(
    async (tripData?: TripWithDetails) => {
      try {
        const tripPilgrims = tripData?.pilgrims ?? trip?.pilgrims ?? [];
        return await loadRoomAvailabilityData({
          accommodationId,
          tripId,
          tripPilgrims,
          onRoomAvailabilityLoaded: setRoomAvailability,
          onUnassignedLoaded: setUnassignedPilgrims,
        });
      } catch (err: unknown) {
        console.error('Error loading room availability:', err);
        setError('Er is een fout opgetreden bij het laden van de kamerindeling');
        return { unassigned: [], manualRemovalLog: [], enrichedData: [] };
      }
    },
    [accommodationId, tripId, trip?.pilgrims],
  );

  const loadRoomTypeCounts = useCallback(async () => {
    try {
      const countsData = await roomTypeCountsService.getByAccommodationId(accommodationId);
      setRoomTypeCounts(countsData);
      setRoomTypes(buildRoomTypesFromCounts(countsData));
    } catch (err: unknown) {
      console.error('Error loading room type counts:', err);
      setError('Er is een fout opgetreden bij het laden van de kamerbeschikbaarheid');
    }
  }, [accommodationId]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const tripData = await tripService.getWithDetails(tripId);
      setTrip(tripData);

      const accommodationData = tripData.accommodations?.find((acc) => acc.id === accommodationId);
      if (!accommodationData) {
        setError('Accommodatie niet gevonden');
        return;
      }
      setAccommodation(accommodationData);

      const [accommodationsResult, roomTypeCountsData, roomData, persistentReasons] =
        await Promise.all([
          loadAccommodationsWithRoomData(tripId, accommodationId),
          roomTypeCountsService.getByAccommodationId(accommodationId),
          loadRoomAvailabilityData({
            accommodationId,
            tripId,
            tripPilgrims: tripData.pilgrims || [],
            onRoomAvailabilityLoaded: setRoomAvailability,
            onUnassignedLoaded: setUnassignedPilgrims,
          }),
          unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
        ]);

      setHasAccommodationsWithRoomData(accommodationsResult.hasData);
      setRoomTypeCounts(roomTypeCountsData);
      setRoomTypes(buildRoomTypesFromCounts(roomTypeCountsData));

      const hasExistingAssignments = roomData.enrichedData?.some(
        (room) => room.assignments && room.assignments.length > 0,
      );

      const combinedReasons = buildCombinedReasons({
        unassigned: roomData.unassigned,
        persistentReasons: persistentReasons as PilgrimReasonRecord[],
        manualRemovalLog: roomData.manualRemovalLog,
        hasExistingAssignments: hasExistingAssignments ?? false,
      });

      setUnassignedPilgrimsWithReasons(combinedReasons);
    } catch (err: unknown) {
      console.error('Error loading data:', err);
      setError('Er is een fout opgetreden bij het laden van de gegevens');
    } finally {
      setLoading(false);
    }
  }, [tripId, accommodationId]);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, loadData]);

  useEffect(() => {
    const handleRoomDataChanged = () => {
      loadData();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('roomDataChanged', handleRoomDataChanged);
      return () => {
        window.removeEventListener('roomDataChanged', handleRoomDataChanged);
      };
    }
  }, [loadData]);

  const handleEditAvailability = () => {
    if (trip?.status === 'archived') {
      setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    setRoomTypes(buildRoomTypesFromCounts(roomTypeCounts));
    setEditingAvailability(true);
  };

  const handleSaveAvailability = async () => {
    if (trip?.status === 'archived') {
      setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
      setEditingAvailability(false);
      return;
    }
    setIsSavingAvailability(true);
    try {
      const roomTypeCountsData = roomTypes
        .filter((rt) => rt.type && rt.quantity && parseInt(rt.quantity) > 0)
        .map((rt) => ({
          room_type: rt.type,
          count: parseInt(rt.quantity),
          remarks: rt.remarks || undefined,
        }));
      const result = await roomTypeCountsService.upsert(accommodationId, roomTypeCountsData);
      if (result && typeof result === 'object' && 'needsConfirmation' in result) {
        setIsSavingAvailability(false);
        setPendingRoomChanges(result as PendingRoomChanges);
        setShowRoomRemovalModal(true);
        return;
      }
      setEditingAvailability(false);
      await loadRoomTypeCounts();
      setShowConfirmationModal(true);
    } catch (err: unknown) {
      console.error('Error saving room availability:', err);
      setError(
        resolveErrorMessage(
          err,
          'Er is een fout opgetreden bij het opslaan van de kamerbeschikbaarheid',
        ),
      );
    } finally {
      setIsSavingAvailability(false);
    }
  };

  const handleCancelAvailability = () => {
    setEditingAvailability(false);
    setRoomTypes(buildRoomTypesFromCounts(roomTypeCounts));
  };

  const handleAddRoomType = () => {
    setRoomTypes([...roomTypes, { type: '', quantity: '', remarks: '' }]);
  };

  const handleRoomTypeChange = (
    index: number,
    field: 'type' | 'quantity' | 'remarks',
    value: string,
  ) => {
    const updated = [...roomTypes];
    updated[index] = { ...updated[index], [field]: value };
    setRoomTypes(updated);
  };

  const handleStartRoomAssignment = async () => {
    if (!user?.id) {
      setError('Gebruiker niet gevonden');
      return;
    }
    if (trip?.status === 'archived') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    setIsAssigningRooms(true);
    setError('');
    try {
      const result = await roomAssignmentService.performAutomaticAssignment(
        accommodationId,
        tripId,
        user.id,
      );
      if (result.success) {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('roomRemovalLog');
          sessionStorage.removeItem(`manualRemovalLog_${accommodationId}`);
        }
        setUnassignedPilgrimsWithReasons([]);
        await loadRoomAvailability();
        await loadRoomTypeCounts();
        setShowConfirmationModal(false);
      } else {
        console.error('Automatic room assignment failed:', result.errors);
        setError(`Automatische kamerindeling mislukt: ${result.errors.join(', ')}`);
      }
    } catch (err: unknown) {
      console.error('Error in automatic room assignment:', err);
      setError(
        resolveErrorMessage(err, 'Er is een fout opgetreden bij de automatische kamerindeling'),
      );
    } finally {
      setIsAssigningRooms(false);
    }
  };

  const handleCancelRoomAssignment = () => {
    setShowConfirmationModal(false);
    setShowRoomAssignmentButton(true);
  };

  const handleConfirmRoomRemoval = async () => {
    setIsConfirmingRemoval(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await roomTypeCountsService.confirmRoomChanges(accommodationId, pendingRoomChanges as any);
      setEditingAvailability(false);
      await loadRoomTypeCounts();
      await loadRoomAvailability();
      setShowRoomRemovalModal(false);
      setShowConfirmationModal(true);
    } catch (err: unknown) {
      console.error('Error confirming room removal:', err);
      setError(
        resolveErrorMessage(err, 'Er is een fout opgetreden bij het verwijderen van de kamers'),
      );
    } finally {
      setIsConfirmingRemoval(false);
    }
  };

  const handleCancelRoomRemoval = async () => {
    setShowRoomRemovalModal(false);
    setPendingRoomChanges(null);
    setEditingAvailability(false);
    await loadRoomTypeCounts();
  };

  const handleShowCopyModal = async () => {
    try {
      setLoading(true);
      const accommodations = await roomCopyService.getAccommodationsWithRoomData(
        tripId,
        accommodationId,
      );
      setAvailableAccommodations(accommodations as AccommodationOption[]);
      setShowCopyModal(true);
    } catch (err: unknown) {
      console.error('Error loading accommodations:', err);
      setError('Fout bij het laden van accommodaties');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRoomData = async () => {
    if (!selectedSourceAccommodation) {
      setError('Selecteer een accommodatie om van te kopiëren');
      return;
    }
    try {
      setCopying(true);
      setError(null);
      await roomCopyService.copyAllRoomData(selectedSourceAccommodation, accommodationId);
      await loadRoomTypeCounts();
      await loadRoomAvailability();
      setShowCopyModal(false);
      setShowCopyConfirmationModal(false);
      setSelectedSourceAccommodation('');
    } catch (err: unknown) {
      console.error('Error copying room data:', err);
      setError('Fout bij het kopiëren van kamerdata: ' + resolveErrorMessage(err, ''));
    } finally {
      setCopying(false);
    }
  };

  const handleConfirmCopy = () => {
    if (!selectedSourceAccommodation) {
      setError('Selecteer een accommodatie om van te kopiëren');
      return;
    }
    setShowCopyModal(false);
    setShowCopyConfirmationModal(true);
  };

  const handleCancelCopy = () => {
    setShowCopyModal(false);
    setShowCopyConfirmationModal(false);
    setSelectedSourceAccommodation('');
    setError(null);
  };

  const state: RoomManagementState = {
    user,
    trip,
    accommodation,
    roomTypeCounts,
    loading,
    error,
    editingAvailability,
    showConfirmationModal,
    roomAvailability,
    unassignedPilgrims,
    unassignedPilgrimsWithReasons,
    searchQuery,
    showRoomAssignmentButton,
    showRoomRemovalModal,
    pendingRoomChanges,
    isSavingAvailability,
    isAssigningRooms,
    isConfirmingRemoval,
    showCopyModal,
    showCopyConfirmationModal,
    availableAccommodations,
    selectedSourceAccommodation,
    copying,
    hasAccommodationsWithRoomData,
    roomTypes,
    tripId,
    accommodationId,
  };

  const handlers: RoomManagementHandlers = {
    setSearchQuery,
    setSelectedSourceAccommodation,
    handleEditAvailability,
    handleSaveAvailability,
    handleCancelAvailability,
    handleAddRoomType,
    handleRoomTypeChange,
    handleStartRoomAssignment,
    handleCancelRoomAssignment,
    handleConfirmRoomRemoval,
    handleCancelRoomRemoval,
    handleShowCopyModal,
    handleCopyRoomData,
    handleConfirmCopy,
    handleCancelCopy,
    handleNavigateBack: () => router.back(),
    handleNavigateToEdit: () =>
      router.push(
        `/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}/bewerken`,
      ),
  };

  return { state, handlers };
}
