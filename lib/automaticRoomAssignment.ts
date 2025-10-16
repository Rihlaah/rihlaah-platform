// ============================================
// Automatic Room Assignment Service
// ============================================
// This service implements the business rules for automatic room assignment
// based on booking information, gender, and room type preferences.

import { supabase } from './supabaseClient'
import type { PilgrimForRoomAssignment, RoomAvailability, RoomAssignment } from './types'
import { unassignedPilgrimReasonsService } from './database'

// Types for internal processing
interface BookingGroup {
  booking_number: string
  pilgrims: PilgrimForRoomAssignment[]
  co_bookers_together: boolean
}

interface RoomTypeGroup {
  room_type: '2-persoons' | '3-persoons' | '4-persoons'
  pilgrims: PilgrimForRoomAssignment[]
  gender?: 'man' | 'vrouw'
  booking_number?: string
}

interface UnassignedPilgrim {
  pilgrim: PilgrimForRoomAssignment
  reason: string
}

interface RoomAssignmentResult {
  success: boolean
  assignedPilgrims: number
  unassignedPilgrims: PilgrimForRoomAssignment[]
  unassignedPilgrimsWithReasons: UnassignedPilgrim[]
  rooms: RoomAvailability[]
  errors: string[]
}

interface RemainingPilgrim {
  pilgrim: PilgrimForRoomAssignment
  type: 'JA-restant' | 'NEE-restant'
  booking_number?: string
  gender?: 'man' | 'vrouw'
  room_type: '2-persoons' | '3-persoons' | '4-persoons'
  reason?: string
}

export class AutomaticRoomAssignmentService {
  private accommodationId: string
  private tripId: string
  private assignedBy: string

  constructor(accommodationId: string, tripId: string, assignedBy: string) {
    
    this.accommodationId = accommodationId
    this.tripId = tripId
    this.assignedBy = assignedBy
  }

  /**
   * Main method to perform automatic room assignment
   */
  async assignRooms(): Promise<RoomAssignmentResult> {
    console.log('🏠 Starting automatic room assignment for accommodation:', this.accommodationId)
    
    try {
      // Step 1: Get all pilgrims for this trip with room assignment data
      const pilgrims = await this.getPilgrimsForTrip()
      console.log(`📊 Found ${pilgrims.length} pilgrims for room assignment`)
      

      // Step 2: Get available rooms
      const availableRooms = await this.getAvailableRooms()
      console.log(`🏨 Found ${availableRooms.length} available rooms`)

      // Step 3: Clear existing assignments
      await this.clearExistingAssignments()

      // Step 4: Group pilgrims by booking
      const bookingGroups = this.groupPilgrimsByBooking(pilgrims)
      console.log(`📦 Created ${bookingGroups.length} booking groups`)
      

      // Step 5: Process each booking group
      const remainingPilgrims: RemainingPilgrim[] = []
      const createdRooms: RoomAvailability[] = []

      for (const booking of bookingGroups) {
        console.log(`\n🔄 Processing booking: ${booking.booking_number}`)
        const result = await this.processBookingGroup(booking, availableRooms, createdRooms)
        remainingPilgrims.push(...result.remaining)
      }

      // Step 6: Fill remaining pilgrims
      console.log(`\n🔄 Filling ${remainingPilgrims.length} remaining pilgrims`)
      const finalRemainingPilgrims = await this.fillRemainingPilgrims(remainingPilgrims, availableRooms, createdRooms)
      
      // Step 7: Get final unassigned pilgrims (combine database unassigned with remaining pilgrims)
      const databaseUnassignedPilgrims = await this.getUnassignedPilgrims()
      const unassignedPilgrims = [
        ...databaseUnassignedPilgrims, 
        ...finalRemainingPilgrims
          .filter(rp => rp.pilgrim !== undefined && rp.pilgrim !== null)
          .map(rp => rp.pilgrim)
      ]
      
      // Create unassigned pilgrims with reasons and save to database
      
      // Clear existing reasons for this accommodation
      await unassignedPilgrimReasonsService.deleteByAccommodationId(this.accommodationId)
      
      const unassignedPilgrimsWithReasons: UnassignedPilgrim[] = []
      
      // Process database unassigned pilgrims
      for (const pilgrim of databaseUnassignedPilgrims.filter(p => p !== undefined && p !== null)) {
        const reason = 'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'
        
        if (!pilgrim.id) {
          console.error(`❌ ERROR: Database unassigned pilgrim ${pilgrim.voornaam} ${pilgrim.achternaam} has null/undefined ID. Skipping.`)
          continue
        }
        
        await unassignedPilgrimReasonsService.create({
          pilgrim_id: pilgrim.id,
          accommodation_id: this.accommodationId,
          reason,
          created_by: this.assignedBy
        })
        unassignedPilgrimsWithReasons.push({ pilgrim, reason })
      }
      
      // Process final remaining pilgrims
      for (const rp of finalRemainingPilgrims.filter(rp => rp.pilgrim !== undefined && rp.pilgrim !== null)) {
        const reason = rp.reason || 'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'
        
        if (!rp.pilgrim.id) {
          console.error(`❌ ERROR: Final remaining pilgrim ${rp.pilgrim.voornaam} ${rp.pilgrim.achternaam} has null/undefined ID. Skipping.`)
          continue
        }
        
        await unassignedPilgrimReasonsService.create({
          pilgrim_id: rp.pilgrim.id,
          accommodation_id: this.accommodationId,
          reason,
          created_by: this.assignedBy
        })
        unassignedPilgrimsWithReasons.push({ pilgrim: rp.pilgrim, reason })
      }
      

      console.log(`✅ Room assignment completed. Assigned: ${pilgrims.length - unassignedPilgrims.length}, Unassigned: ${unassignedPilgrims.length}`)

      // Step 8: Post-processing optimization to improve family cohesion
      // DISABLED: The optimization is causing more problems than it solves
      // console.log(`\n🔧 Starting post-processing optimization...`)
      // await this.optimizeRoomAssignments(this.accommodationId)

      const result = {
        success: true,
        assignedPilgrims: pilgrims.length - unassignedPilgrims.length,
        unassignedPilgrims,
        unassignedPilgrimsWithReasons,
        rooms: [...availableRooms, ...createdRooms],
        errors: []
      }
      
      return result

    } catch (error) {
      console.error('❌ Error in automatic room assignment:', error)
      return {
        success: false,
        assignedPilgrims: 0,
        unassignedPilgrims: [],
        unassignedPilgrimsWithReasons: [],
        rooms: [],
        errors: [error instanceof Error ? error.message : 'Unknown error occurred']
      }
    }
  }

