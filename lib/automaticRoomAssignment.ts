import { supabase } from '../src/lib/supabase/client';

// ==========================================
// Types & Interfaces
// ==========================================

export interface PilgrimForAssignment {
  id: string;
  booking_number: string;
  first_name: string;
  last_name: string;
  gender: 'man' | 'vrouw';
  room_type_booked: string; // bijv. '2-persoons', '4-persoons'
  trip_id: string;
}

export interface RoomDefinition {
  id: string;
  room_number: string;
  room_type: string; // bijv. '2-persoons'
  capacity: number;
  gender_lock: 'man' | 'vrouw' | 'mixed' | null; // Huidige status van de kamer
  is_locked: boolean; // Als true, mag er niemand meer bij (bv bij gemengd koppel)
  occupants: string[]; // Lijst met pilgrim IDs
}

interface BookingGroup {
  booking_number: string;
  pilgrims: PilgrimForAssignment[];
  gender_composition: 'man' | 'vrouw' | 'mixed';
  original_size: number;
}

interface AssignmentResult {
  pilgrim_id: string;
  room_availability_id: string;
}

// ==========================================
// Service Class
// ==========================================

export class AutomaticRoomAssignmentService {
  private accommodationId: string;
  private tripId: string;
  private assignedBy: string;

  constructor(accommodationId: string, tripId: string, assignedBy: string) {
    this.accommodationId = accommodationId;
    this.tripId = tripId;
    this.assignedBy = assignedBy;
  }

  /**
   * Main entry point: Voert de volledige toewijzing uit
   */
  async execute() {
    console.time('AutoAssignment');
    console.log('🚀 Starting In-Memory Automatic Room Assignment...');

    try {
      // Stap 1: Haal alle data op (Rooms, Pilgrims, Existing Assignments)
      const [rooms, pilgrims, existingAssignments] = await Promise.all([
        this.fetchRooms(),
        this.fetchPilgrims(),
        this.fetchExistingAssignments(),
      ]);

      console.log(`📊 Data Loaded: ${rooms.length} rooms, ${pilgrims.length} pilgrims total.`);

      // Stap 2: Filter pelgrims die al een kamer hebben
      const assignedPilgrimIds = new Set(existingAssignments.map((a) => a.pilgrim_id));
      const unassignedPilgrims = pilgrims.filter((p) => !assignedPilgrimIds.has(p.id));

      if (unassignedPilgrims.length === 0) {
        console.log('✅ No unassigned pilgrims found.');
        return {
          success: true,
          message: 'Geen nieuwe pelgrims om in te delen.',
          assignedPilgrims: 0,
          unassignedPilgrims: [],
          unassignedPilgrimsWithReasons: [],
          rooms: [],
          errors: [],
        };
      }

      // Stap 2.5: Splits pelgrims in standard en baby's
      const standardPilgrims = unassignedPilgrims.filter(
        (p) => p.room_type_booked !== null && p.room_type_booked !== undefined,
      );
      const babyPilgrims = unassignedPilgrims.filter(
        (p) => p.room_type_booked === null || p.room_type_booked === undefined,
      );

      console.log(
        `🧩 Processing ${standardPilgrims.length} standard pilgrims and ${babyPilgrims.length} babies...`,
      );

      // Stap 3: Pre-process de kamers (wat is de huidige status?)
      // We bouwen een in-memory representatie van de kamers
      const roomState = this.buildRoomState(rooms, existingAssignments, pilgrims);

      // Stap 4: Run het algoritme (alleen op standard pilgrims)
      const newAssignments: AssignmentResult[] = [];

      // We groeperen de pelgrims eerst per gewenst kamertype (alleen standard pilgrims)
      const pilgrimsByRoomType = this.groupPilgrimsByRoomType(standardPilgrims);

      for (const [roomType, typePilgrims] of Object.entries(pilgrimsByRoomType)) {
        this.processRoomType(roomType, typePilgrims, roomState, newAssignments);
      }

      // Stap 5: Assign Babies (na alle standard assignments)
      if (babyPilgrims.length > 0) {
        console.log(`👶 Processing ${babyPilgrims.length} babies...`);
        this.assignBabies(babyPilgrims, newAssignments, existingAssignments, pilgrims);
      }

      // Stap 5: Sla resultaten op in bulk
      if (newAssignments.length > 0) {
        await this.saveAssignments(newAssignments);
        console.log(`💾 Saved ${newAssignments.length} new assignments to database.`);
      } else {
        console.log('⚠️ Algorithm finished but no suitable rooms found for remaining pilgrims.');
      }

      console.timeEnd('AutoAssignment');

      // Calculate unassigned pilgrims (only count standard pilgrims, babies are always assigned if co-travelers have room)
      const totalProcessed = standardPilgrims.length + babyPilgrims.length;
      const unassignedCount = totalProcessed - newAssignments.length;

      return {
        success: true,
        assignedPilgrims: newAssignments.length,
        unassignedPilgrims: [], // Empty array for now (could be populated with actual unassigned pilgrims if needed)
        unassignedPilgrimsWithReasons: [], // Empty array for now
        rooms: [], // Empty array for now (could be populated with room data if needed)
        errors: [],
      };
    } catch (error: any) {
      console.error('❌ Error in AutomaticRoomAssignmentService:', error);
      throw error;
    }
  }

