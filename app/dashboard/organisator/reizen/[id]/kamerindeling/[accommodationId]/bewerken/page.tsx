'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import {
  roomAssignmentService,
  roomAvailabilityService,
  roomTypeCountsService,
  tripService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { RoomAssignment, RoomAvailability, TripWithDetails } from '@/lib/types';

export default function EditRoomAssignmentPage() {
  const params = useParams();
  const router = useRouter();
  const tripId = params.id as string;
  const accommodationId = params.accommodationId as string;

  const [user, setUser] = useState<any>(null);
  const [trip, setTrip] = useState<TripWithDetails | null>(null);
  const [accommodation, setAccommodation] = useState<any>(null);
  const [roomAvailability, setRoomAvailability] = useState<RoomAvailability[]>([]);
  const [unassignedPilgrims, setUnassignedPilgrims] = useState<any[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomAvailability | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editingRoomName, setEditingRoomName] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDeleteRoomModal, setShowDeleteRoomModal] = useState(false);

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
    if (user && tripId) {
      loadTrip();
    }
  }, [user, tripId]);

  useEffect(() => {
    if (trip) {
      loadRoomData();
    }
  }, [trip]);

  const loadTrip = async () => {
    try {
      const tripData = await tripService.getWithDetails(tripId);
      setTrip(tripData);

      // Check if trip is archived
      if (tripData.status === 'gearchiveerd') {
        setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
        setTimeout(() => {
          router.push(`/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}`);
        }, 2000);
        return;
      }

      // Find the specific accommodation
      const accommodationData = tripData.accommodations.find((acc) => acc.id === accommodationId);
      setAccommodation(accommodationData);
    } catch (error) {
      console.error('Error loading trip:', error);
      setError('Fout bij het laden van reisgegevens');
    }
  };

  const loadRoomData = async (showLoader: boolean = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      console.log('Loading room data (Optimized)...');

      // 1. Load basic room data
      const rooms = await roomAvailabilityService.getByAccommodationId(accommodationId);

      // 2. Load booking info separately
      const { data: bookings } = await supabase
        .from('trip_pilgrims')
        .select('pilgrim_id, room_type_booked')
        .eq('trip_id', tripId);

      const bookingMap = new Map(bookings?.map((b) => [b.pilgrim_id, b.room_type_booked]) || []);

      // 3. Merge data - maak nieuwe objecten (geen mutatie)
      const enrichedRooms = rooms.map((room) => ({
        ...room,
        assignments: room.assignments?.map((assignment: any) => {
          // Herstel de data die we uit de database query hebben gehaald
          const roomTypeBooked = bookingMap.get(assignment.pilgrim?.id) ?? null;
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

      console.log('Rooms loaded:', enrichedRooms);
      setRoomAvailability(enrichedRooms);

      // Calculate unassigned pilgrims
      const allPilgrims = trip?.pilgrims || [];
      const assignedPilgrimIds = new Set();

      enrichedRooms.forEach((room) => {
        room.assignments?.forEach((assignment: any) => {
          assignedPilgrimIds.add(assignment.pilgrim_id);
        });
      });

      const unassigned = allPilgrims.filter((pilgrim) => !assignedPilgrimIds.has(pilgrim.id));
      setUnassignedPilgrims(unassigned);

      // Select first room by default if none selected
      if (enrichedRooms.length > 0 && !selectedRoom) {
        setSelectedRoom(enrichedRooms[0]);
      } else if (selectedRoom) {
        // Refresh currently selected room
        const updatedSelected = enrichedRooms.find((r) => r.id === selectedRoom.id);
        if (updatedSelected) {
          setSelectedRoom(updatedSelected);
        }
      }
    } catch (error) {
      console.error('Error loading room data:', error);
      // Alleen error tonen als loader zichtbaar is (niet bij background reload)
      if (showLoader) {
        setError('Fout bij het laden van kamergegevens');
      }
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  };

  const loadRoomTypeCounts = async () => {
    try {
      console.log('loadRoomTypeCounts called on bewerken page.');

      // Get current room availability to recalculate counts
      const currentRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
      console.log('Current rooms for recalculation:', currentRooms);

      // Calculate actual room type counts from current rooms
      const roomTypeCounts = new Map();
      currentRooms.forEach((room) => {
        const type = room.room_type;
        roomTypeCounts.set(type, (roomTypeCounts.get(type) || 0) + 1);
      });

      console.log('Calculated room type counts:', Array.from(roomTypeCounts.entries()));

      // Force update by first deleting all existing counts, then inserting new ones
      // This ensures the counts are always correct after room deletion
      try {
        // Delete all existing room type counts for this accommodation
        const { error: deleteError } = await supabase
          .from('room_type_counts')
          .delete()
          .eq('accommodation_id', accommodationId);

        if (deleteError) {
          console.error('Error deleting existing room type counts:', deleteError);
          throw new Error(`Database error: ${deleteError.message}`);
        }
        console.log('Deleted all existing room type counts');

        // Insert new counts
        const newCounts = Array.from(roomTypeCounts.entries()).map(([type, count]) => ({
          accommodation_id: accommodationId,
          room_type: type,
          count: count,
          remarks: '',
        }));

        if (newCounts.length > 0) {
          const { data: insertedCounts, error: insertError } = await supabase
            .from('room_type_counts')
            .insert(newCounts)
            .select();

          if (insertError) {
            console.error('Error inserting room type counts:', insertError);
            throw new Error(`Database error: ${insertError.message}`);
          }
          console.log('Inserted new room type counts:', insertedCounts);
        } else {
          console.log('No room type counts to insert.');
        }
      } catch (error) {
        console.error('Error in force update of room type counts:', error);
        // Fallback to service method
        const newCounts = Array.from(roomTypeCounts.entries()).map(([type, count]) => ({
          room_type: type,
          count: count,
          remarks: '',
        }));

        if (newCounts.length > 0) {
          const result = await roomTypeCountsService.upsert(accommodationId, newCounts);
          console.log('Fallback: Updated room type counts via service:', result);
        }
      }
    } catch (error) {
      console.error('Error updating room type counts on bewerken page:', error);
    }
  };

  const handleRoomSelect = (room: RoomAvailability) => {
    setSelectedRoom(room);
    setEditingRoomName(false);
    setNewRoomName('');
  };

  const handleEditRoomName = () => {
    if (selectedRoom) {
      setNewRoomName(selectedRoom.room_number);
      setEditingRoomName(true);
    }
  };

  const handleSaveRoomName = async () => {
    if (!selectedRoom || !newRoomName.trim()) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }

    try {
      setSaving(true);

      // Update room number in database
      await roomAvailabilityService.update(selectedRoom.id, { room_number: newRoomName.trim() });

      // Reload data to get updated room information
      await loadRoomData();

      // Update selected room with fresh data
      const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
      const updatedSelectedRoom = updatedRooms.find((room) => room.id === selectedRoom.id);
      if (updatedSelectedRoom) {
        setSelectedRoom(updatedSelectedRoom);
      }

      setEditingRoomName(false);
      setNewRoomName('');
    } catch (error) {
      console.error('Error updating room name:', error);
      setError('Fout bij het bijwerken van kamernaam');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEditRoomName = () => {
    setEditingRoomName(false);
    setNewRoomName('');
  };

  const handleDeleteRoom = () => {
    setShowDeleteRoomModal(true);
  };

  const confirmDeleteRoom = async () => {
    if (!selectedRoom) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }

    try {
      setSaving(true);

      // Remove all pilgrims from the room first
      if (selectedRoom.assignments && selectedRoom.assignments.length > 0) {
        const userName =
          user?.voornaam && user?.achternaam
            ? `${user.voornaam} ${user.achternaam}`
            : 'organisator';
        const reason = `Kamer verwijderd door ${userName}`;

        for (const assignment of selectedRoom.assignments) {
          await roomAssignmentService.removePilgrimWithReason(assignment.id, reason);
        }
      }

      // Delete the room
      await roomAvailabilityService.delete(selectedRoom.id);

      // Reload data
      await loadRoomData();

      // Also reload room type counts to update availability
      console.log('Calling loadRoomTypeCounts after room deletion...');
      await loadRoomTypeCounts();
      console.log('loadRoomTypeCounts finished.');

      // Close edit mode
      setEditingRoomName(false);
      setNewRoomName('');

      // Select the first available room after deletion
      const updatedRooms = await roomAvailabilityService.getByAccommodationId(accommodationId);
      if (updatedRooms.length > 0) {
        setSelectedRoom(updatedRooms[0]);
      } else {
        setSelectedRoom(null);
      }

      setShowDeleteRoomModal(false);
    } catch (error) {
      console.error('Error deleting room:', error);
      setError('Fout bij het verwijderen van de kamer');
    } finally {
      setSaving(false);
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
      return room.assignments.some((assignment: any) => {
        const fullName =
          `${assignment.pilgrim?.voornaam || ''} ${assignment.pilgrim?.achternaam || ''}`.toLowerCase();
        return fullName.includes(searchTerm);
      });
    }

    return false;
  });

  const handleRemovePilgrim = async (assignmentId: string, pilgrimId: string) => {
    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }

    // Snapshot maken voor rollback
    const previousRooms = [...roomAvailability];
    const previousUnassigned = [...unassignedPilgrims];
    const previousSelectedRoom = selectedRoom ? { ...selectedRoom } : null;

    try {
      setSaving(true);

      // 1. Optimistic Update: Vind de assignment en pelgrim data
      const assignmentToRemove = selectedRoom?.assignments?.find((a) => a.id === assignmentId);
      if (!assignmentToRemove || !assignmentToRemove.pilgrim) {
        throw new Error('Assignment not found');
      }

      const pilgrimToUnassign = assignmentToRemove.pilgrim;

      // 2. Update Room Availability: Verwijder assignment uit de kamer
      setRoomAvailability((prev) =>
        prev.map((room) => {
          if (room.id === selectedRoom?.id) {
            return {
              ...room,
              assignments: room.assignments?.filter((a) => a.id !== assignmentId) || [],
            };
          }
          return room;
        }),
      );

      // 3. Update Unassigned Pilgrims: Voeg pelgrim toe aan unassigned lijst
      setUnassignedPilgrims((prev) => {
        // Check of pelgrim al in de lijst zit (voorkom duplicaten)
        if (prev.some((p) => p.id === pilgrimId)) {
          return prev;
        }
        return [...prev, pilgrimToUnassign];
      });

      // 4. Update Selected Room: Verwijder assignment uit selected room
      if (selectedRoom) {
        setSelectedRoom((prev) => {
          if (!prev) {
            return null;
          }
          return {
            ...prev,
            assignments: prev.assignments?.filter((a) => a.id !== assignmentId) || [],
          };
        });
      }

      // 5. API Call: Verwijder pelgrim uit database
      const userName =
        user?.voornaam && user?.achternaam ? `${user.voornaam} ${user.achternaam}` : 'organisator';
      const reason = `Handmatig uit kamer verwijderd door ${userName}`;

      await roomAssignmentService.removePilgrimWithReason(assignmentId, reason);

      // 6. Notify parent page that data has changed
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('roomDataChanged'));
      }

      // 7. Optioneel: Stil herladen op achtergrond om sync te houden (zonder loader)
      loadRoomData(false).catch((err) => {
        console.error('Background reload failed:', err);
        // Non-blocking, gebruiker ziet al de update
      });
    } catch (error) {
      console.error('Error removing pilgrim:', error);

      // Rollback bij fout
      setRoomAvailability(previousRooms);
      setUnassignedPilgrims(previousUnassigned);
      if (previousSelectedRoom) {
        setSelectedRoom(previousSelectedRoom);
      }

      setError('Fout bij het verwijderen van pelgrim');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPilgrim = async (pilgrimId: string) => {
    if (!selectedRoom) {
      return;
    }

    if (trip?.status === 'gearchiveerd') {
      setError('Kamerindeling van gearchiveerde reizen kan niet worden bewerkt');
      return;
    }

    // Check if room has space (only count bed-users, not babies)
    // First, check if the pilgrim being added is a baby
    const pilgrim = unassignedPilgrims.find((p) => p.id === pilgrimId);
    const isBaby = !pilgrim?.room_type_booked || pilgrim.room_type_booked === null;

    if (!isBaby) {
      // For non-babies, check if there's space for bed-users
      const bedUsers = (selectedRoom.assignments || []).filter(
        (a) => a.pilgrim?.room_type_booked !== null && a.pilgrim?.room_type_booked !== undefined,
      ).length;

      if (bedUsers >= selectedRoom.max_occupancy) {
        setError('Deze kamer is vol');
        return;
      }
    }
    // Babies can always be added (they don't count for occupancy)

    // Snapshot maken voor rollback
    const previousRooms = [...roomAvailability];
    const previousUnassigned = [...unassignedPilgrims];
    const previousSelectedRoom = selectedRoom ? { ...selectedRoom } : null;

    try {
      setSaving(true);

      // 1. Optimistic Update: Vind de pelgrim in unassigned lijst
      const pilgrim = unassignedPilgrims.find((p) => p.id === pilgrimId);
      if (!pilgrim) {
        throw new Error('Pilgrim not found in unassigned list');
      }

      // 2. Maak temporary assignment object (wordt later vervangen door echte ID)
      const tempAssignment = {
        id: `temp-${Date.now()}-${pilgrimId}`, // Temporary ID
        room_availability_id: selectedRoom.id,
        pilgrim_id: pilgrimId,
        assigned_at: new Date().toISOString(),
        assigned_by: null,
        pilgrim: pilgrim,
      };

      // 3. Update Unassigned Pilgrims: Verwijder pelgrim uit unassigned lijst
      setUnassignedPilgrims((prev) => prev.filter((p) => p.id !== pilgrimId));

      // 4. Update Room Availability: Voeg assignment toe aan de juiste kamer
      setRoomAvailability((prev) =>
        prev.map((room) => {
          if (room.id === selectedRoom.id) {
            return {
              ...room,
              assignments: [...(room.assignments || []), tempAssignment],
            };
          }
          return room;
        }),
      );

      // 5. Update Selected Room: Voeg assignment toe aan selected room
      setSelectedRoom((prev) => {
        if (!prev) {
          return null;
        }
        return {
          ...prev,
          assignments: [...(prev.assignments || []), tempAssignment],
        };
      });

      // 6. API Call: Voeg pelgrim toe aan database
      const assignmentResult = await roomAssignmentService.assignPilgrim({
        room_availability_id: selectedRoom.id,
        pilgrim_id: pilgrimId,
      });

      // 7. Vervang temporary assignment met echte assignment data
      if (assignmentResult) {
        setRoomAvailability((prev) =>
          prev.map((room) => {
            if (room.id === selectedRoom.id) {
              return {
                ...room,
                assignments:
                  room.assignments?.map((a) =>
                    a.id === tempAssignment.id ? assignmentResult : a,
                  ) || [],
              };
            }
            return room;
          }),
        );

        setSelectedRoom((prev) => {
          if (!prev) {
            return null;
          }
          return {
            ...prev,
            assignments:
              prev.assignments?.map((a) => (a.id === tempAssignment.id ? assignmentResult : a)) ||
              [],
          };
        });
      }

      // 8. Optioneel: Stil herladen op achtergrond om sync te houden (zonder loader)
      loadRoomData(false).catch((err) => {
        console.error('Background reload failed:', err);
        // Non-blocking, gebruiker ziet al de update
      });
    } catch (error) {
      console.error('Error adding pilgrim:', error);

      // Rollback bij fout
      setRoomAvailability(previousRooms);
      setUnassignedPilgrims(previousUnassigned);
      if (previousSelectedRoom) {
        setSelectedRoom(previousSelectedRoom);
      }

      setError('Fout bij het toevoegen van pelgrim');
    } finally {
      setSaving(false);
    }
  };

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
          <PageTitle
            title="Kamerindeling wijzigen"
            subtitle={`${accommodation?.hotel_name} - ${accommodation?.city}`}
            className="mb-0"
          />
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Main Content */}
        <div className="grid h-full grid-cols-12 gap-6">
          {/* Left Column - Room List */}
          <div className="col-span-7">
            <div className="h-full rounded-lg bg-white p-6 shadow">
              <SectionTitle title="Kamerlijst" className="mb-4" />

              {/* Search Bar */}
              <div className="relative mb-4">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Zoeken op kamernummer, kamertype of pelgrimnaam..."
                  className="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-500"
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

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="px-4 py-3 text-center font-semibold text-gray-800">Kamer</th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-800">
                        Pelgrims
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-800">
                        Bezetting
                      </th>
                      <th className="w-16 px-4 py-3 text-center font-semibold text-gray-800"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRoomAvailability.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-gray-500">
                          {searchQuery.trim()
                            ? 'Geen kamers gevonden die overeenkomen met je zoekopdracht.'
                            : 'Geen kamers beschikbaar.'}
                        </td>
                      </tr>
                    ) : (
                      filteredRoomAvailability.map((room) => (
                        <tr
                          key={room.id}
                          onClick={() => handleRoomSelect(room)}
                          className={`cursor-pointer transition-all duration-200 hover:bg-gray-50 ${
                            selectedRoom?.id === room.id ? 'bg-yellow-50' : 'bg-white'
                          }`}
                        >
                          <td className="px-4 py-3 text-center font-medium text-gray-800">
                            {room.room_number}
                          </td>
                          <td className="px-4 py-3 text-center text-gray-700">
                            {room.assignments?.map((assignment, idx) => (
                              <span key={assignment.id}>
                                {assignment.pilgrim?.voornaam} {assignment.pilgrim?.achternaam}
                                {idx < (room.assignments?.length || 0) - 1 ? ', ' : ''}
                              </span>
                            ))}
                          </td>
                          <td className="px-4 py-3 text-center text-gray-800">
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
                          </td>
                          <td className="w-16 px-4 py-3 text-center">
                            <img
                              src="/icons/Arrow_icon.png"
                              alt="Select"
                              className="mx-auto h-7 w-7"
                            />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="col-span-5">
            <div className="grid h-full grid-cols-1 gap-6">
              {/* Selected Room */}
              <div className="room-section rounded-lg bg-white px-6 pt-6 pb-3 shadow">
                <div className="mb-4 flex items-center">
                  {editingRoomName ? (
                    <div className="flex items-center space-x-1" style={{ gap: '10px' }}>
                      <input
                        type="text"
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleSaveRoomName();
                          } else if (e.key === 'Escape') {
                            handleCancelEditRoomName();
                          }
                        }}
                        onBlur={(e) => {
                          // Check if the new focus target is within the same container
                          const currentTarget = e.currentTarget;
                          const relatedTarget = e.relatedTarget as HTMLElement;

                          // If focus moves to another element within the same container, don't close edit mode
                          if (
                            relatedTarget &&
                            currentTarget.closest('.room-section')?.contains(relatedTarget)
                          ) {
                            return;
                          }

                          // Only cancel if no changes were made and focus moved outside the container
                          if (newRoomName === selectedRoom?.room_number) {
                            handleCancelEditRoomName();
                          }
                        }}
                        className="rounded border border-gray-300 px-2 py-1 text-xl font-semibold text-gray-800"
                        placeholder="Kamernaam"
                        autoFocus
                      />
                      <span
                        onClick={
                          saving || !newRoomName.trim() || newRoomName === selectedRoom?.room_number
                            ? undefined
                            : handleSaveRoomName
                        }
                        className={`font-medium transition-colors ${
                          saving || !newRoomName.trim() || newRoomName === selectedRoom?.room_number
                            ? 'cursor-not-allowed text-gray-400'
                            : 'cursor-pointer text-yellow-500 hover:text-yellow-600'
                        }`}
                        title="Opslaan"
                      >
                        Opslaan
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center space-x-2">
                      <SectionTitle
                        title={
                          selectedRoom ? `Kamer ${selectedRoom.room_number}` : 'Selecteer een kamer'
                        }
                        className="mb-0"
                      />
                      {selectedRoom && (
                        <button
                          onClick={handleEditRoomName}
                          disabled={saving}
                          className="text-gray-500 transition-colors hover:text-gray-700 disabled:opacity-50"
                          title="Kamernaam bewerken"
                        >
                          <img
                            src="/icons/Edit_icon.png"
                            alt="Bewerken"
                            className="h-[30px] w-[25px]"
                          />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {selectedRoom && (
                  <>
                    <div className="mb-4 flex items-center justify-between">
                      <span className="text-base text-gray-600">
                        {(() => {
                          const assignments = selectedRoom.assignments || [];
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
                              Bezetting: {bedUsers}/{selectedRoom.max_occupancy}
                              {babies > 0 && (
                                <span className="ml-1 text-gray-500">
                                  + {babies} {babies === 1 ? 'baby' : "baby's"}
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {selectedRoom.assignments?.map((assignment) => (
                        <div
                          key={assignment.id}
                          className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100"
                        >
                          <span className="text-gray-800">
                            {assignment.pilgrim?.voornaam} {assignment.pilgrim?.achternaam}
                          </span>
                          <button
                            onClick={() =>
                              handleRemovePilgrim(assignment.id, assignment.pilgrim_id)
                            }
                            disabled={saving}
                            className="rounded p-1 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                            title="Pelgrim uit kamer verwijderen"
                          >
                            <img
                              src="/icons/Trash_icon.png"
                              alt="Verwijderen"
                              className="h-5 w-5"
                            />
                          </button>
                        </div>
                      ))}

                      {/* Delete Room Button - Only visible in edit mode */}
                      {editingRoomName && (
                        <div style={{ marginTop: '170px' }}>
                          <button
                            onClick={handleDeleteRoom}
                            disabled={saving}
                            className="w-full rounded-lg border-2 border-red-500 bg-white p-3 font-medium text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
                          >
                            Verwijder kamer
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Unassigned Pilgrims */}
              <div className="rounded-lg bg-white p-6 shadow">
                <SectionTitle
                  title={`Niet geplaatst in kamer (${unassignedPilgrims.length})`}
                  className="mb-4"
                />

                {unassignedPilgrims.length === 0 ? (
                  <p className="py-4 text-center text-gray-500">
                    Alle pelgrims zijn toegewezen aan kamers
                  </p>
                ) : (
                  <div className="space-y-3">
                    {unassignedPilgrims.map((pilgrim) => (
                      <div
                        key={pilgrim.id}
                        className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100"
                      >
                        <span className="text-gray-800">
                          {pilgrim.voornaam} {pilgrim.achternaam}
                        </span>
                        <button
                          onClick={() => handleAddPilgrim(pilgrim.id)}
                          disabled={
                            saving ||
                            !selectedRoom ||
                            (() => {
                              // Check if room is full (only for non-babies)
                              const isBaby =
                                !pilgrim.room_type_booked || pilgrim.room_type_booked === null;
                              if (isBaby) {
                                return false;
                              } // Babies can always be added
                              const bedUsers = (selectedRoom.assignments || []).filter(
                                (a) =>
                                  a.pilgrim?.room_type_booked !== null &&
                                  a.pilgrim?.room_type_booked !== undefined,
                              ).length;
                              return bedUsers >= selectedRoom.max_occupancy;
                            })()
                          }
                          className="rounded p-1 text-green-500 transition-colors hover:bg-green-50 hover:text-green-700 disabled:cursor-not-allowed disabled:opacity-50"
                          title={
                            !selectedRoom
                              ? 'Selecteer eerst een kamer'
                              : (() => {
                                  const isBaby =
                                    !pilgrim.room_type_booked || pilgrim.room_type_booked === null;
                                  if (isBaby) {
                                    return 'Baby toevoegen aan kamer';
                                  }
                                  const bedUsers = (selectedRoom.assignments || []).filter(
                                    (a) =>
                                      a.pilgrim?.room_type_booked !== null &&
                                      a.pilgrim?.room_type_booked !== undefined,
                                  ).length;
                                  return bedUsers >= selectedRoom.max_occupancy
                                    ? 'Kamer is vol'
                                    : 'Pelgrim toevoegen aan kamer';
                                })()
                          }
                        >
                          <img src="/icons/Plus_icon.png" alt="Toevoegen" className="h-5 w-5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </PageContainer>

      {/* Delete Room Confirmation Modal */}
      {showDeleteRoomModal && selectedRoom && (
        <ConfirmationModal
          isOpen={showDeleteRoomModal}
          onCancel={() => setShowDeleteRoomModal(false)}
          onConfirm={confirmDeleteRoom}
          title="Kamer verwijderen"
          message={
            selectedRoom.assignments && selectedRoom.assignments.length > 0
              ? `Weet je zeker dat je kamer ${selectedRoom.room_number} wilt verwijderen? De ${selectedRoom.assignments.length} pelgrim(s) in deze kamer worden uit de kamer verwijderd.`
              : `Weet je zeker dat je kamer ${selectedRoom.room_number} wilt verwijderen?`
          }
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          isLoading={saving}
        />
      )}
    </div>
  );
}
