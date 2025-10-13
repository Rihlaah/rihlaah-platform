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
      
      // Log pilgrim details for debugging
      pilgrims.forEach(p => {
        console.log(`👤 ${p.voornaam} ${p.achternaam} - Booking: ${p.booking_number || 'N/A'}, Co-bookers: ${p.co_bookers_together}, Room type: ${p.room_type_booked || 'N/A'}, Gender: ${p.geslacht}`)
      })

      // Step 2: Get available rooms
      const availableRooms = await this.getAvailableRooms()
      console.log(`🏨 Found ${availableRooms.length} available rooms`)

      // Step 3: Clear existing assignments
      await this.clearExistingAssignments()

      // Step 4: Group pilgrims by booking
      const bookingGroups = this.groupPilgrimsByBooking(pilgrims)
      console.log(`📦 Created ${bookingGroups.length} booking groups`)
      
      // Log booking group details
      bookingGroups.forEach(bg => {
        console.log(`📋 Booking ${bg.booking_number}: ${bg.pilgrims.length} pilgrims, co_bookers_together: ${bg.co_bookers_together}`)
      })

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
      console.log('=== BACKEND: CREATING UNASSIGNED PILGRIMS WITH REASONS ===')
      console.log('Database unassigned pilgrims:', databaseUnassignedPilgrims.length)
      console.log('Final remaining pilgrims:', finalRemainingPilgrims.length)
      
      // Clear existing reasons for this accommodation
      await unassignedPilgrimReasonsService.deleteByAccommodationId(this.accommodationId)
      
      const unassignedPilgrimsWithReasons: UnassignedPilgrim[] = []
      
      // Process database unassigned pilgrims
      for (const pilgrim of databaseUnassignedPilgrims.filter(p => p !== undefined && p !== null)) {
        const reason = 'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'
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
        await unassignedPilgrimReasonsService.create({
          pilgrim_id: rp.pilgrim.id,
          accommodation_id: this.accommodationId,
          reason,
          created_by: this.assignedBy
        })
        unassignedPilgrimsWithReasons.push({ pilgrim: rp.pilgrim, reason })
      }
      
      console.log('Final unassignedPilgrimsWithReasons:', unassignedPilgrimsWithReasons)
      unassignedPilgrimsWithReasons.forEach((up, index) => {
        console.log(`  ${index + 1}. ${up.pilgrim.voornaam} ${up.pilgrim.achternaam}: "${up.reason}"`)
      })

      console.log(`✅ Room assignment completed. Assigned: ${pilgrims.length - unassignedPilgrims.length}, Unassigned: ${unassignedPilgrims.length}`)

      return {
        success: true,
        assignedPilgrims: pilgrims.length - unassignedPilgrims.length,
        unassignedPilgrims,
        unassignedPilgrimsWithReasons,
        rooms: [...availableRooms, ...createdRooms],
        errors: []
      }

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

    return (data || []).map(tp => ({
      ...tp.pilgrim,
      booking_number: tp.booking_number,
      co_bookers_together: tp.co_bookers_together,
      room_type_booked: tp.room_type_booked
    }))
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
    const bookingMap = new Map<string, PilgrimForRoomAssignment[]>()

    for (const pilgrim of pilgrims) {
      const bookingNumber = pilgrim.booking_number || `individual_${pilgrim.id}`
      
      if (!bookingMap.has(bookingNumber)) {
        bookingMap.set(bookingNumber, [])
      }
      bookingMap.get(bookingNumber)!.push(pilgrim)
    }

    return Array.from(bookingMap.entries()).map(([booking_number, pilgrims]) => {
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
  }

  /**
   * Process a single booking group
   */
  private async processBookingGroup(
    booking: BookingGroup, 
    availableRooms: RoomAvailability[], 
    createdRooms: RoomAvailability[]
  ): Promise<{ remaining: RemainingPilgrim[] }> {
    console.log(`📦 Processing booking ${booking.booking_number} with ${booking.pilgrims.length} pilgrims`)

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
      remaining.push(...result.remaining.map(p => ({
        pilgrim: p,
        type: 'JA-restant' as const,
        booking_number: booking.booking_number,
        room_type: group.room_type
      })))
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
        remaining.push(...result.remaining.map(p => ({
          pilgrim: p,
          type: 'NEE-restant' as const,
          booking_number: booking.booking_number,
          gender,
          room_type: group.room_type
        })))
      }
    }

    return { remaining }
  }

  /**
   * Group pilgrims by room type booked
   */
  private groupByRoomType(pilgrims: PilgrimForRoomAssignment[]): RoomTypeGroup[] {
    const groups = new Map<string, PilgrimForRoomAssignment[]>()

    for (const pilgrim of pilgrims) {
      const roomType = pilgrim.room_type_booked || '2-persoons'
      if (!groups.has(roomType)) {
        groups.set(roomType, [])
      }
      groups.get(roomType)!.push(pilgrim)
    }

    return Array.from(groups.entries()).map(([room_type, pilgrims]) => ({
      room_type: room_type as '2-persoons' | '3-persoons' | '4-persoons',
      pilgrims
    }))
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
    const remaining: PilgrimForRoomAssignment[] = []
    const pilgrims = [...group.pilgrims]
    const roomCapacity = this.getRoomCapacity(group.room_type)

    console.log(`🏠 Filling rooms for group: ${group.pilgrims.length} pilgrims, room type: ${group.room_type}, capacity: ${roomCapacity}, allowMixedGender: ${allowMixedGender}`)

    // First try to use rooms of the exact booked type
    const exactTypeRooms = await this.getAllRoomsOfType(group.room_type)
    console.log(`🔍 Found ${exactTypeRooms.length} rooms of exact type ${group.room_type}`)

    // Fill exact type rooms first
    await this.fillRoomsFromList(exactTypeRooms, pilgrims, allowMixedGender)

    // If we still have pilgrims and no exact type rooms available, try other available room types
    if (pilgrims.length > 0) {
      console.log(`🔄 ${pilgrims.length} pilgrims remaining, trying other available room types`)
      
      // Get all available rooms (regardless of type)
      const allAvailableRooms = await this.getAllAvailableRooms()
      console.log(`🔍 Found ${allAvailableRooms.length} total available rooms`)
      
      // Try to fill with other room types that have enough capacity
      await this.fillRoomsFromList(allAvailableRooms, pilgrims, allowMixedGender)
    }

    // Add remaining pilgrims to unassigned list instead of creating new rooms
    if (pilgrims.length > 0) {
      console.log(`⚠️ Warning: ${pilgrims.length} pilgrims could not be assigned to existing rooms. Adding to unassigned list.`)
      
      // Add remaining pilgrims to the unassigned list with reason
      remaining.push(...pilgrims.map(pilgrim => ({
        pilgrim,
        type: 'NEE-restant' as const,
        room_type: group.room_type,
        reason: 'Geen beschikbare kamer gevonden tijdens automatische kamerindeling'
      })))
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
    for (const room of rooms) {
      if (pilgrims.length === 0) break

      const currentAssignments = await this.getCurrentRoomAssignments(room.id)
      const availableSpots = room.max_occupancy - currentAssignments.length

      if (availableSpots > 0) {
        // Check if room is compatible with current pilgrims
        if (!allowMixedGender && currentAssignments.length > 0) {
          // Get current pilgrims in this room to check gender compatibility
          const { data: currentPilgrims, error } = await supabase
            .from('room_assignments')
            .select(`
              pilgrim:pilgrims(geslacht)
            `)
            .eq('room_availability_id', room.id)

          if (error) {
            console.error('Error fetching current pilgrims:', error)
            continue
          }

          const currentGenders = new Set((currentPilgrims || []).map(cp => cp.pilgrim?.geslacht).filter(Boolean))
          const newGender = pilgrims[0].geslacht

          // If room already has pilgrims of different gender, skip this room
          if (currentGenders.size > 0 && !currentGenders.has(newGender)) {
            console.log(`🚫 Skipping room ${room.room_number} - gender conflict: existing genders [${Array.from(currentGenders).join(', ')}], new gender: ${newGender}`)
            continue
          }
        }

        const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length))
        console.log(`📝 Assigning ${pilgrimsToAssign.length} pilgrims to existing room ${room.room_number} (${room.room_type})`)
        await this.assignPilgrimsToRoom(room, pilgrimsToAssign)
        
        // Update room gender type if needed
        if (pilgrimsToAssign.length > 0) {
          await this.updateRoomGenderType(room, pilgrimsToAssign, allowMixedGender)
        }
      }
    }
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
    return remainingPilgrims.filter(rp => rp.reason && rp.pilgrim !== undefined && rp.pilgrim !== null)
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
    // Group by gender and room type
    const genderGroups = new Map<string, RemainingPilgrim[]>()
    
    for (const pilgrim of remainingPilgrims) {
      const key = `${pilgrim.gender || 'unknown'}_${pilgrim.room_type}`
      if (!genderGroups.has(key)) {
        genderGroups.set(key, [])
      }
      genderGroups.get(key)!.push(pilgrim)
    }

    for (const [key, pilgrims] of genderGroups) {
      const [gender, roomType] = key.split('_')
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
          // Check if room is compatible with current pilgrims (no mixed gender between bookings)
          if (currentAssignments.length > 0) {
            // Get current pilgrims in this room to check gender compatibility
            const { data: currentPilgrims, error } = await supabase
              .from('room_assignments')
              .select(`
                pilgrim:pilgrims(geslacht)
              `)
              .eq('room_availability_id', room.id)

            if (error) {
              console.error('Error fetching current pilgrims:', error)
              continue
            }

            const currentGenders = new Set((currentPilgrims || []).map(cp => cp.pilgrim?.geslacht).filter(Boolean))
            const newGender = pilgrims[0].gender

            // If room already has pilgrims of different gender, skip this room
            if (currentGenders.size > 0 && !currentGenders.has(newGender)) {
              console.log(`🚫 Skipping room ${room.room_number} - gender conflict between bookings: existing genders [${Array.from(currentGenders).join(', ')}], new gender: ${newGender}`)
              continue
            }
          }

          const pilgrimsToAssign = pilgrims.splice(0, Math.min(availableSpots, pilgrims.length))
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
    switch (roomType) {
      case '2-persoons': return 2
      case '3-persoons': return 3
      case '4-persoons': return 4
      default: return 2
    }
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
    for (const pilgrim of pilgrims) {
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

    const genders = new Set(pilgrims.map(p => p.geslacht === 'man' ? 'Man' : 'Vrouw'))
    let genderType: 'Man' | 'Vrouw' | 'Gemengd'

    if (genders.size === 1) {
      genderType = genders.values().next().value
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

    return roomNumber.toString().padStart(3, '0')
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

    const allPilgrims = (data || []).map(tp => ({
      ...tp.pilgrim,
      booking_number: tp.booking_number,
      co_bookers_together: tp.co_bookers_together,
      room_type_booked: tp.room_type_booked
    }))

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
    return allPilgrims.filter(p => !assignedPilgrimIds.has(p.id))
  }
}

// Export a convenience function
export async function performAutomaticRoomAssignment(
  accommodationId: string, 
  tripId: string, 
  assignedBy: string
): Promise<RoomAssignmentResult> {
  const service = new AutomaticRoomAssignmentService(accommodationId, tripId, assignedBy)
  return await service.assignRooms()
}