  // ==========================================
  // Core Logic (The Algorithm)
  // ==========================================

  /**
   * Verwerkt één specifiek kamertype (bv "4-persoons")
   * Probeert groepen pelgrims te matchen aan kamers van dit type.
   */
  private processRoomType(
    roomType: string,
    pilgrims: PilgrimForAssignment[],
    rooms: RoomDefinition[],
    results: AssignmentResult[],
  ) {
    // 1. Filter kamers die matchen met dit type
    const eligibleRooms = rooms.filter((r) => r.room_type === roomType);

    // 2. Groepeer pelgrims op booking (we willen ze bij elkaar houden)
    const groups = this.createBookingGroups(pilgrims);

    // Sorteer groepen: Grote groepen eerst (Bin Packing heuristiek)
    groups.sort((a, b) => b.pilgrims.length - a.pilgrims.length);

    // 3. Loop door de groepen en wijs toe
    for (const group of groups) {
      this.assignGroupToRoom(group, eligibleRooms, results);
    }
  }

  /**
   * Probeert een specifieke groep in een kamer te plaatsen.
   * Als de groep te groot is, wordt hij gesplitst.
   */
  private assignGroupToRoom(
    group: BookingGroup,
    rooms: RoomDefinition[],
    results: AssignmentResult[],
  ) {
    if (group.pilgrims.length === 0) {return;}

    // Zoek een kamer
    const bestRoom = this.findBestRoomForGroup(group, rooms);

    if (!bestRoom) {
      // Geen kamer gevonden waar de HELE groep in past.
      // Als de groep groter is dan de max capaciteit van dit kamertype, MOETEN we splitsen.
      // Of als er alleen nog restplekjes zijn verspreid over kamers.

      // Check of er uberhaupt een kamer is van dit type die niet op slot zit
      const anyRoom = rooms.find(
        (r) =>
          !r.is_locked && (r.gender_lock === null || r.gender_lock === group.gender_composition),
      );

      if (anyRoom && group.pilgrims.length > 0) {
        // We splitsen de groep: Pak zoveel mensen als er in de eerste beschikbare kamer passen
        // Of pak 1 persoon als we aan het opvullen zijn.
        // Simpele strategie: Haal 1 persoon eraf, maak een nieuwe mini-group, en probeer opnieuw.
        // Dit is recursief.

        const subGroupPilgrims = group.pilgrims.slice(0, 1); // Pak de eerste
        const remainingPilgrims = group.pilgrims.slice(1); // De rest

        const subGroup: BookingGroup = {
          ...group,
          pilgrims: subGroupPilgrims,
          // Gender composition blijft gelijk of wordt specifieker (maar voor recursie houden we original)
        };

        // Probeer de subgroup te plaatsen
        const placed = this.findBestRoomForGroup(subGroup, rooms);
        if (placed) {
          this.commitAssignment(subGroup, placed, results);

          // Ga door met de rest
          const remainingGroup: BookingGroup = { ...group, pilgrims: remainingPilgrims };
          this.assignGroupToRoom(remainingGroup, rooms, results);
        }
      }
      return;
    }

    // Wel een kamer gevonden!
    this.commitAssignment(group, bestRoom, results);
  }

  /**
   * Zoekt de beste kamer voor een groep.
   * Regels:
   * 1. Moet genoeg vrije plekken hebben.
   * 2. Gender moet kloppen (of kamer is leeg).
   * 3. Voorkeur voor kamers die al deels gevuld zijn (om versnippering te voorkomen),
   * MAAR alleen als de gender matcht.
   */
  private findBestRoomForGroup(
    group: BookingGroup,
    rooms: RoomDefinition[],
  ): RoomDefinition | null {
    // Filter op capaciteit en regels
    const candidates = rooms.filter((room) => {
      const freeSpace = room.capacity - room.occupants.length;
      if (freeSpace < group.pilgrims.length) {return false;} // Past niet
      if (room.is_locked) {return false;} // Kamer is 'private' (bv mixed couple)

      // Gender check
      if (room.occupants.length === 0) {return true;} // Lege kamer = altijd goed

      // Als kamer al bezet is, moet gender matchen
      if (group.gender_composition === 'mixed') {return false;} // Mixed groep mag nooit bij anderen
      if (room.gender_lock !== group.gender_composition) {return false;} // Mismatch man/vrouw

      return true;
    });

    if (candidates.length === 0) {return null;}

    // Sorteer kandidaten:
    // 1. Kamers die al bezet zijn (vullen = efficiëntie)
    // 2. Lege kamers
    candidates.sort((a, b) => {
      const aOccupied = a.occupants.length > 0 ? 1 : 0;
      const bOccupied = b.occupants.length > 0 ? 1 : 0;
      return bOccupied - aOccupied; // Eerst bezette kamers
    });

    return candidates[0];
  }

