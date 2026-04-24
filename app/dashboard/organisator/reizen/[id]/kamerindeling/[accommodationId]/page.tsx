'use client';

import { useEffect, useState } from 'react';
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
import { supabase } from '@/lib/supabase/client';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import DataField from '@/components/forms/DataField';
import EditButton from '@/components/ui/EditButton';
import InputField from '@/components/forms/InputField';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import SelectField from '@/components/forms/SelectField';
import StandardModal from '@/components/modals/StandardModal';

import type { RoomAssignment, RoomAvailability, RoomTypeCount, TripWithDetails } from '@/lib/types';

export default function RoomManagementPage() {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = params.accommodationId as string;

  const [user, setUser] = useState<any>(null);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [accommodation, setAccommodation] = useState<any>(null);
  const [roomTypeCounts, setRoomTypeCounts] = useState<RoomTypeCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingAvailability, setEditingAvailability] = useState(false);
  const [showConfirmationModal, setShowConfirmationModal] = useState(false);
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailability[]>([]);
  const [unassignedPilgrims, setUnassignedPilgrims] = useState<any[]>([]);
  const [unassignedPilgrimsWithReasons, setUnassignedPilgrimsWithReasons] = useState<any[]>([]);
  const [editingAssignment, setEditingAssignment] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRoomAssignmentButton, setShowRoomAssignmentButton] = useState(false);
  const [showRoomRemovalModal, setShowRoomRemovalModal] = useState(false);
  const [pendingRoomChanges, setPendingRoomChanges] = useState<any>(null);
  const [isSavingAvailability, setIsSavingAvailability] = useState(false);
  const [isAssigningRooms, setIsAssigningRooms] = useState(false);
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);

  // Copy functionality states
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [showCopyConfirmationModal, setShowCopyConfirmationModal] = useState(false);
  const [availableAccommodations, setAvailableAccommodations] = useState<any[]>([]);
  const [selectedSourceAccommodation, setSelectedSourceAccommodation] = useState<string>('');
  const [copying, setCopying] = useState(false);
  const [hasAccommodationsWithRoomData, setHasAccommodationsWithRoomData] = useState(false);

  // Room availability form states
  const [roomTypes, setRoomTypes] = useState([
    { type: '2-persoons', quantity: '', remarks: '' },
    { type: '3-persoons', quantity: '', remarks: '' },
    { type: '4-persoons', quantity: '', remarks: '' },
  ]);

  // Room type options
  const roomTypeOptions = [
    { value: '1-persoons', label: '1-persoons' },
    { value: '2-persoons', label: '2-persoons' },
    { value: '3-persoons', label: '3-persoons' },
    { value: '4-persoons', label: '4-persoons' },
  ];

  useEffect(() => {
    const getUser = async () => {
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
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, tripId, accommodationId]);

  // Debug useEffect to monitor unassignedPilgrimsWithReasons changes
  useEffect(() => {
    console.log('=== UNASSIGNED PILGRIMS WITH REASONS STATE CHANGED ===');
    console.log('New unassignedPilgrimsWithReasons:', unassignedPilgrimsWithReasons);
    console.log('Count:', unassignedPilgrimsWithReasons.length);
    unassignedPilgrimsWithReasons.forEach((up, index) => {
      console.log(
        `  ${index + 1}. ${up.pilgrim.voornaam} ${up.pilgrim.achternaam}: "${up.reason}"`,
      );
    });
  }, [unassignedPilgrimsWithReasons]);

  // Listen for room data changes from the edit page
  useEffect(() => {
    const handleRoomDataChanged = () => {
      console.log('=== ROOM DATA CHANGED EVENT RECEIVED ===');
      console.log('Reloading data to preserve automatic reasons...');
      loadData();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('roomDataChanged', handleRoomDataChanged);
      return () => {
        window.removeEventListener('roomDataChanged', handleRoomDataChanged);
      };
    }
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load trip data
      const tripData = await tripService.getWithDetails(tripId);
      setTrip(tripData);

      // Find the specific accommodation
      const accommodationData = tripData.accommodations?.find((acc) => acc.id === accommodationId);
      if (!accommodationData) {
        setError('Accommodatie niet gevonden');
        return;
      }
      setAccommodation(accommodationData);

      // Load all data in parallel to prevent waterfall requests
      console.log('=== LOAD DATA: PARALLEL DATA FETCHING ===');

      const [accommodationsWithRoomDataResult, roomTypeCountsData, roomData, persistentReasons] =
        await Promise.all([
          // Check if there are other accommodations with room data
          (async () => {
            try {
              const accommodations = await roomCopyService.getAccommodationsWithRoomData(
                tripId,
                accommodationId,
              );
              return { accommodations, hasData: accommodations.length > 0 };
            } catch (error) {
              console.error('Error checking accommodations with room data:', error);
              return { accommodations: [], hasData: false };
            }
          })(),
          // Load room type counts
          roomTypeCountsService.getByAccommodationId(accommodationId),
          // Load room availability and set default reasons
          loadRoomAvailability(tripData),
          // Load persistent reasons from database
          unassignedPilgrimReasonsService.getByAccommodationId(accommodationId),
        ]);

      // Set state for accommodations with room data
      setHasAccommodationsWithRoomData(accommodationsWithRoomDataResult.hasData);

      // Set room type counts state
      console.log('=== LOADING ROOM TYPE COUNTS ===');
      console.log('Loaded room type counts from service:', roomTypeCountsData);
      setRoomTypeCounts(roomTypeCountsData);

      // Replace roomTypes state with data from database
      const updatedRoomTypes = roomTypeCountsData.map((rtc) => ({
        type: rtc.room_type,
        quantity: rtc.count.toString(),
        remarks: rtc.remarks || '',
      }));

      // If no room types exist, start with one empty row
      if (updatedRoomTypes.length === 0) {
        updatedRoomTypes.push({ type: '', quantity: '', remarks: '' });
      }

      console.log('Updated roomTypes state:', updatedRoomTypes);
      setRoomTypes(updatedRoomTypes);

      // Extract data from roomData (returned from loadRoomAvailability)
      const { unassigned, manualRemovalLog, enrichedData } = roomData;

      console.log('=== LOAD DATA: LOADING PERSISTENT REASONS FROM DATABASE ===');
      console.log('Persistent reasons from database:', persistentReasons);

      // Calculate default reasons for unassigned pilgrims using enrichedData
      const hasExistingAssignments = enrichedData?.some(
        (room) => room.assignments && room.assignments.length > 0,
      );

      console.log('=== LOAD DATA: DEBUGGING REASON PRESERVATION ===');
      console.log('Current unassignedPilgrimsWithReasons state:', unassignedPilgrimsWithReasons);
      console.log('Has existing assignments:', hasExistingAssignments);
      console.log('Persistent reasons from database:', persistentReasons);
      console.log('Unassigned pilgrims from loadRoomAvailability:', unassigned);
      console.log('Manual removal log:', manualRemovalLog);

      // Combine persistent reasons from database with manual removal reasons
      const combinedReasons = [];

      // Add persistent reasons from database
      for (const persistentReason of persistentReasons) {
        if (persistentReason.pilgrim) {
          combinedReasons.push({
            pilgrim: persistentReason.pilgrim,
            reason: persistentReason.reason,
          });
        }
      }

      // Add manual removal reasons that aren't already in persistent reasons
      for (const pilgrim of unassigned) {
        const hasPersistentReason = persistentReasons.some((pr) => pr.pilgrim_id === pilgrim.id);
        if (!hasPersistentReason) {
          const manualRemoval = manualRemovalLog.find(
            (log: any) =>
              log.pilgrimId === pilgrim.id &&
              (log.reason.includes('Handmatig uit kamer verwijderd') ||
                log.reason.includes('Kamer verwijderd')),
          );

          if (manualRemoval) {
            combinedReasons.push({
              pilgrim,
              reason: manualRemoval.reason,
            });
          } else if (hasExistingAssignments) {
            // Only show "Niet toegewezen" if there are existing assignments and no other reason
            combinedReasons.push({
              pilgrim,
              reason: 'Niet toegewezen',
            });
          }
        }
      }

      console.log('=== LOAD DATA: SETTING COMBINED UNASSIGNED PILGRIMS WITH REASONS ===');
      console.log('Has existing assignments:', hasExistingAssignments);
      console.log('Persistent reasons count:', persistentReasons.length);
      console.log('Manual removal log count:', manualRemovalLog.length);
      console.log('Combined reasons:', combinedReasons);
      setUnassignedPilgrimsWithReasons(combinedReasons);
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Er is een fout opgetreden bij het laden van de gegevens');
    } finally {
      setLoading(false);
    }
  };

  const checkAccommodationsWithRoomData = async () => {
    try {
      const accommodations = await roomCopyService.getAccommodationsWithRoomData(
        tripId,
        accommodationId,
      );
      setHasAccommodationsWithRoomData(accommodations.length > 0);
    } catch (error) {
      console.error('Error checking accommodations with room data:', error);
      setHasAccommodationsWithRoomData(false);
    }
  };

  const loadRoomTypeCounts = async () => {
    try {
      console.log('=== LOADING ROOM TYPE COUNTS ===');
      console.log('Accommodation ID:', accommodationId);
      const countsData = await roomTypeCountsService.getByAccommodationId(accommodationId);
      console.log('Loaded room type counts from service:', countsData);
      console.log('Setting roomTypeCounts state to:', countsData);
      setRoomTypeCounts(countsData);

      // Replace roomTypes state with data from database (not update existing)
      const updatedRoomTypes = countsData.map((rtc) => ({
        type: rtc.room_type,
        quantity: rtc.count.toString(),
        remarks: rtc.remarks || '',
      }));

      // If no room types exist, start with one empty row
      if (updatedRoomTypes.length === 0) {
        updatedRoomTypes.push({ type: '', quantity: '', remarks: '' });
      }

      console.log('Updated roomTypes state:', updatedRoomTypes);
      console.log('Setting roomTypes state to:', updatedRoomTypes);
      setRoomTypes(updatedRoomTypes);
    } catch (error) {
      console.error('Error loading room type counts:', error);
      setError('Er is een fout opgetreden bij het laden van de kamerbeschikbaarheid');
    }
  };

  const loadRoomAvailability = async (tripData?: TripWithDetails) => {
    try {
      console.log('=== LOADING ROOM AVAILABILITY (OPTIMIZED) ===');

      // 1. Haal kamers op (Snel, zonder nested trip data)
      const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);

      // DEBUG: Na stap 1 (Kamers ophalen)
      console.log('DEBUG: Aantal kamers opgehaald:', rooms.length);
      console.log('DEBUG: Voorbeeld assignment (ruw):', rooms[0]?.assignments?.[0]);

      // 2. Haal boekingsinfo op voor deze trip (1 lichte query)
      const { data: bookings, error: bookingsError } = await supabase
        .from('trip_pilgrims')
        .select('pilgrim_id, room_type_booked')
        .eq('trip_id', tripId);

      // DEBUG: Na stap 2 (Bookings ophalen)
      if (bookingsError) {
        console.log('DEBUG: Supabase error bookings:', bookingsError);
      }
      console.log('DEBUG: Aantal bookings gevonden in trip_pilgrims:', bookings?.length);
      console.log('DEBUG: Voorbeeld booking record:', bookings?.[0]);
      console.log('DEBUG: Trip ID gebruikt voor query:', tripId);

      // Maak een snelle lookup map: pilgrim_id -> room_type_booked
      const bookingMap = new Map(bookings?.map((b) => [b.pilgrim_id, b.room_type_booked]) || []);
      console.log('Booking map size:', bookingMap.size);
      console.log('Sample booking entries:', Array.from(bookingMap.entries()).slice(0, 3));

      // DEBUG: Bij de Map creatie - Check of een specifieke ID in de map zit
      const testAssignment = rooms[0]?.assignments?.[0];
      const testId = testAssignment?.pilgrim?.id || testAssignment?.pilgrim_id;
      if (testId) {
        console.log('DEBUG: Check ID in map:', testId, 'Resultaat:', bookingMap.get(testId));
        console.log('DEBUG: ID type:', typeof testId);
        console.log('DEBUG: Map heeft deze ID?', bookingMap.has(testId));
        // Check alle keys in de map om te zien of er type mismatch is
        const mapKeys = Array.from(bookingMap.keys());
        console.log('DEBUG: Eerste 3 keys in map:', mapKeys.slice(0, 3));
        console.log('DEBUG: Test ID matcht met eerste key?', testId === mapKeys[0]);
        console.log('DEBUG: Test ID strict equal?', testId === mapKeys.find((k) => k === testId));
      }

      // 3. Verrijk de room data lokaal - maak nieuwe objecten (geen mutatie)
      const enrichedData = rooms.map((room) => ({
        ...room,
        assignments: room.assignments?.map((assignment: any) => {
          // Herstel de data die we uit de database query hebben gehaald
          const pilgrimId = assignment.pilgrim?.id;
          const roomTypeBooked = bookingMap.get(pilgrimId) ?? null;

          if (pilgrimId && !bookingMap.has(pilgrimId)) {
            console.warn(`Pilgrim ${pilgrimId} not found in booking map`);
          }

          return {
            ...assignment,
            pilgrim: assignment.pilgrim
              ? {
                  ...assignment.pilgrim,
                  room_type_booked: roomTypeBooked,
                }
              : assignment.pilgrim,
          };
        }),
      }));

      // DEBUG: Na stap 3 (Merge)
      console.log('Loaded and enriched room availability:', enrichedData.length, 'rooms');
      console.log('DEBUG: Resultaat na merge:', enrichedData[0]?.assignments?.[0]?.pilgrim);
      if (enrichedData[0]?.assignments?.[0]) {
        console.log('DEBUG: Volledige assignment na merge:', {
          assignment_id: enrichedData[0].assignments[0].id,
          pilgrim_id: enrichedData[0].assignments[0].pilgrim_id,
          pilgrim_name: enrichedData[0].assignments[0].pilgrim?.voornaam,
          room_type_booked: enrichedData[0].assignments[0].pilgrim?.room_type_booked,
          room_type_booked_type: typeof enrichedData[0].assignments[0].pilgrim?.room_type_booked,
        });
      }
      setRoomAvailability(enrichedData);

      // Calculate unassigned pilgrims (ongewijzigd)
      const allPilgrims = tripData?.pilgrims || trip?.pilgrims || [];
      const assignedPilgrimIds = new Set();

      enrichedData.forEach((room) => {
        room.assignments?.forEach((assignment: any) => {
          assignedPilgrimIds.add(assignment.pilgrim_id);
        });
      });

      const unassigned = allPilgrims.filter((pilgrim) => !assignedPilgrimIds.has(pilgrim.id));
      console.log('Unassigned pilgrims count:', unassigned.length);
      setUnassignedPilgrims(unassigned);

      // Load manual removal reasons from sessionStorage (ongewijzigd)
      const manualRemovalLog =
        typeof window !== 'undefined'
          ? JSON.parse(sessionStorage.getItem('roomRemovalLog') || '[]')
          : [];
      console.log('Manual removal log:', manualRemovalLog);

      console.log(
        'Returning unassigned pilgrims, manual removal log, and enrichedData from loadRoomAvailability',
      );
      return { unassigned, manualRemovalLog, enrichedData };
    } catch (error) {
      console.error('Error loading room availability:', error);
      setError('Er is een fout opgetreden bij het laden van de kamerindeling');
      return { unassigned: [], manualRemovalLog: [] }; // Return empty arrays on error
    }
  };

  const handleEditAvailability = () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }

    console.log('=== STARTING EDIT AVAILABILITY ===');
    console.log('Current roomTypeCounts:', roomTypeCounts);

    // Initialize roomTypes state with current roomTypeCounts data
    const initialRoomTypes = roomTypeCounts.map((rtc) => ({
      type: rtc.room_type,
      quantity: rtc.count.toString(),
      remarks: rtc.remarks || '',
    }));

    // If no room types exist, start with one empty row
    if (initialRoomTypes.length === 0) {
      initialRoomTypes.push({ type: '', quantity: '', remarks: '' });
    }

    console.log('Initializing roomTypes with:', initialRoomTypes);
    setRoomTypes(initialRoomTypes);
    setEditingAvailability(true);
  };

  const handleSaveAvailability = async () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerbeschikbaarheid van gearchiveerde reizen kan niet worden bewerkt');
      setEditingAvailability(false);
      setIsSavingAvailability(false);
      return;
    }

    setIsSavingAvailability(true);

    try {
      console.log('=== SAVING ROOM AVAILABILITY ===');
      console.log('Current roomTypes state:', roomTypes);

      // Prepare room type counts data
      const roomTypeCountsData = roomTypes
        .filter((rt) => rt.type && rt.quantity && parseInt(rt.quantity) > 0)
        .map((rt) => ({
          room_type: rt.type,
          count: parseInt(rt.quantity),
          remarks: rt.remarks || undefined,
        }));

      console.log('Prepared room type counts data:', roomTypeCountsData);

      // Save room type counts
      const result = await roomTypeCountsService.upsert(accommodationId, roomTypeCountsData);
      console.log('Upsert result:', result);

      // Check if confirmation is needed
      if (
        result &&
        typeof result === 'object' &&
        'needsConfirmation' in result &&
        result.needsConfirmation
      ) {
        console.log('Confirmation needed for room changes');
        setIsSavingAvailability(false); // Stop loading before showing modal
        setPendingRoomChanges(result);
        setShowRoomRemovalModal(true);
        return;
      }

      console.log('No confirmation needed, proceeding with save');
      setEditingAvailability(false);
      await loadRoomTypeCounts();

      // Show confirmation modal for room assignment
      setShowConfirmationModal(true);
    } catch (error: any) {
      console.error('Error saving room availability:', error);
      setError(
        error.message || 'Er is een fout opgetreden bij het opslaan van de kamerbeschikbaarheid',
      );
    } finally {
      setIsSavingAvailability(false);
    }
  };

  const handleCancelAvailability = () => {
    console.log('=== CANCELLING EDIT AVAILABILITY ===');
    setEditingAvailability(false);

    // Reset roomTypes to match current roomTypeCounts
    const resetRoomTypes = roomTypeCounts.map((rtc) => ({
      type: rtc.room_type,
      quantity: rtc.count.toString(),
      remarks: rtc.remarks || '',
    }));

    // If no room types exist, start with one empty row
    if (resetRoomTypes.length === 0) {
      resetRoomTypes.push({ type: '', quantity: '', remarks: '' });
    }

    console.log('Resetting roomTypes to:', resetRoomTypes);
    setRoomTypes(resetRoomTypes);
  };

  const handleAddRoomType = () => {
    setRoomTypes([...roomTypes, { type: '', quantity: '', remarks: '' }]);
  };

  const handleRoomTypeChange = (
    index: number,
    field: 'type' | 'quantity' | 'remarks',
    value: string,
  ) => {
    const updatedRoomTypes = [...roomTypes];
    updatedRoomTypes[index] = { ...updatedRoomTypes[index], [field]: value };
    setRoomTypes(updatedRoomTypes);
  };

  const handleStartRoomAssignment = async () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }
    // Use the automatic room assignment instead of the old simple logic
    await handleAutomaticRoomAssignment();
  };

  const handleCancelRoomAssignment = () => {
    setShowConfirmationModal(false);
    setShowRoomAssignmentButton(true);
  };

  const handleAutomaticRoomAssignment = async () => {
    setIsAssigningRooms(true);

    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      setIsAssigningRooms(false);
      return;
    }

    try {
      console.log('=== STARTING AUTOMATIC ROOM ASSIGNMENT ===');
      setError('');

      if (!user?.id) {
        setError('Gebruiker niet gevonden');
        return;
      }

      // Perform automatic room assignment
      const result = await roomAssignmentService.performAutomaticAssignment(
        accommodationId,
        tripId,
        user.id,
      );

      if (result.success) {
        console.log('=== AUTOMATIC ROOM ASSIGNMENT SUCCESS ===');
        console.log('Assigned pilgrims:', result.assignedPilgrims);
        console.log('Unassigned pilgrims count:', result.unassignedPilgrims.length);
        console.log(
          'Unassigned pilgrims with reasons from backend:',
          result.unassignedPilgrimsWithReasons,
        );
        console.log(
          'Current unassignedPilgrimsWithReasons state before update:',
          unassignedPilgrimsWithReasons,
        );

        // Clear manual removal log since we're doing a fresh automatic assignment
        if (typeof window !== 'undefined') {
          sessionStorage.removeItem('roomRemovalLog');
          console.log('Cleared manual removal log from sessionStorage');
        }

        // Store unassigned pilgrims with reasons FIRST
        console.log('=== SETTING UNASSIGNED PILGRIMS WITH REASONS ===');
        console.log(
          'Setting unassignedPilgrimsWithReasons to:',
          result.unassignedPilgrimsWithReasons,
        );
        setUnassignedPilgrimsWithReasons(result.unassignedPilgrimsWithReasons || []);

        // Clear manual removal log from sessionStorage since we now have persistent reasons
        sessionStorage.removeItem(`manualRemovalLog_${accommodationId}`);

        // Reload data to show updated assignments AFTER setting reasons
        console.log('=== RELOADING DATA ===');
        await loadRoomAvailability(); // Just reload data, don't use return values
        await loadRoomTypeCounts();
        console.log('Data reload completed');

        // Close the confirmation modal
        setShowConfirmationModal(false);

        // No success message - just show the updated page
        console.log('Automatic room assignment completed successfully');
      } else {
        console.error('Automatic room assignment failed:', result.errors);
        setError(`Automatische kamerindeling mislukt: ${result.errors.join(', ')}`);
      }
    } catch (error: any) {
      console.error('Error in automatic room assignment:', error);
      setError(error.message || 'Er is een fout opgetreden bij de automatische kamerindeling');
    } finally {
      setIsAssigningRooms(false);
    }
  };

  const handleConfirmRoomRemoval = async () => {
    setIsConfirmingRemoval(true);

    try {
      // Apply the pending changes
      await roomTypeCountsService.confirmRoomChanges(accommodationId, pendingRoomChanges);

      setEditingAvailability(false);
      await loadRoomTypeCounts();
      await loadRoomAvailability();

      // Close the removal modal after successful operation
      setShowRoomRemovalModal(false);

      // Show confirmation modal for room assignment
      setShowConfirmationModal(true);
    } catch (error: any) {
      console.error('Error confirming room removal:', error);
      setError(error.message || 'Er is een fout opgetreden bij het verwijderen van de kamers');
      // Keep modal open on error so user can see the error or try again
    } finally {
      setIsConfirmingRemoval(false);
    }
  };

  const handleCancelRoomRemoval = async () => {
    setShowRoomRemovalModal(false);
    setPendingRoomChanges(null);
    // Reset form to original state
    setEditingAvailability(false);
    await loadRoomTypeCounts();
  };

  // Copy functionality handlers
  const handleShowCopyModal = async () => {
    try {
      setLoading(true);
      const accommodations = await roomCopyService.getAccommodationsWithRoomData(
        tripId,
        accommodationId,
      );
      setAvailableAccommodations(accommodations);
      setShowCopyModal(true);
    } catch (error) {
      console.error('Error loading accommodations:', error);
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

      // Copy all room data (both room type counts and room assignments)
      await roomCopyService.copyAllRoomData(selectedSourceAccommodation, accommodationId);

      // Reload the data
      await loadRoomTypeCounts();
      await loadRoomAvailability();

      // Close modals and reset
      setShowCopyModal(false);
      setShowCopyConfirmationModal(false);
      setSelectedSourceAccommodation('');
    } catch (error) {
      console.error('Error copying room data:', error);
      setError('Fout bij het kopiëren van kamerdata: ' + (error as Error).message);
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

  const getMaxOccupancyForType = (type: string) => {
    switch (type) {
      case 'tweepersoons':
        return 2;
      case 'driepersoons':
        return 3;
      case 'vierpersoons':
        return 4;
      default:
        return 1;
    }
  };

  // Filter room availability based on search query
  const filteredRoomAvailability = roomAvailability.filter((room) => {
    if (!searchQuery.trim()) {
      return true;
    }

    const searchTerm = searchQuery.toLowerCase();

    // Search in room number
    if (room.room_number.toLowerCase().includes(searchTerm)) {
      return true;
    }

    // Search in room type
    if (room.room_type.toLowerCase().includes(searchTerm)) {
      return true;
    }

    // Search in pilgrim names
    if (room.assignments && room.assignments.length > 0) {
      return room.assignments.some((assignment) => {
        const pilgrim = assignment.pilgrim;
        if (!pilgrim) {
          return false;
        }

        const fullName = `${pilgrim.voornaam || ''} ${pilgrim.achternaam || ''}`.toLowerCase();
        const firstName = (pilgrim.voornaam || '').toLowerCase();
        const lastName = (pilgrim.achternaam || '').toLowerCase();

        return (
          fullName.includes(searchTerm) ||
          firstName.includes(searchTerm) ||
          lastName.includes(searchTerm)
        );
      });
    }

    return false;
  });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white shadow">
              <div className="h-12 rounded-t-lg bg-gray-200"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 border-b border-gray-200 bg-gray-100"></div>
              ))}
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <PageContainer>
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
            <button
              onClick={() => router.back()}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
            >
              Terug
            </button>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />

      <PageContainer>
        {/* Header */}
        <div className="mb-8">
          <PageTitle title={accommodation?.hotel_name || 'Kamerindeling'} className="mb-4" />
          <div className="grid max-w-md grid-cols-2 gap-4">
            <DataField
              label="Check-in"
              value={
                accommodation?.check_in_date
                  ? new Date(accommodation.check_in_date).toLocaleDateString('nl-NL')
                  : 'Niet ingevuld'
              }
            />
            <DataField
              label="Check-out"
              value={
                accommodation?.check_out_date
                  ? new Date(accommodation.check_out_date).toLocaleDateString('nl-NL')
                  : 'Niet ingevuld'
              }
            />
          </div>
        </div>

        {/* Kamerbeschikbaarheid Section */}
        <div className="mb-6 rounded-lg bg-white p-6 shadow">
          <div className="mb-6 flex items-center gap-3">
            <SectionTitle title="Kamerbeschikbaarheid" className="mb-0" />
            {trip?.status !== 'gearchiveerd' && <EditButton onClick={handleEditAvailability} />}
          </div>

          {editingAvailability ? (
            <div className="space-y-4">
              <div className="mb-4 grid grid-cols-3 gap-4">
                <div className="font-semibold text-gray-800">Kamertype</div>
                <div className="font-semibold text-gray-800">Aantal kamers</div>
                <div className="font-semibold text-gray-800">Opmerkingen</div>
              </div>

              {roomTypes.map((roomType, index) => (
                <div key={index} className="grid grid-cols-3 gap-4">
                  <SelectField
                    value={roomType.type}
                    onChange={(value) => handleRoomTypeChange(index, 'type', value)}
                    options={roomTypeOptions}
                    placeholder="Selecteer kamertype"
                  />

                  <InputField
                    type="number"
                    min={0}
                    value={roomType.quantity}
                    onChange={(value) => handleRoomTypeChange(index, 'quantity', value)}
                    placeholder="Voer aantal in"
                  />

                  <InputField
                    type="text"
                    value={roomType.remarks}
                    onChange={(value) => handleRoomTypeChange(index, 'remarks', value)}
                    placeholder="Opmerkingen"
                  />
                </div>
              ))}

              <div className="flex justify-between">
                <button
                  onClick={handleAddRoomType}
                  className="rounded-lg border border-yellow-400 px-4 py-2 text-yellow-400 transition-colors hover:bg-yellow-50"
                >
                  + Kamertype
                </button>
                <div className="flex space-x-3">
                  <button
                    onClick={handleCancelAvailability}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-gray-600 transition-colors hover:bg-gray-50"
                  >
                    Annuleren
                  </button>
                  <button
                    onClick={handleSaveAvailability}
                    disabled={isSavingAvailability}
                    className="flex items-center rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {isSavingAvailability ? (
                      <>
                        <svg
                          className="mr-2 -ml-1 h-4 w-4 animate-spin text-gray-800"
                          xmlns="http://www.w3.org/2000/svg"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          ></circle>
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          ></path>
                        </svg>
                        Bezig...
                      </>
                    ) : (
                      'Opslaan'
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {(() => {
                console.log('=== RENDERING ROOM TYPE COUNTS ===');
                console.log('roomTypeCounts state:', roomTypeCounts);
                console.log('roomTypeCounts.length:', roomTypeCounts.length);
                return null;
              })()}
              {roomTypeCounts.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="mb-6 text-lg text-gray-500">
                    Er is nog geen kamerbeschikbaarheid ingevoerd.
                  </p>
                  {hasAccommodationsWithRoomData ? (
                    <div className="flex justify-center space-x-4">
                      <button
                        onClick={handleShowCopyModal}
                        className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-medium text-yellow-400 transition-colors hover:bg-yellow-50"
                      >
                        Overnemen van andere accommodatie
                      </button>
                      <button
                        onClick={handleEditAvailability}
                        className="rounded-lg bg-yellow-400 px-6 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500"
                      >
                        Handmatig invoeren
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="mx-8 space-y-4">
                  <div className="mb-4 grid grid-cols-12 gap-4">
                    <div className="col-span-4 text-center font-semibold text-gray-800">
                      Kamertype
                    </div>
                    <div className="col-span-3 text-center font-semibold text-gray-800">
                      Aantal kamers
                    </div>
                    <div className="col-span-5 text-center font-semibold text-gray-800">
                      Opmerkingen
                    </div>
                  </div>

                  {roomTypeCounts.map((roomTypeCount) => {
                    console.log('Rendering room type count:', roomTypeCount);
                    return (
                      <div
                        key={roomTypeCount.id}
                        className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2"
                      >
                        <div className="col-span-4 text-center text-gray-800">
                          {roomTypeCount.room_type}
                        </div>
                        <div className="col-span-3 text-center text-gray-800">
                          {roomTypeCount.count}
                        </div>
                        <div className="col-span-5 text-center text-gray-600">
                          {roomTypeCount.remarks || '-'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Kamerindeling Section */}
        <div className="mb-6 rounded-lg bg-white p-6 shadow">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <SectionTitle title="Kamerindeling" className="mb-0" />
              {roomAvailability.length > 0 && trip?.status !== 'gearchiveerd' && (
                <EditButton
                  onClick={() =>
                    router.push(
                      `/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}/bewerken`,
                    )
                  }
                />
              )}
            </div>
            <div className="flex items-center space-x-4">
              {showRoomAssignmentButton && trip?.status !== 'gearchiveerd' && (
                <button
                  onClick={handleStartRoomAssignment}
                  disabled={isAssigningRooms}
                  className="flex items-center rounded-lg bg-yellow-500 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isAssigningRooms ? (
                    <>
                      <svg
                        className="mr-2 -ml-1 h-4 w-4 animate-spin text-white"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Bezig...
                    </>
                  ) : (
                    'Kamers indelen'
                  )}
                </button>
              )}
              {roomAvailability.length > 0 && (
                <div className="flex items-center space-x-2">
                  <InputField
                    type="text"
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Zoeken"
                    className="pr-4 pl-10"
                  />
                  <svg
                    className="absolute top-2.5 left-3 h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                </div>
              )}
            </div>
          </div>

          {roomAvailability.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-lg text-gray-500">
                Er is nog geen kamerindeling uitgevoerd. Vul de kamerbeschikbaarheid in en laat
                vervolgens de kamerindeling starten.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="mb-4 grid grid-cols-12 gap-4">
                <div className="col-span-2 text-center font-semibold text-gray-800">
                  Kamernummer
                </div>
                <div className="col-span-3 text-center font-semibold text-gray-800">Kamertype</div>
                <div className="col-span-5 text-center font-semibold text-gray-800">Pelgrims</div>
                <div className="col-span-2 text-center font-semibold text-gray-800">Bezetting</div>
              </div>

              {filteredRoomAvailability.length === 0 ? (
                <div className="col-span-12 py-8 text-center">
                  <p className="text-gray-500">
                    {searchQuery.trim()
                      ? 'Geen kamers gevonden die overeenkomen met je zoekopdracht.'
                      : 'Geen kamers beschikbaar.'}
                  </p>
                </div>
              ) : (
                filteredRoomAvailability.map((room, index) => (
                  <div
                    key={room.id}
                    className="grid grid-cols-12 gap-4 border-b border-gray-100 py-2"
                  >
                    <div className="col-span-2 text-center text-gray-800">{room.room_number}</div>
                    <div className="col-span-3 text-center text-gray-800">{room.room_type}</div>
                    <div className="col-span-5 text-center text-gray-800">
                      {room.assignments?.map((assignment, idx) => (
                        <span key={assignment.id}>
                          {assignment.pilgrim?.voornaam} {assignment.pilgrim?.achternaam}
                          {idx < (room.assignments?.length || 0) - 1 ? ', ' : ''}
                        </span>
                      ))}
                    </div>
                    <div className="col-span-2 text-center text-gray-800">
                      {(() => {
                        const assignments = room.assignments || [];
                        const bedUsers = assignments.filter(
                          (a) =>
                            a.pilgrim?.room_type_booked !== null &&
                            a.pilgrim?.room_type_booked !== undefined,
                        ).length;
                        const babies = assignments.filter(
                          (a) =>
                            a.pilgrim?.room_type_booked === null ||
                            a.pilgrim?.room_type_booked === undefined,
                        ).length;
                        return (
                          <>
                            {bedUsers}/{room.max_occupancy}
                            {babies > 0 && (
                              <span className="ml-1 text-gray-500">
                                + {babies} {babies === 1 ? 'baby' : "baby's"}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Niet geplaatst in kamer Section - Only show if room data exists */}
        {roomTypeCounts.length > 0 && roomAvailability.length > 0 && (
          <div className="rounded-lg bg-white p-6 shadow">
            <SectionTitle
              title={`Niet geplaatst in kamer (${unassignedPilgrims.length})`}
              className="mb-6"
            />
            {unassignedPilgrims.length > 0 ? (
              <div className="space-y-2">
                {unassignedPilgrims.map((pilgrim, index) => {
                  const pilgrimWithReason = unassignedPilgrimsWithReasons.find(
                    (up) => up.pilgrim.id === pilgrim.id,
                  );
                  const reason = pilgrimWithReason?.reason || 'Niet toegewezen';

                  return (
                    <div
                      key={index}
                      className="flex items-center space-x-3 rounded-lg border border-gray-200 p-3"
                    >
                      <div className="flex-1">
                        <span className="text-gray-800">
                          {pilgrim.voornaam} {pilgrim.achternaam}
                        </span>
                        <div className="mt-1 text-sm text-red-600">{reason}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="py-4 text-center text-gray-500">
                Alle pelgrims zijn toegewezen aan kamers
              </p>
            )}
          </div>
        )}

        {/* Room Removal Confirmation Modal */}
        <ConfirmationModal
          isOpen={showRoomRemovalModal}
          onCancel={handleCancelRoomRemoval}
          onConfirm={handleConfirmRoomRemoval}
          title="Kamers verwijderen?"
          message={`De volgende kamers worden verwijderd: ${pendingRoomChanges?.affectedRooms?.map((room: any) => `Kamer ${room.room_number} (${room.room_type})`).join(', ') || 'Onbekend'}. ${pendingRoomChanges?.totalAffectedPilgrims || 0} pelgrims worden uit hun kamer gehaald.`}
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          isLoading={isConfirmingRemoval}
        />

        {/* Room Assignment Confirmation Modal */}
        <ConfirmationModal
          isOpen={showConfirmationModal}
          onCancel={handleCancelRoomAssignment}
          onConfirm={handleStartRoomAssignment}
          title="Kamerindeling starten?"
          message="De pelgrims zijn reeds toegevoegd en de kamerbeschikbaarheid is ingevoerd. Wil je nu de automatische kamerverdeling starten op basis van deze gegevens?"
          confirmButtonText="Start"
          cancelButtonText="Later"
          isLoading={isAssigningRooms}
        />

        {/* Copy Room Data Selection Modal */}
        <StandardModal
          isOpen={showCopyModal}
          title="Kamerdata overnemen"
          onClose={handleCancelCopy}
          showCloseButton={false}
          maxWidth="md"
        >
          <div>
            <p className="mb-6 text-center text-gray-600">
              Selecteer de accommodatie waarvan je de kamerbeschikbaarheid en kamerindeling wilt
              overnemen:
            </p>

            {availableAccommodations.length === 0 ? (
              <p className="py-8 text-center text-gray-500">
                Geen andere accommodaties met kamerdata gevonden.
              </p>
            ) : (
              <div className="mb-8 space-y-4">
                {availableAccommodations.map((accommodation) => (
                  <label
                    key={accommodation.id}
                    className="flex cursor-pointer items-center space-x-4 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50"
                  >
                    <input
                      type="radio"
                      name="sourceAccommodation"
                      value={accommodation.id}
                      checked={selectedSourceAccommodation === accommodation.id}
                      onChange={(e) => setSelectedSourceAccommodation(e.target.value)}
                      className="h-5 w-5 text-yellow-500"
                    />
                    <div className="flex-1">
                      <div className="text-lg font-semibold text-gray-800">
                        {accommodation.city}
                      </div>
                      <div className="text-gray-600">{accommodation.hotel_name}</div>
                      <div className="text-sm text-gray-500">
                        {accommodation.roomTypeCounts} kamertype(n) beschikbaar
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <div className="flex justify-center space-x-4">
              <button
                onClick={handleCancelCopy}
                disabled={copying}
                className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
              >
                Annuleren
              </button>
              <button
                onClick={handleConfirmCopy}
                disabled={copying || !selectedSourceAccommodation}
                className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Doorgaan
              </button>
            </div>
          </div>
        </StandardModal>

        {/* Copy Confirmation Modal */}
        <ConfirmationModal
          isOpen={showCopyConfirmationModal}
          onCancel={handleCancelCopy}
          onConfirm={handleCopyRoomData}
          title="Kamerdata overnemen?"
          message={`Weet je zeker dat je de kamerbeschikbaarheid en kamerindeling wilt overnemen? Bestaande kamerdata voor deze accommodatie wordt overschreven.`}
          confirmButtonText="Overnemen"
          cancelButtonText="Annuleren"
          isLoading={copying}
        />
      </PageContainer>
    </div>
  );
}