  /**
   * Get all pilgrims for this trip with room assignment data
   */
  private async getPilgrimsForTrip(): Promise<PilgrimForRoomAssignment[]> {
    
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .select(`
        *,
        pilgrim:pilgrims(*)
      `)
      .eq('trip_id', this.tripId)

    if (error) {
      throw new Error(`Failed to fetch pilgrims: ${error.message}`)
    }


    const pilgrims = (data || []).map(tp => {
      
      const pilgrim = {
        ...tp.pilgrim,
        booking_number: tp.booking_number,
        co_bookers_together: tp.co_bookers_together,
        room_type_booked: tp.room_type_booked
      }
      
      
      return pilgrim
    })

    pilgrims.forEach((pilgrim, index) => {
    })

    return pilgrims
  }

  /**
   * Get available rooms for this accommodation
   */
  private async getAvailableRooms(): Promise<RoomAvailability[]> {
    
    const { data, error } = await supabase
      .from('room_availability')
      .select('*')
      .eq('accommodation_id', this.accommodationId)
      .eq('is_available', true)
      .order('room_number')

    if (error) {
      throw new Error(`Failed to fetch rooms: ${error.message}`)
    }

    data?.forEach((room, index) => {
    })

    return data || []
  }

  /**
   * Get all rooms of a specific type for this accommodation
   */
  private async getAllRoomsOfType(roomType: string): Promise<RoomAvailability[]> {
    
    const { data, error } = await supabase
      .from('room_availability')
      .select('*')
      .eq('accommodation_id', this.accommodationId)
      .eq('room_type', roomType)
      .eq('is_available', true)
      .order('room_number')

    if (error) {
      throw new Error(`Failed to fetch rooms of type ${roomType}: ${error.message}`)
    }

    data?.forEach((room, index) => {
    })

    return data || []
  }

  /**
   * Get all available rooms for this accommodation (regardless of type)
   */
  private async getAllAvailableRooms(): Promise<RoomAvailability[]> {
    
    const { data, error } = await supabase
      .from('room_availability')
      .select('*')
      .eq('accommodation_id', this.accommodationId)
      .eq('is_available', true)
      .order('room_number')

    if (error) {
      throw new Error(`Failed to fetch all available rooms: ${error.message}`)
    }

    data?.forEach((room, index) => {
    })

    return data || []
  }

  /**
   * Clear existing room assignments for this accommodation
   */
  private async clearExistingAssignments(): Promise<void> {
    
    // Get all room assignments for this accommodation
    const { data: assignments, error: fetchError } = await supabase
      .from('room_assignments')
      .select(`
        id,
        room_availability!inner(accommodation_id)
      `)
      .eq('room_availability.accommodation_id', this.accommodationId)

    if (fetchError) {
      throw new Error(`Failed to fetch existing assignments: ${fetchError.message}`)
    }


    if (assignments && assignments.length > 0) {
      const assignmentIds = assignments.map(a => a.id)
      
      const { error: deleteError } = await supabase
        .from('room_assignments')
        .delete()
        .in('id', assignmentIds)

      if (deleteError) {
        throw new Error(`Failed to clear existing assignments: ${deleteError.message}`)
      }

      console.log(`🗑️ Cleared ${assignmentIds.length} existing room assignments`)
    }
  }

  /**
   * Group pilgrims by booking number
   */
  private groupPilgrimsByBooking(pilgrims: PilgrimForRoomAssignment[]): BookingGroup[] {
    pilgrims.forEach((pilgrim, index) => {
    })
    
    const bookingMap = new Map<string, PilgrimForRoomAssignment[]>()

    for (const pilgrim of pilgrims) {
      const bookingNumber = pilgrim.booking_number || `individual_${pilgrim.id}`
      
      if (!bookingMap.has(bookingNumber)) {
        bookingMap.set(bookingNumber, [])
      }
      bookingMap.get(bookingNumber)!.push(pilgrim)
    }

    const bookingGroups = Array.from(bookingMap.entries()).map(([booking_number, pilgrims]) => {
      // Validate that all pilgrims in the same booking have the same co_bookers_together value
      const coBookersTogether = pilgrims[0]?.co_bookers_together || false
      const inconsistentPilgrims = pilgrims.filter(p => p.co_bookers_together !== coBookersTogether)
      
      if (inconsistentPilgrims.length > 0) {
        console.warn(`⚠️ Warning: Pilgrims in booking ${booking_number} have inconsistent co_bookers_together values. Using ${coBookersTogether} for all.`)
      }
      
      return {
        booking_number,
        pilgrims,
        co_bookers_together: coBookersTogether
      }
    })
    
    bookingGroups.forEach((group, index) => {
    })
    
    return bookingGroups
  }

  /**
   * Process a single booking group
   */
  private async processBookingGroup(
    booking: BookingGroup, 
    availableRooms: RoomAvailability[], 
    createdRooms: RoomAvailability[]
  ): Promise<{ remaining: RemainingPilgrim[] }> {

    const remaining: RemainingPilgrim[] = []

    if (booking.co_bookers_together) {
      // Rule A.1: Co-bookers together = JA
      const result = await this.processCoBookersTogether(booking, availableRooms, createdRooms)
      remaining.push(...result.remaining)
    } else {
      // Rule A.2: Co-bookers together = NEE
      const result = await this.processCoBookersSeparate(booking, availableRooms, createdRooms)
      remaining.push(...result.remaining)
    }

    remaining.forEach((rp, index) => {
    })

    return { remaining }
  }