  /**
   * Voert de toewijzing door in de in-memory state en results array.
   */
  private commitAssignment(group: BookingGroup, room: RoomDefinition, results: AssignmentResult[]) {
    // Update de kamer state
    group.pilgrims.forEach((p) => {
      room.occupants.push(p.id);
      results.push({
        pilgrim_id: p.id,
        room_availability_id: room.id,
      });
    });

    // Update Gender Lock status
    if (group.gender_composition === 'mixed') {
      room.gender_lock = 'mixed';
      room.is_locked = true; // Mixed = Niemand erbij!
    } else {
      room.gender_lock = group.gender_composition; // 'man' of 'vrouw'
      // Kamer blijft open (is_locked = false) voor anderen van zelfde geslacht,
      // tenzij hij vol is (dat checkt de capaciteitscheck later)
    }
  }

  // ==========================================
  // Baby Assignment Logic
  // ==========================================

  /**
   * Wijs baby's toe aan dezelfde kamer als hun medereizigers (ouders).
   * Baby's tellen niet mee voor occupancy.
   */
  private assignBabies(
    babyPilgrims: PilgrimForAssignment[],
    newAssignments: AssignmentResult[],
    existingAssignments: any[],
    allPilgrims: PilgrimForAssignment[],
  ) {
    // Maak een lookup map voor booking_number -> room_availability_id
    // Combineer zowel nieuwe als bestaande assignments
    const bookingToRoomMap = new Map<string, string>();

    // Eerst: kijk in bestaande assignments
    existingAssignments.forEach((assignment) => {
      // Vind de pelgrim die bij deze assignment hoort
      const pilgrim = allPilgrims.find((p) => p.id === assignment.pilgrim_id);
      if (pilgrim && pilgrim.booking_number) {
        // Als deze booking nog geen kamer heeft, sla hem op
        if (!bookingToRoomMap.has(pilgrim.booking_number)) {
          bookingToRoomMap.set(pilgrim.booking_number, assignment.room_availability_id);
        }
      }
    });

    // Dan: kijk in nieuwe assignments
    newAssignments.forEach((assignment) => {
      // Vind de pelgrim die bij deze assignment hoort
      const pilgrim = allPilgrims.find((p) => p.id === assignment.pilgrim_id);
      if (pilgrim && pilgrim.booking_number) {
        // Als deze booking nog geen kamer heeft, sla hem op
        if (!bookingToRoomMap.has(pilgrim.booking_number)) {
          bookingToRoomMap.set(pilgrim.booking_number, assignment.room_availability_id);
        }
      }
    });

    // Wijs nu baby's toe aan dezelfde kamer als hun medereizigers
    babyPilgrims.forEach((baby) => {
      const bookingNumber = baby.booking_number || 'unknown_' + baby.id;
      const roomId = bookingToRoomMap.get(bookingNumber);

      if (roomId) {
        // Medereizigers hebben een kamer, wijs baby toe aan dezelfde kamer
        newAssignments.push({
          pilgrim_id: baby.id,
          room_availability_id: roomId,
        });
        console.log(
          `👶 Assigned baby ${baby.first_name} ${baby.last_name} to room (booking: ${bookingNumber})`,
        );
      } else {
        console.log(
          `⚠️ Baby ${baby.first_name} ${baby.last_name} has no co-travelers with room assignment (booking: ${bookingNumber})`,
        );
      }
    });
  }

  // ==========================================
  // Helper Methods
  // ==========================================

  private groupPilgrimsByRoomType(pilgrims: PilgrimForAssignment[]) {
    const map: Record<string, PilgrimForAssignment[]> = {};
    pilgrims.forEach((p) => {
      if (!p.room_type_booked) {return;} // Skip als geen voorkeur
      if (!map[p.room_type_booked]) {map[p.room_type_booked] = [];}
      map[p.room_type_booked].push(p);
    });
    return map;
  }

