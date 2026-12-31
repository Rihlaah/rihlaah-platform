'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  roomAvailabilityService,
  roomCopyService,
  roomTypeCountsService,
  tripService,
  unassignedPilgrimReasonsService,
} from '@/lib/database';
import { dutchText } from '@/lib/i18n/dutch-text';
import { supabase } from '@/lib/supabase/client';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useAutomaticRoomAssignment,
  useConfirmRoomChanges,
  useCopyRoomData,
  useUpsertRoomTypeCounts,
} from '@/hooks/queries/useRooms';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import { loadStayScope, unplacedPilgrims } from './stay-scope';

import type { RoomRemovalRoom } from '@/lib/helpers/room-removal-message';
import type { UpgradeStay } from '@/lib/services/room-assignment/hotel-stays';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';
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
  affectedRooms: RoomRemovalRoom[];
  totalAffectedPilgrims: number;
  changes: unknown;
  roomTypeCounts: unknown[];
}

/**
 * `reason` is the text as stored (Dutch, written when the room was removed or the matcher ran).
 * `reasonCode` marks a reason this screen generates itself: the UI shows it in the reader's
 * language instead of `reason`.
 */
export interface UnassignedPilgrimWithReason {
  pilgrim: Pilgrim;
  reason: string;
  reasonCode?: 'not_assigned';
}

// Card #703: the Dutch default comes from the nl catalog.
export const NOT_ASSIGNED_REASON = dutchText('trips.rooms.unassigned')('fallbackReason');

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

export type RoomTypeEntry = {
  type: string;
  quantity: string;
  places: string;
  remarks: string;
};

export type RoomTypeField = keyof RoomTypeEntry;

export interface RoomTypePreset {
  name: string;
  places: number;
}

/** Known room types and the places they hold; they pre-fill both fields. */
export const ROOM_TYPE_PRESETS: RoomTypePreset[] = [
  { name: '1-persoons', places: 1 },
  { name: '2-persoons', places: 2 },
  { name: '3-persoons', places: 3 },
  { name: '4-persoons', places: 4 },
];

export const MINIMUM_ROOM_PLACES = 1;
const DEFAULT_ROOM_PLACES = 1;
const PRESET_ROOM_TYPE_NAMES = ['2-persoons', '3-persoons', '4-persoons'];

const EMPTY_ROOM_TYPE: RoomTypeEntry = { type: '', quantity: '', places: '', remarks: '' };

export function presetPlaces(roomType: string): string {
  const preset = ROOM_TYPE_PRESETS.find((candidate) => candidate.name === roomType);
  return preset ? preset.places.toString() : '';
}

const DEFAULT_ROOM_TYPES: RoomTypeEntry[] = PRESET_ROOM_TYPE_NAMES.map((name) => ({
  type: name,
  quantity: '',
  places: presetPlaces(name),
  remarks: '',
}));

function resolveErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function buildRoomTypesFromCounts(counts: RoomTypeCount[]): RoomTypeEntry[] {
  const mapped = counts.map((rtc) => ({
    type: rtc.room_type,
    quantity: rtc.count.toString(),
    places: (rtc.places ?? DEFAULT_ROOM_PLACES).toString(),
    remarks: rtc.remarks || '',
  }));
  if (mapped.length === 0) {
    mapped.push({ ...EMPTY_ROOM_TYPE });
  }
  return mapped;
}

export function applyRoomTypeField(
  entry: RoomTypeEntry,
  field: RoomTypeField,
  value: string,
): RoomTypeEntry {
  const updated = { ...entry, [field]: value };
  if (field === 'type' && updated.places === '') {
    updated.places = presetPlaces(value);
  }
  return updated;
}

function isRequestedRoomType(entry: RoomTypeEntry): boolean {
  return Boolean(entry.type) && parseInt(entry.quantity) > 0;
}

export function hasValidPlaces(entry: RoomTypeEntry): boolean {
  return parseInt(entry.places) >= MINIMUM_ROOM_PLACES;
}

export function toRoomTypeCountInputs(entries: RoomTypeEntry[]) {
  return entries.filter(isRequestedRoomType).map((entry) => ({
    room_type: entry.type,
    count: parseInt(entry.quantity),
    places: parseInt(entry.places),
    remarks: entry.remarks || undefined,
  }));
}

export function hasRoomTypeWithoutPlaces(entries: RoomTypeEntry[]): boolean {
  return entries.some((entry) => isRequestedRoomType(entry) && !hasValidPlaces(entry));
}