  /**
   * Process co-bookers who want to be together
   */
  private async processCoBookersTogether(
    booking: BookingGroup,
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[]
  ): Promise<{ remaining: RemainingPilgrim[] }> {
    
    const remaining: RemainingPilgrim[] = []

    // Group by room type booked
    const roomTypeGroups = this.groupByRoomType(booking.pilgrims)

    for (const group of roomTypeGroups) {
      const result = await this.fillRoomsForGroup(group, availableRooms, createdRooms, true)
      
      const remainingItems = result.remaining.map(p => ({
        pilgrim: p,
        type: 'JA-restant' as const,
        booking_number: booking.booking_number,
        room_type: group.room_type
      }))
      
      remaining.push(...remainingItems)
    }

    return { remaining }
  }

  /**
   * Process co-bookers who want to be separate
   */
  private async processCoBookersSeparate(
    booking: BookingGroup,
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[]
  ): Promise<{ remaining: RemainingPilgrim[] }> {
    
    const remaining: RemainingPilgrim[] = []

    // Split by gender first
    const malePilgrims = booking.pilgrims.filter(p => p.geslacht === 'man')
    const femalePilgrims = booking.pilgrims.filter(p => p.geslacht === 'vrouw')
    

    // Process each gender separately
    for (const pilgrims of [malePilgrims, femalePilgrims]) {
      if (pilgrims.length === 0) continue

      const gender = pilgrims[0].geslacht
      
      const roomTypeGroups = this.groupByRoomType(pilgrims)

      for (const group of roomTypeGroups) {
        const result = await this.fillRoomsForGroup(group, availableRooms, createdRooms, false)
        
        const remainingItems = result.remaining.map(p => ({
          pilgrim: p,
          type: 'NEE-restant' as const,
          booking_number: booking.booking_number,
          gender,
          room_type: group.room_type
        }))
        
        remaining.push(...remainingItems)
      }
    }

    return { remaining }
  }

  /**
   * Group pilgrims by room type booked
   */
  private groupByRoomType(pilgrims: PilgrimForRoomAssignment[]): RoomTypeGroup[] {
    pilgrims.forEach((pilgrim, index) => {
    })
    
    const groups = new Map<string, PilgrimForRoomAssignment[]>()

    for (const pilgrim of pilgrims) {
      const roomType = pilgrim.room_type_booked || '2-persoons'
      if (!groups.has(roomType)) {
        groups.set(roomType, [])
      }
      groups.get(roomType)!.push(pilgrim)
    }

    const roomTypeGroups = Array.from(groups.entries()).map(([room_type, pilgrims]) => ({
      room_type: room_type as '2-persoons' | '3-persoons' | '4-persoons',
      pilgrims
    }))
    
    roomTypeGroups.forEach((group, index) => {
    })
    
    return roomTypeGroups
  }

  /**
   * Fill rooms for a specific group of pilgrims
   */
  private async fillRoomsForGroup(
    group: RoomTypeGroup,
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[],
    allowMixedGender: boolean
  ): Promise<{ remaining: PilgrimForRoomAssignment[] }> {
    group.pilgrims.forEach((pilgrim, index) => {
    })
    
    const remaining: PilgrimForRoomAssignment[] = []
    const pilgrims = [...group.pilgrims]
    const roomCapacity = this.getRoomCapacity(group.room_type)


    // First try to use rooms of the exact booked type
    const exactTypeRooms = await this.getAllRoomsOfType(group.room_type)

    // Fill exact type rooms first
    await this.fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender)

    // If there are still pilgrims remaining, try other available room types
    if (pilgrims.length > 0) {
      console.log(`🔍 ${pilgrims.length} pilgrims remaining after exact type rooms, trying other room types`)
      
      // Get all available rooms (excluding the exact type we already tried)
      const otherRooms = availableRooms.filter(room => room.room_type !== group.room_type)
      console.log(`🔍 Found ${otherRooms.length} rooms of other types`)
      
      // Try to fill with other room types
      await this.fillRoomsFromList(otherRooms, pilgrims, allowMixedGender)
    }

    // If there are still pilgrims remaining, try created rooms of other types
    if (pilgrims.length > 0) {
      console.log(`🔍 ${pilgrims.length} pilgrims remaining after other room types, trying created rooms`)
      
      // Get all created rooms (excluding the exact type we already tried)
      const otherCreatedRooms = createdRooms.filter(room => room.room_type !== group.room_type)
      console.log(`🔍 Found ${otherCreatedRooms.length} created rooms of other types`)
      
      // Try to fill with other created room types
      await this.fillRoomsFromList(otherCreatedRooms, pilgrims, allowMixedGender)
    }

    // Add remaining pilgrims to unassigned list
    if (pilgrims.length > 0) {
      console.log(`⚠️ Warning: ${pilgrims.length} pilgrims could not be assigned to any available rooms. Adding to unassigned list.`)
      
      // Log each pilgrim being added to remaining
      pilgrims.forEach((pilgrim, index) => {
      })
      
      // Add remaining pilgrims to the unassigned list with reason
      remaining.push(...pilgrims)
    }