  private createBookingGroups(pilgrims: PilgrimForAssignment[]): BookingGroup[] {
    const map: Record<string, PilgrimForAssignment[]> = {};

    // Group by booking number
    pilgrims.forEach((p) => {
      const key = p.booking_number || 'unknown_' + p.id;
      if (!map[key]) {map[key] = [];}
      map[key].push(p);
    });

    return Object.entries(map).map(([bookingNum, members]) => {
      const hasMan = members.some((p) => p.gender === 'man');
      const hasWoman = members.some((p) => p.gender === 'vrouw');
      let composition: 'man' | 'vrouw' | 'mixed' = 'man';
      if (hasMan && hasWoman) {composition = 'mixed';}
      else if (hasWoman) {composition = 'vrouw';}

      return {
        booking_number: bookingNum,
        pilgrims: members,
        gender_composition: composition,
        original_size: members.length,
      };
    });
  }

  private buildRoomState(
    roomsData: any[],
    existingAssignments: any[],
    allPilgrims: PilgrimForAssignment[],
  ): RoomDefinition[] {
    // Maak een lookup map voor pilgrims om gender te vinden van reeds geplaatste mensen
    const pilgrimMap = new Map(allPilgrims.map((p) => [p.id, p]));

    return roomsData.map((r) => {
      const occupants = existingAssignments
        .filter((a) => a.room_availability_id === r.id)
        .map((a) => a.pilgrim_id);

      // Bepaal huidige gender status van de kamer
      let genderLock: 'man' | 'vrouw' | 'mixed' | null = null;
      let isLocked = false;

      if (occupants.length > 0) {
        const occupantGenders = occupants.map((id) => pilgrimMap.get(id)?.gender).filter(Boolean);
        const hasMan = occupantGenders.includes('man');
        const hasWoman = occupantGenders.includes('vrouw');

        if (hasMan && hasWoman) {
          genderLock = 'mixed';
          isLocked = true; // Bestaande mixed kamer zit op slot
        } else if (hasWoman) {
          genderLock = 'vrouw';
        } else if (hasMan) {
          genderLock = 'man';
        }
      }

      return {
        id: r.id,
        room_number: r.room_number,
        room_type: r.room_type,
        capacity: r.capacity || this.parseCapacity(r.room_type),
        gender_lock: genderLock,
        is_locked: isLocked,
        occupants: occupants,
      };
    });
  }

  private parseCapacity(roomType: string): number {
    if (!roomType) {return 0;}
    const match = roomType.match(/(\d+)/);
    return match ? parseInt(match[1]) : 0;
  }

  // ==========================================
  // Data Access Layer
  // ==========================================

  private async fetchRooms() {
    const { data, error } = await supabase
      .from('room_availability')
      .select('id, room_number, room_type')
      .eq('accommodation_id', this.accommodationId);

    if (error) {throw new Error(`Fetch Rooms Error: ${error.message}`);}
    return data || [];
  }

  private async fetchPilgrims(): Promise<PilgrimForAssignment[]> {
    // We halen data uit trip_pilgrims en joinen met pilgrims tabel voor naam/gender
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .select(
        `
        pilgrim_id,
        booking_number,
        room_type_booked,
        pilgrims!inner (
          id,
          voornaam,
          achternaam,
          geslacht
        )
      `,
      )
      .eq('trip_id', this.tripId);

    if (error) {throw new Error(`Fetch Pilgrims Error: ${error.message}`);}

    return (data || []).map((tp: any) => ({
      id: tp.pilgrim_id,
      booking_number: tp.booking_number,
      first_name: tp.pilgrims.voornaam,
      last_name: tp.pilgrims.achternaam,
      gender: (tp.pilgrims.geslacht || 'man').toLowerCase() as 'man' | 'vrouw',
      room_type_booked: tp.room_type_booked,
      trip_id: this.tripId,
    }));
  }

  private async fetchExistingAssignments() {
    // Haal alle assignments op die bij deze accommodatie horen
    // Dit vergt een join via room_availability
    const { data, error } = await supabase
      .from('room_assignments')
      .select('pilgrim_id, room_availability_id, room_availability!inner(accommodation_id)')
      .eq('room_availability.accommodation_id', this.accommodationId);

    if (error) {throw new Error(`Fetch Assignments Error: ${error.message}`);}
    return data || [];
  }

  private async saveAssignments(assignments: AssignmentResult[]) {
    if (assignments.length === 0) {return;}

    const inserts = assignments.map((a) => ({
      room_availability_id: a.room_availability_id,
      pilgrim_id: a.pilgrim_id,
      assigned_by: this.assignedBy,
    }));

    const { error } = await supabase.from('room_assignments').insert(inserts);

    if (error) {throw new Error(`Save Assignments Error: ${error.message}`);}
  }
}

// Export a convenience function
export async function performAutomaticRoomAssignment(
  accommodationId: string,
  tripId: string,
  assignedBy: string,
) {
  const service = new AutomaticRoomAssignmentService(accommodationId, tripId, assignedBy);
  return await service.execute();
}