interface BuildCombinedReasonsParams {
  unassigned: Pilgrim[];
  persistentReasons: PilgrimReasonRecord[];
  manualRemovalLog: ManualRemovalEntry[];
  hasExistingAssignments: boolean;
}

export function buildCombinedReasons({
  unassigned,
  persistentReasons,
  manualRemovalLog,
  hasExistingAssignments,
}: BuildCombinedReasonsParams): UnassignedPilgrimWithReason[] {
  const combinedReasons: UnassignedPilgrimWithReason[] = [];

  const unassignedIds = new Set(unassigned.map((pilgrim) => pilgrim.id));
  for (const pr of persistentReasons) {
    // A stored reason only counts while its pilgrim is still unplaced.
    if (pr.pilgrim && unassignedIds.has(pr.pilgrim_id)) {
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
      combinedReasons.push({ pilgrim, reason: NOT_ASSIGNED_REASON, reasonCode: 'not_assigned' });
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
        // intentionally ignored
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
): Promise<{ rooms: RoomAvailability[]; bookingMap: Map<string, string | null> }> {
  // Perf: the room availability fetch (keyed by accommodationId) and the
  // trip_pilgrims booking fetch (keyed by tripId) are independent. Run them
  // concurrently so the kamerindeling tab paints after the slower of the two
  // instead of their sum.
  const [rooms, bookingsResult] = await Promise.all([
    roomAvailabilityService.getByAccommodationId(accommodationId),
    supabase.from('trip_pilgrims').select('pilgrim_id, room_type_booked').eq('trip_id', tripId),
  ]);

  const { data: bookings } = bookingsResult;

  const bookingMap = new Map<string, string | null>(
    bookings?.map((booking) => [booking.pilgrim_id, booking.room_type_booked]) ?? [],
  );

  return { rooms: rooms.map((room) => enrichRoomWithBookings(room, bookingMap)), bookingMap };
}

/** The booked room type of each unplaced pilgrim: the stay page explains a missing type with it. */
function withBookedRoomType(
  pilgrims: Pilgrim[],
  bookingMap: Map<string, string | null>,
): Pilgrim[] {
  return pilgrims.map((pilgrim) => ({
    ...pilgrim,
    room_type_booked: (bookingMap.get(pilgrim.id) ?? null) as Pilgrim['room_type_booked'],
  }));
}

interface LoadRoomAvailabilityDataParams {
  accommodationId: string;
  tripId: string;
  tripPilgrims: Pilgrim[];
  hotels: TripAccommodation[];
  onUpgradeStayLoaded: (upgradeStay: UpgradeStay | null) => void;
  onRoomAvailabilityLoaded: (data: RoomAvailability[]) => void;
  onUnassignedLoaded: (data: Pilgrim[]) => void;
}

async function loadRoomAvailabilityData({
  accommodationId,
  tripId,
  tripPilgrims,
  hotels,
  onUpgradeStayLoaded,
  onRoomAvailabilityLoaded,
  onUnassignedLoaded,
}: LoadRoomAvailabilityDataParams): Promise<RoomAvailabilityResult> {
  const [{ rooms: enrichedData, bookingMap }, scope] = await Promise.all([
    fetchEnrichedRoomData(accommodationId, tripId),
    loadStayScope(hotels, accommodationId, tripId),
  ]);
  onUpgradeStayLoaded(scope?.upgradeStay ?? null);
  onRoomAvailabilityLoaded(enrichedData);

  const assignedPilgrimIds = new Set<string>();
  enrichedData.forEach((room) => {
    room.assignments?.forEach((assignment) => {
      assignedPilgrimIds.add(assignment.pilgrim_id);
    });
  });

  const unplaced = unplacedPilgrims(tripPilgrims, assignedPilgrimIds, scope);
  const unassigned = scope ? withBookedRoomType(unplaced, bookingMap) : unplaced;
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
  } catch {
    return { accommodations: [], hasData: false };
  }
}

export interface RoomManagementState {
  user: User | null;
  trip: TripWithDetails | null;
  accommodation: TripAccommodation | null;
  roomTypeCounts: RoomTypeCount[];
  /**
   * False until the stored counts are read, and after a failed read. Editing before that would
   * save an empty form, which removes every room type and its empty rooms.
   */
  roomTypeCountsLoaded: boolean;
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
  /** Card #803: who booked which hotel of this stay; null for a stay with one hotel. */
  upgradeStay: UpgradeStay | null;
}

export interface RoomManagementHandlers {
  setSearchQuery: (value: string) => void;
  setSelectedSourceAccommodation: (value: string) => void;
  handleEditAvailability: () => void;
  handleSaveAvailability: () => Promise<void>;
  handleCancelAvailability: () => void;
  handleAddRoomType: () => void;
  handleRoomTypeChange: (index: number, field: RoomTypeField, value: string) => void;
  handleStartRoomAssignment: (mode?: RoomAssignmentRunMode) => Promise<void>;
  handleCancelRoomAssignment: () => void;
  handleConfirmRoomRemoval: () => Promise<void>;
  handleCancelRoomRemoval: () => Promise<void>;
  handleShowCopyModal: () => Promise<void>;
  handleCopyRoomData: () => Promise<void>;
  handleConfirmCopy: () => void;
  handleCancelCopy: () => void;
  handleNavigateBack: () => void;
}

// eslint-disable-next-line max-lines-per-function -- custom hook for page state management
export function useRoomManagement(
  /** Card #803: the page of a stay loads each hotel, not only the one of the URL. */
  hotelId?: string,
): {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
} {
  const translate = useTranslations('trips.rooms.errors');
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = hotelId ?? (params.accommodationId as string);

  const { data: currentUser } = useCurrentUser();
  const user = currentUser ?? null;

  const upsertRoomTypeCounts = useUpsertRoomTypeCounts({ accommodationId, tripId });
  const confirmRoomChanges = useConfirmRoomChanges({ accommodationId, tripId });
  const copyRoomData = useCopyRoomData({ accommodationId, tripId });
  const automaticRoomAssignment = useAutomaticRoomAssignment({ accommodationId, tripId });

  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [accommodation, setAccommodation] = useState<TripAccommodation | null>(null);
  const [roomTypeCounts, setRoomTypeCounts] = useState<RoomTypeCount[]>([]);
  const [roomTypeCountsLoaded, setRoomTypeCountsLoaded] = useState(false);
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
  const [upgradeStay, setUpgradeStay] = useState<UpgradeStay | null>(null);

  useDashboardGuard();

  const loadRoomAvailability = useCallback(
    async (tripData?: TripWithDetails) => {
      try {
        const tripPilgrims = tripData?.pilgrims ?? trip?.pilgrims ?? [];
        return await loadRoomAvailabilityData({
          accommodationId,
          tripId,
          tripPilgrims,
          hotels: tripData?.accommodations ?? trip?.accommodations ?? [],
          onUpgradeStayLoaded: setUpgradeStay,
          onRoomAvailabilityLoaded: setRoomAvailability,
          onUnassignedLoaded: setUnassignedPilgrims,
        });
      } catch {
        setError(translate('loadAllocation'));
        return { unassigned: [], manualRemovalLog: [], enrichedData: [] };
      }
    },
    [accommodationId, tripId, trip?.pilgrims, trip?.accommodations, translate],
  );

  const showLoadedRoomTypeCounts = useCallback((counts: RoomTypeCount[]) => {
    setRoomTypeCounts(counts);
    setRoomTypes(buildRoomTypesFromCounts(counts));
    setRoomTypeCountsLoaded(true);
  }, []);

  const loadRoomTypeCounts = useCallback(async () => {
    try {
      const countsData = await roomTypeCountsService.getByAccommodationId(accommodationId);
      showLoadedRoomTypeCounts(countsData);
    } catch {
      setRoomTypeCountsLoaded(false);
      setError(translate('loadAvailability'));
    }
  }, [accommodationId, translate, showLoadedRoomTypeCounts]);

  const loadData = useCallback(
    async (keepError: boolean = false) => {
      try {
        setLoading(true);
        if (!keepError) {
          setError(null);
        }

        const tripData = await tripService.getWithDetails(tripId);
        setTrip(tripData);

        const accommodationData = tripData.accommodations?.find(
          (acc) => acc.id === accommodationId,
        );
        if (!accommodationData) {
          setError(translate('accommodationNotFound'));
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
              hotels: tripData.accommodations || [],
              onUpgradeStayLoaded: setUpgradeStay,
              onRoomAvailabilityLoaded: setRoomAvailability,
              onUnassignedLoaded: setUnassignedPilgrims,
            }),
            unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
          ]);

        setHasAccommodationsWithRoomData(accommodationsResult.hasData);
        showLoadedRoomTypeCounts(roomTypeCountsData);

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
      } catch {
        setRoomTypeCountsLoaded(false);
        setError(translate('loadData'));
      } finally {
        setLoading(false);
      }
    },
    [tripId, accommodationId, translate, showLoadedRoomTypeCounts],
  );

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, loadData]);

  useEffect(() => {
    const handleRoomDataChanged = () => {
      // A column of a stay reloads after its own write too: its message has to survive that.
      loadData(Boolean(hotelId));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('roomDataChanged', handleRoomDataChanged);
      return () => {
        window.removeEventListener('roomDataChanged', handleRoomDataChanged);
      };
    }
  }, [loadData, hotelId]);

  const handleEditAvailability = () => {
    if (!roomTypeCountsLoaded) {
      return;
    }
    if (trip?.status === 'archived') {
      setError(translate('archivedAvailability'));
      return;
    }
    setRoomTypes(buildRoomTypesFromCounts(roomTypeCounts));
    setEditingAvailability(true);
  };

  const handleSaveAvailability = async () => {
    if (!roomTypeCountsLoaded) {
      return;
    }
    if (trip?.status === 'archived') {
      setError(translate('archivedAvailability'));
      setEditingAvailability(false);
      return;
    }
    if (hasRoomTypeWithoutPlaces(roomTypes)) {
      setError(translate('capacityRequired'));
      return;
    }
    setIsSavingAvailability(true);
    try {
      const roomTypeCountsData = toRoomTypeCountInputs(roomTypes);
      const result = await upsertRoomTypeCounts.mutateAsync([accommodationId, roomTypeCountsData]);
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
      setError(resolveErrorMessage(err, translate('saveAvailability')));
    } finally {
      setIsSavingAvailability(false);
    }
  };

  const handleCancelAvailability = () => {
    setEditingAvailability(false);
    setRoomTypes(buildRoomTypesFromCounts(roomTypeCounts));
  };

  const handleAddRoomType = () => {
    setRoomTypes([...roomTypes, { ...EMPTY_ROOM_TYPE }]);
  };

  const handleRoomTypeChange = (index: number, field: RoomTypeField, value: string) => {
    const updated = [...roomTypes];
    updated[index] = applyRoomTypeField(updated[index], field, value);
    setRoomTypes(updated);
  };

  const handleStartRoomAssignment = async (mode?: RoomAssignmentRunMode) => {
    if (!user?.id) {
      setError(translate('userNotFound'));
      return;
    }
    if (trip?.status === 'archived') {
      setError(translate('archivedAllocation'));
      return;
    }
    setIsAssigningRooms(true);
    setError('');
    try {
      const result = await automaticRoomAssignment.mutateAsync([accommodationId, tripId, mode]);
      if (result.success) {
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('roomRemovalLog');
          sessionStorage.removeItem(`manualRemovalLog_${accommodationId}`);
        }
        setShowConfirmationModal(false);
        // Reload everything: the run stored fresh Dutch reasons per unplaced pilgrim.
        await loadData();
      } else {
        setError(translate('autoFailed', { errors: result.errors.join(', ') }));
      }
    } catch (err: unknown) {
      setError(resolveErrorMessage(err, translate('autoError')));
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
      await confirmRoomChanges.mutateAsync([accommodationId, pendingRoomChanges as any]);
      setEditingAvailability(false);
      await loadRoomTypeCounts();
      await loadRoomAvailability();
      setShowRoomRemovalModal(false);
      setShowConfirmationModal(true);
    } catch (err: unknown) {
      setError(resolveErrorMessage(err, translate('removeRooms')));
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
    } catch {
      setError(translate('loadAccommodations'));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRoomData = async () => {
    if (!selectedSourceAccommodation) {
      setError(translate('selectSource'));
      return;
    }
    try {
      setCopying(true);
      setError(null);
      await copyRoomData.mutateAsync([selectedSourceAccommodation, accommodationId]);
      await loadRoomTypeCounts();
      await loadRoomAvailability();
      setShowCopyModal(false);
      setShowCopyConfirmationModal(false);
      setSelectedSourceAccommodation('');
    } catch (err: unknown) {
      setError(translate('copyFailed', { detail: resolveErrorMessage(err, '') }));
    } finally {
      setCopying(false);
    }
  };

  const handleConfirmCopy = () => {
    if (!selectedSourceAccommodation) {
      setError(translate('selectSource'));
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
    roomTypeCountsLoaded,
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
    upgradeStay,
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
  };

  return { state, handlers };
}