    return { remaining }
  }

  /**
   * Fill pilgrims into a list of rooms
   */
  private async fillRoomsFromList(
    rooms: RoomAvailability[], 
    pilgrims: PilgrimForRoomAssignment[], 
    allowMixedGender: boolean
  ): Promise<void> {
    pilgrims.forEach((pilgrim, index) => {
    })
    rooms.forEach((room, index) => {
    })
    
    for (const room of rooms) {
      if (pilgrims.length === 0) break

      const currentAssignments = await this.getCurrentRoomAssignments(room.id)
      const availableSpots = room.max_occupancy - currentAssignments.length

      if (availableSpots > 0) {
        // Check if room is compatible with current pilgrims
        if (currentAssignments.length > 0) {
          // Get current pilgrims in this room to check compatibility
          const { data: currentPilgrims, error } = await supabase
            .from('room_assignments')
            .select(`
              pilgrim:pilgrims(
                geslacht,
                trip_pilgrims!inner(booking_number, co_bookers_together)
              )
            `)
            .eq('room_availability_id', room.id)

          if (error) {
            console.error('Error fetching current pilgrims:', error)
            continue
          }

          const currentGenders = new Set((currentPilgrims || []).map((cp: any) => cp.pilgrim?.geslacht).filter(Boolean))
          const currentBookings = new Set((currentPilgrims || []).map((cp: any) => cp.pilgrim?.trip_pilgrims?.[0]?.booking_number).filter(Boolean))
          const newGender = pilgrims[0].geslacht
          const newBooking = pilgrims[0].booking_number

          // Check gender compatibility (only if not allowing mixed gender)
          if (!allowMixedGender && currentGenders.size > 0 && !currentGenders.has(newGender)) {
            console.log(`🚫 Skipping room ${room.room_number} - gender conflict: existing genders [${Array.from(currentGenders).join(', ')}], new gender: ${newGender}`)
            continue
          }

          // Check booking compatibility - only allow different bookings if co_bookers_together is false
          if (currentBookings.size > 0 && !currentBookings.has(newBooking)) {
            // Check if any current pilgrim has co_bookers_together = true
            const hasCoBookersTogether = (currentPilgrims || []).some((cp: any) => 
              cp.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together === true
            )
            
            // Check if new pilgrims have co_bookers_together = true
            const newPilgrimsCoBookersTogether = pilgrims.some(p => p.co_bookers_together === true)

            if (hasCoBookersTogether || newPilgrimsCoBookersTogether) {
              console.log(`🚫 Skipping room ${room.room_number} - booking conflict: co_bookers_together prevents mixing different bookings`)
              continue
            }
          }
        }

        // CRITICAL: Ensure we don't exceed room capacity
        const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length))
        
        // Double-check capacity before assignment
        if (pilgrimsToAssign.length > availableSpots) {
          console.error(`🚨 CRITICAL ERROR: Trying to assign ${pilgrimsToAssign.length} pilgrims to room with only ${availableSpots} available spots!`)
          // Put pilgrims back and skip this room
          pilgrims.unshift(...pilgrimsToAssign)
          continue
        }
        
        console.log(`📝 Assigning ${pilgrimsToAssign.length} pilgrims to existing room ${room.room_number} (${room.room_type}) - Available spots: ${availableSpots}`)
        
        // Log each pilgrim being assigned
        pilgrimsToAssign.forEach((pilgrim, index) => {
        })
        
        await this.assignPilgrimsToRoom(room, pilgrimsToAssign)
        
        // Update room gender type if needed
        if (pilgrimsToAssign.length > 0) {
          await this.updateRoomGenderType(room, pilgrimsToAssign, allowMixedGender)
        }
      }
    }
    
    pilgrims.forEach((pilgrim, index) => {
    })
  }

  /**
   * Fill remaining pilgrims from different bookings
   */
  private async fillRemainingPilgrims(
    remainingPilgrims: RemainingPilgrim[],
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[]
  ): Promise<RemainingPilgrim[]> {
    console.log(`🔄 Filling ${remainingPilgrims.length} remaining pilgrims`)

    // Log all remaining pilgrims for debugging
    remainingPilgrims.forEach((rp, index) => {
    })

    // Group by room type and process in order (4P, 3P, 2P)
    const roomTypes: ('4-persoons' | '3-persoons' | '2-persoons')[] = ['4-persoons', '3-persoons', '2-persoons']
    
    for (const roomType of roomTypes) {
      const typeRemaining = remainingPilgrims.filter(r => r.room_type === roomType)
      if (typeRemaining.length === 0) continue


      // First try to fill within same booking
      await this.fillWithinSameBooking(typeRemaining, availableRooms, createdRooms)
      
      // Then fill between different bookings
      await this.fillBetweenBookings(typeRemaining, availableRooms, createdRooms)
    }

    // Return all remaining pilgrims (those that couldn't be assigned)
    const finalRemaining = remainingPilgrims.filter(rp => rp.reason && rp.pilgrim !== undefined && rp.pilgrim !== null)
    
    finalRemaining.forEach((rp, index) => {
    })
    
    return finalRemaining
  }

  /**
   * Fill remaining pilgrims within the same booking
   */
  private async fillWithinSameBooking(
    remainingPilgrims: RemainingPilgrim[],
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[]
  ): Promise<void> {
    
    const bookingGroups = new Map<string, RemainingPilgrim[]>()
    
    for (const pilgrim of remainingPilgrims) {
      if (pilgrim.booking_number) {
        if (!bookingGroups.has(pilgrim.booking_number)) {
          bookingGroups.set(pilgrim.booking_number, [])
        }
        bookingGroups.get(pilgrim.booking_number)!.push(pilgrim)
      }
    }


    for (const [bookingNumber, pilgrims] of bookingGroups) {
      if (pilgrims.length <= 1) continue


      const roomCapacity = this.getRoomCapacity(pilgrims[0].room_type)
      const suitableRooms = availableRooms.filter(room => 
        room.room_type === pilgrims[0].room_type &&
        room.gender_type === 'Gemengd'
      )


      for (const room of suitableRooms) {
        if (pilgrims.length === 0) break

        const currentAssignments = await this.getCurrentRoomAssignments(room.id)
        const availableSpots = room.max_occupancy - currentAssignments.length

        if (availableSpots > 0) {
          const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length))
          await this.assignPilgrimsToRoom(room, pilgrimsToAssign.map(p => p.pilgrim))
        }
      }
    }
  }

  /**
   * Fill remaining pilgrims between different bookings
   */
  private async fillBetweenBookings(
    remainingPilgrims: RemainingPilgrim[],
    availableRooms: RoomAvailability[],
    createdRooms: RoomAvailability[]
  ): Promise<void> {
    
    // Log all remaining pilgrims for debugging
    remainingPilgrims.forEach((rp, index) => {
    })
    
    // Group by gender, room type, and booking number
    const groups = new Map<string, RemainingPilgrim[]>()
    
    for (const pilgrim of remainingPilgrims) {
      const key = `${pilgrim.gender || 'unknown'}_${pilgrim.room_type}_${pilgrim.booking_number || 'no-booking'}`
      if (!groups.has(key)) {
        groups.set(key, [])
      }
      groups.get(key)!.push(pilgrim)
    }


    for (const [key, pilgrims] of groups) {
      const [gender, roomType, bookingNumber] = key.split('_')
      const roomCapacity = this.getRoomCapacity(roomType as any)
      
      
      const suitableRooms = availableRooms.filter(room => 
        room.room_type === roomType &&
        (room.gender_type === gender || room.gender_type === 'Gemengd')
      )


      for (const room of suitableRooms) {
        if (pilgrims.length === 0) break

        const currentAssignments = await this.getCurrentRoomAssignments(room.id)
        const availableSpots = room.max_occupancy - currentAssignments.length

        if (availableSpots > 0) {
          // Check if room is compatible with current pilgrims
          if (currentAssignments.length > 0) {
            // Get current pilgrims in this room to check compatibility
            const { data: currentPilgrims, error } = await supabase
              .from('room_assignments')
              .select(`
                pilgrim:pilgrims(
                  geslacht,
                  trip_pilgrims!inner(booking_number, co_bookers_together)
                )
              `)
              .eq('room_availability_id', room.id)

            if (error) {
              console.error('Error fetching current pilgrims:', error)
              continue
            }

            const currentGenders = new Set((currentPilgrims || []).map((cp: any) => cp.pilgrim?.geslacht).filter(Boolean))
            const currentBookings = new Set((currentPilgrims || []).map((cp: any) => cp.pilgrim?.trip_pilgrims?.[0]?.booking_number).filter(Boolean))
            const newGender = pilgrims[0].gender
            const newBooking = pilgrims[0].booking_number

            // Check gender compatibility
            if (currentGenders.size > 0 && !currentGenders.has(newGender)) {
              console.log(`🚫 Skipping room ${room.room_number} - gender conflict between bookings: existing genders [${Array.from(currentGenders).join(', ')}], new gender: ${newGender}`)
              continue
            }

            // Check booking compatibility - only allow different bookings if co_bookers_together is false
            if (currentBookings.size > 0 && !currentBookings.has(newBooking)) {
              // Check if any current pilgrim has co_bookers_together = true
              const hasCoBookersTogether = (currentPilgrims || []).some((cp: any) => 
                cp.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together === true
              )
              
              // Check if new pilgrims have co_bookers_together = true
              const newPilgrimsCoBookersTogether = pilgrims.some(p => {
                // We need to get the co_bookers_together value for the new pilgrims
                // This should be available in the pilgrim data
                return p.pilgrim?.co_bookers_together === true
              })

              if (hasCoBookersTogether || newPilgrimsCoBookersTogether) {
                console.log(`🚫 Skipping room ${room.room_number} - booking conflict: co_bookers_together prevents mixing different bookings`)
                continue
              }
            }
          }

          // CRITICAL: Ensure we don't exceed room capacity
          const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length))
          
          // Double-check capacity before assignment
          if (pilgrimsToAssign.length > availableSpots) {
            console.error(`🚨 CRITICAL ERROR: Trying to assign ${pilgrimsToAssign.length} pilgrims to room ${room.room_number} with only ${availableSpots} available spots!`)
            // Put pilgrims back and skip this room
            pilgrims.unshift(...pilgrimsToAssign)
            continue
          }
          
          const validPilgrims = pilgrimsToAssign.map(p => p.pilgrim).filter(p => p !== undefined && p !== null)
          await this.assignPilgrimsToRoom(room, validPilgrims)
          
          // Update room gender type
          if (validPilgrims.length > 0) {
            await this.updateRoomGenderType(room, validPilgrims, false)
          }
        }
      }

      // Mark remaining pilgrims as unassigned instead of creating new rooms
      if (pilgrims.length > 0) {
        console.log(`⚠️ Warning: ${pilgrims.length} pilgrims could not be assigned between bookings. They will remain unassigned.`)
        
        // Log each pilgrim being marked as unassigned
        pilgrims.forEach((pilgrim, index) => {
        })
        
        // Update the reason for remaining pilgrims
        pilgrims.forEach(pilgrim => {
          pilgrim.reason = 'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'
        })
      }
    }
  }

  /**
   * Helper methods
   */
  private getRoomCapacity(roomType: string): number {
    const capacity = (() => {
      switch (roomType) {
        case '2-persoons': return 2
        case '3-persoons': return 3
        case '4-persoons': return 4
        default: return 2
      }
    })()
    
    return capacity
  }

  private async getCurrentRoomAssignments(roomId: string): Promise<RoomAssignment[]> {
    const { data, error } = await supabase
      .from('room_assignments')
      .select('*')
      .eq('room_availability_id', roomId)

    if (error) {
      console.error('Error fetching room assignments:', error)
      return []
    }

    return data || []
  }

  private async assignPilgrimsToRoom(room: RoomAvailability, pilgrims: PilgrimForRoomAssignment[]): Promise<void> {
    pilgrims.forEach((pilgrim, index) => {
    })
    
    // CRITICAL: Check room capacity before assignment
    const currentAssignments = await this.getCurrentRoomAssignments(room.id)
    const currentOccupancy = currentAssignments.length
    const availableSpots = room.max_occupancy - currentOccupancy
    
    
    if (pilgrims.length > availableSpots) {
      console.error(`🚨 CRITICAL ERROR: Cannot assign ${pilgrims.length} pilgrims to room ${room.room_number} - only ${availableSpots} spots available!`)
      throw new Error(`Room capacity exceeded: trying to assign ${pilgrims.length} pilgrims to room with only ${availableSpots} available spots`)
    }
    
    for (const pilgrim of pilgrims) {
      
      // Check if pilgrim ID is valid before assignment
      if (!pilgrim.id) {
        console.error(`ERROR: Pilgrim ${pilgrim.voornaam} ${pilgrim.achternaam} has null/undefined ID. Skipping assignment.`)
        continue
      }
      
      const { error } = await supabase
        .from('room_assignments')
        .insert({
          room_availability_id: room.id,
          pilgrim_id: pilgrim.id,
          assigned_by: this.assignedBy
        })

      if (error) {
        console.error('Error assigning pilgrim to room:', error)
        throw new Error(`Failed to assign pilgrim ${pilgrim.voornaam} ${pilgrim.achternaam} to room ${room.room_number}`)
      }
    }
  }

  private async updateRoomGenderType(
    room: RoomAvailability, 
    pilgrims: PilgrimForRoomAssignment[], 
    allowMixedGender: boolean
  ): Promise<void> {
    if (pilgrims.length === 0) return

    pilgrims.forEach((pilgrim, index) => {
    })

    const genders = new Set(pilgrims.map(p => p.geslacht === 'man' ? 'Man' : 'Vrouw'))
    let genderType: 'Man' | 'Vrouw' | 'Gemengd'

    if (genders.size === 1) {
      genderType = genders.values().next().value || 'Man'
    } else if (allowMixedGender) {
      genderType = 'Gemengd'
    } else {
      genderType = pilgrims[0].geslacht === 'man' ? 'Man' : 'Vrouw'
    }


    const { error } = await supabase
      .from('room_availability')
      .update({ gender_type: genderType })
      .eq('id', room.id)

    if (error) {
      console.error('Error updating room gender type:', error)
    }
  }

  private async createNewRoom(
    roomType: string, 
    pilgrims: PilgrimForRoomAssignment[], 
    allowMixedGender: boolean
  ): Promise<RoomAvailability> {
    pilgrims.forEach((pilgrim, index) => {
    })
    
    // Generate room number
    const roomNumber = await this.generateRoomNumber()
    
    const { data, error } = await supabase
      .from('room_availability')
      .insert({
        accommodation_id: this.accommodationId,
        room_number: roomNumber,
        room_type: roomType,
        max_occupancy: this.getRoomCapacity(roomType),
        is_available: true,
        gender_type: allowMixedGender ? 'Gemengd' : (pilgrims[0]?.geslacht === 'man' ? 'Man' : 'Vrouw')
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create new room: ${error.message}`)
    }

    return data
  }

  private async generateRoomNumber(): Promise<string> {
    
    // Get existing room numbers for this accommodation
    const { data, error } = await supabase
      .from('room_availability')
      .select('room_number')
      .eq('accommodation_id', this.accommodationId)

    if (error) {
      throw new Error(`Failed to fetch existing room numbers: ${error.message}`)
    }


    const existingNumbers = new Set((data || []).map(r => r.room_number))
    let roomNumber = 1

    while (existingNumbers.has(roomNumber.toString().padStart(3, '0'))) {
      roomNumber++
    }

    const finalRoomNumber = roomNumber.toString().padStart(3, '0')
    return finalRoomNumber
  }

  /**
   * Post-processing optimization to improve family cohesion
   * This function tries to bring split families together by swapping flexible pilgrims
   */
  private async optimizeRoomAssignments(accommodationId: string): Promise<void> {
    console.log(`🔧 Starting post-processing optimization for accommodation ${accommodationId}`)
    
    // Get all current room assignments
    const { data: roomAssignments, error } = await supabase
      .from('room_assignments')
      .select(`
        id,
        room_availability_id,
        pilgrim_id,
        room_availability:room_availability(
          id,
          room_number,
          room_type,
          max_occupancy,
          gender_type
        ),
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          geslacht,
          trip_pilgrims!inner(booking_number, co_bookers_together)
        )
      `)
      .eq('room_availability.accommodation_id', accommodationId)

    if (error) {
      console.error('Error fetching room assignments for optimization:', error)
      return
    }

    if (!roomAssignments || roomAssignments.length === 0) {
      console.log('No room assignments found for optimization')
      return
    }

    // Group assignments by room
    const roomGroups = new Map<string, any[]>()
    roomAssignments.forEach(assignment => {
      const roomId = assignment.room_availability_id
      if (!roomGroups.has(roomId)) {
        roomGroups.set(roomId, [])
      }
      roomGroups.get(roomId)!.push(assignment)
    })

    console.log(`🔧 Found ${roomGroups.size} rooms with assignments`)

    // Find split families
    const splitFamilies = this.detectSplitFamilies(roomGroups)
    console.log(`🔧 Found ${splitFamilies.length} split families`)

    // Find flexible pilgrims
    const flexiblePilgrims = this.findFlexiblePilgrims(roomGroups)
    console.log(`🔧 Found ${flexiblePilgrims.length} flexible pilgrims`)

    // Try to optimize each split family
    for (const family of splitFamilies) {
      await this.optimizeFamilyCohesion(family, flexiblePilgrims, roomGroups)
    }

    console.log(`🔧 Post-processing optimization completed`)
  }

  /**
   * Detect families that are split across multiple rooms
   */
  private detectSplitFamilies(roomGroups: Map<string, any[]>): Array<{
    bookingNumber: string;
    pilgrims: any[];
    rooms: string[];
    isSplit: boolean;
  }> {
    const familyMap = new Map<string, any[]>()
    
    // Group pilgrims by booking_number
    roomGroups.forEach((assignments, roomId) => {
      assignments.forEach(assignment => {
        const bookingNumber = assignment.pilgrim?.trip_pilgrims?.[0]?.booking_number
        if (bookingNumber) {
          if (!familyMap.has(bookingNumber)) {
            familyMap.set(bookingNumber, [])
          }
          familyMap.get(bookingNumber)!.push({
            ...assignment,
            roomId
          })
        }
      })
    })

    // Find families that are split across multiple rooms
    const splitFamilies: Array<{
      bookingNumber: string;
      pilgrims: any[];
      rooms: string[];
      isSplit: boolean;
    }> = []
    familyMap.forEach((pilgrims, bookingNumber) => {
      const uniqueRooms = new Set(pilgrims.map((p: any) => p.roomId))
      if (uniqueRooms.size > 1) {
        splitFamilies.push({
          bookingNumber,
          pilgrims,
          rooms: Array.from(uniqueRooms),
          isSplit: true
        })
      }
    })

    return splitFamilies
  }

  /**
   * Find pilgrims who can be moved without splitting their family
   * These are pilgrims who are alone from their booking in their current room
   */
  private findFlexiblePilgrims(roomGroups: Map<string, any[]>): Array<{
    id: string;
    room_availability_id: string;
    pilgrim_id: string;
    roomId: string;
    bookingNumber: string;
    flexibilityScore: number;
    pilgrim: any;
    room_availability: any;
  }> {
    const flexiblePilgrims: Array<{
      id: string;
      room_availability_id: string;
      pilgrim_id: string;
      roomId: string;
      bookingNumber: string;
      flexibilityScore: number;
      pilgrim: any;
      room_availability: any;
    }> = []
    
    roomGroups.forEach((assignments, roomId) => {
      // Group pilgrims in this room by booking_number
      const bookingGroups = new Map<string, any[]>()
      assignments.forEach(assignment => {
        const bookingNumber = assignment.pilgrim?.trip_pilgrims?.[0]?.booking_number
        if (bookingNumber) {
          if (!bookingGroups.has(bookingNumber)) {
            bookingGroups.set(bookingNumber, [])
          }
          bookingGroups.get(bookingNumber)!.push(assignment)
        }
      })

      // Find pilgrims who are alone from their booking
      bookingGroups.forEach((pilgrims, bookingNumber) => {
        if (pilgrims.length === 1) {
          const pilgrim = pilgrims[0]
          const coBookersTogether = pilgrim.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together
          
          // Only consider flexible if co_bookers_together is false
          if (!coBookersTogether) {
            flexiblePilgrims.push({
              ...pilgrim,
              roomId,
              bookingNumber,
              flexibilityScore: this.calculateFlexibilityScore(pilgrim)
            })
          }
        }
      })
    })

    return flexiblePilgrims
  }

  /**
   * Calculate flexibility score for a pilgrim
   * Higher score = more flexible (can be moved more easily)
   */
  private calculateFlexibilityScore(pilgrim: any): number {
    let score = 0
    
    // Base score for being alone from booking
    score += 10
    
    // Bonus if co_bookers_together is false
    const coBookersTogether = pilgrim.pilgrim?.trip_pilgrims?.[0]?.co_bookers_together
    if (!coBookersTogether) {
      score += 5
    }
    
    // Bonus if room type matches their booked room type
    const roomType = pilgrim.room_availability?.room_type
    const bookedRoomType = pilgrim.pilgrim?.room_type_booked
    if (roomType === bookedRoomType) {
      score += 3
    }
    
    return score
  }

  /**
   * Try to optimize family cohesion by swapping flexible pilgrims
   */
  private async optimizeFamilyCohesion(
    family: any, 
    flexiblePilgrims: any[], 
    roomGroups: Map<string, any[]>
  ): Promise<void> {
    console.log(`🔧 Optimizing family ${family.bookingNumber} (${family.pilgrims.length} pilgrims across ${family.rooms.length} rooms)`)
    
    // Find the best room to consolidate the family into
    const targetRoom = this.findBestConsolidationRoom(family, roomGroups)
    if (!targetRoom) {
      console.log(`🔧 No suitable room found for family ${family.bookingNumber}`)
      return
    }

    console.log(`🔧 Target room for family ${family.bookingNumber}: ${targetRoom.room_number}`)

    // Find pilgrims that need to be moved to the target room
    const pilgrimsToMove = family.pilgrims.filter((p: any) => p.roomId !== targetRoom.id)
    if (pilgrimsToMove.length === 0) {
      console.log(`🔧 Family ${family.bookingNumber} is already consolidated`)
      return
    }

    // Find flexible pilgrims in the target room that can be swapped out
    const flexibleInTargetRoom = flexiblePilgrims.filter(p => p.roomId === targetRoom.id)
    
    // Try to find beneficial swaps
    for (const pilgrimToMove of pilgrimsToMove) {
      const bestSwap = this.findBestSwap(pilgrimToMove, flexibleInTargetRoom, targetRoom)
      if (bestSwap) {
        await this.executeSwap(pilgrimToMove, bestSwap)
        console.log(`🔧 Executed swap: ${pilgrimToMove.pilgrim.voornaam} ${pilgrimToMove.pilgrim.achternaam} <-> ${bestSwap.pilgrim.voornaam} ${bestSwap.pilgrim.achternaam}`)
      }
    }
  }

  /**
   * Find the best room to consolidate a family into
   */
  private findBestConsolidationRoom(family: any, roomGroups: Map<string, any[]>): any {
    let bestRoom = null
    let bestScore = -1

    family.rooms.forEach((roomId: string) => {
      const assignments = roomGroups.get(roomId) || []
      const roomInfo = assignments[0]?.room_availability
      if (!roomInfo) return

      // Calculate score for this room
      let score = 0
      
      // Bonus for rooms that already have family members
      const familyMembersInRoom = family.pilgrims.filter((p: any) => p.roomId === roomId).length
      score += familyMembersInRoom * 10
      
      // Bonus for larger rooms (more space for consolidation)
      score += roomInfo.max_occupancy * 2
      
      // Penalty for rooms that are nearly full
      const currentOccupancy = assignments.length
      const availableSpace = roomInfo.max_occupancy - currentOccupancy
      if (availableSpace < family.pilgrims.length - familyMembersInRoom) {
        score -= 20 // Heavy penalty if room can't fit all family members
      }

      if (score > bestScore) {
        bestScore = score
        bestRoom = roomInfo
      }
    })

    return bestRoom
  }

  /**
   * Find the best swap for a pilgrim
   */
  private findBestSwap(pilgrimToMove: any, flexiblePilgrims: any[], targetRoom: any): any | null {
    let bestSwap = null
    let bestBenefit = 0

    flexiblePilgrims.forEach(flexiblePilgrim => {
      const benefit = this.calculateSwapBenefit(pilgrimToMove, flexiblePilgrim, targetRoom)
      if (benefit > bestBenefit) {
        bestBenefit = benefit
        bestSwap = flexiblePilgrim
      }
    })

    // Only execute swap if benefit is significant
    return bestBenefit > 5 ? bestSwap : null
  }

  /**
   * Calculate the benefit of a swap
   */
  private calculateSwapBenefit(pilgrimToMove: any, flexiblePilgrim: any, targetRoom: any): number {
    let benefit = 0

    // Base benefit for bringing family together
    benefit += 15

    // Bonus if the flexible pilgrim's room can accommodate the family member
    const flexibleRoom = flexiblePilgrim.room_availability
    if (flexibleRoom.max_occupancy > flexibleRoom.currentOccupancy) {
      benefit += 5
    }

    // Bonus if room types match
    if (pilgrimToMove.room_availability?.room_type === flexibleRoom.room_type) {
      benefit += 3
    }

    // Penalty if the swap would create new problems
    if (flexiblePilgrim.pilgrim?.geslacht !== pilgrimToMove.pilgrim?.geslacht) {
      // Check if this would create gender conflicts
      // Note: This is a synchronous check, so we'll skip the async call for now
      // In a real implementation, we might want to make this async or cache the data
      benefit -= 5 // Small penalty for potential gender conflicts
    }

    return benefit
  }

  /**
   * Execute a swap between two pilgrims
   */
  private async executeSwap(pilgrim1: any, pilgrim2: any): Promise<void> {
    try {
      // Remove both pilgrims from their current rooms
      await supabase
        .from('room_assignments')
        .delete()
        .in('id', [pilgrim1.id, pilgrim2.id])

      // Assign pilgrim1 to pilgrim2's room
      await supabase
        .from('room_assignments')
        .insert({
          room_availability_id: pilgrim2.roomId,
          pilgrim_id: pilgrim1.pilgrim_id,
          assigned_at: new Date().toISOString()
        })

      // Assign pilgrim2 to pilgrim1's room
      await supabase
        .from('room_assignments')
        .insert({
          room_availability_id: pilgrim1.roomId,
          pilgrim_id: pilgrim2.pilgrim_id,
          assigned_at: new Date().toISOString()
        })

      console.log(`✅ Successfully executed swap between ${pilgrim1.pilgrim.voornaam} and ${pilgrim2.pilgrim.voornaam}`)
    } catch (error) {
      console.error('Error executing swap:', error)
    }
  }

  /**
   * Check if a swap would create gender conflicts
   */
  private wouldCreateGenderConflict(pilgrim: any, roomAssignments: any[]): boolean {
    const pilgrimGender = pilgrim.pilgrim?.geslacht
    if (!pilgrimGender) return false

    // Check if room already has mixed genders
    const existingGenders = new Set(roomAssignments.map(a => a.pilgrim?.geslacht).filter(Boolean))
    if (existingGenders.size > 1) {
      return false // Room already mixed, no conflict
    }

    // Check if adding this pilgrim would create a conflict
    if (existingGenders.size === 1 && !existingGenders.has(pilgrimGender)) {
      return true // Would create gender conflict
    }

    return false
  }

  /**
   * Get current assignments for a room
   */
  private async getRoomAssignments(roomId: string): Promise<any[]> {
    const { data, error } = await supabase
      .from('room_assignments')
      .select(`
        pilgrim:pilgrims(geslacht)
      `)
      .eq('room_availability_id', roomId)

    if (error) {
      console.error('Error fetching room assignments:', error)
      return []
    }

    return data || []
  }

  private async getUnassignedPilgrims(): Promise<PilgrimForRoomAssignment[]> {
    
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .select(`
        *,
        pilgrim:pilgrims(*)
      `)
      .eq('trip_id', this.tripId)

    if (error) {
      throw new Error(`Failed to fetch pilgrims: ${error.message}`)
    }


    const allPilgrims = (data || []).map(tp => {
      
      const pilgrim = {
        ...tp.pilgrim,
        booking_number: tp.booking_number,
        co_bookers_together: tp.co_bookers_together,
        room_type_booked: tp.room_type_booked
      }
      
      
      return pilgrim
    })

    allPilgrims.forEach((pilgrim, index) => {
    })

    // Get assigned pilgrims
    const { data: assignments, error: assignmentError } = await supabase
      .from('room_assignments')
      .select(`
        pilgrim_id,
        room_availability!inner(accommodation_id)
      `)
      .eq('room_availability.accommodation_id', this.accommodationId)

    if (assignmentError) {
      throw new Error(`Failed to fetch assignments: ${assignmentError.message}`)
    }


    const assignedPilgrimIds = new Set((assignments || []).map(a => a.pilgrim_id))
    const unassignedPilgrims = allPilgrims.filter(p => !assignedPilgrimIds.has(p.id))
    
    unassignedPilgrims.forEach((p, index) => {
    })
    
    return unassignedPilgrims
  }
}

// Export a convenience function
export async function performAutomaticRoomAssignment(
  accommodationId: string, 
  tripId: string, 
  assignedBy: string
): Promise<RoomAssignmentResult> {
  
  const service = new AutomaticRoomAssignmentService(accommodationId, tripId, assignedBy)
  const result = await service.assignRooms()
  
  return result
}
