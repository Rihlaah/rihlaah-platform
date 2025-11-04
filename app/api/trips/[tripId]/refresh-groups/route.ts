import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await params

    console.log('🔄 Refreshing groups for trip:', tripId)

    // Get trip details to find the assigned guide and max group size
    const { data: tripData, error: tripError } = await supabase
      .from('trips')
      .select('begeleider_id, organisatie_id, max_groepsgrootte, status')
      .eq('id', tripId)
      .single()

    if (tripError) {
      console.error('Error fetching trip:', tripError)
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 })
    }

    // Check if trip is archived
    if (tripData?.status === 'gearchiveerd') {
      return NextResponse.json({ error: 'Cannot refresh groups for archived trips' }, { status: 403 })
    }

    // Get max group size - prioritize trip-specific setting
    let maxGroupSize = 15 // Default fallback
    if (tripData?.max_groepsgrootte) {
      maxGroupSize = tripData.max_groepsgrootte
      console.log(`📊 Using trip-specific max group size: ${maxGroupSize}`)
    } else if (tripData?.organisatie_id) {
      try {
        const { data: settingsData } = await supabase
          .from('trip_settings')
          .select('max_groepsgrootte')
          .eq('organisatie_id', tripData.organisatie_id)
          .single()
        
        if (settingsData?.max_groepsgrootte) {
          maxGroupSize = settingsData.max_groepsgrootte
          console.log(`📊 Using organization default max group size: ${maxGroupSize}`)
        }
      } catch (settingsError) {
        console.log('⚠️ Could not get trip settings, using default group size:', settingsError)
      }
    }

    // Get all pilgrims linked to this trip
    const { data: tripPilgrims, error: pilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)

    if (pilgrimsError) {
      console.error('Error fetching trip pilgrims:', pilgrimsError)
      return NextResponse.json({ error: 'Failed to fetch pilgrims' }, { status: 500 })
    }

    if (!tripPilgrims || tripPilgrims.length === 0) {
      console.log('ℹ️ No pilgrims found for this trip')
      return NextResponse.json({ message: 'No pilgrims to assign to groups' })
    }

    const pilgrimIds = tripPilgrims.map(tp => tp.pilgrim_id).filter(id => id != null)
    console.log(`📊 Found ${pilgrimIds.length} pilgrims to reassign`)
    
    if (pilgrimIds.length === 0) {
      console.log('ℹ️ No valid pilgrim IDs found')
      return NextResponse.json({ message: 'No valid pilgrims to assign to groups' })
    }
    
    // Verify that all pilgrim IDs exist in the pilgrims table
    const { data: validPilgrims, error: validateError } = await supabase
      .from('pilgrims')
      .select('id')
      .in('id', pilgrimIds)
    
    if (validateError) {
      console.error('❌ Error validating pilgrim IDs:', validateError)
      return NextResponse.json({ error: 'Failed to validate pilgrims' }, { status: 500 })
    }
    
    const validPilgrimIds = validPilgrims?.map(p => p.id) || []
    const invalidPilgrimIds = pilgrimIds.filter(id => !validPilgrimIds.includes(id))
    
    if (invalidPilgrimIds.length > 0) {
      console.warn(`⚠️ Found ${invalidPilgrimIds.length} invalid pilgrim IDs:`, invalidPilgrimIds)
    }
    
    // Only use valid pilgrim IDs
    const finalPilgrimIds = pilgrimIds.filter(id => validPilgrimIds.includes(id))
    
    if (finalPilgrimIds.length === 0) {
      console.log('ℹ️ No valid pilgrims found after validation')
      return NextResponse.json({ message: 'No valid pilgrims to assign to groups' })
    }
    
    console.log(`✅ Validated ${finalPilgrimIds.length} valid pilgrims out of ${pilgrimIds.length} total`)

    // Delete all existing groups for this trip
    console.log('🗑️ Deleting existing groups...')
    
    // First get all group IDs for this trip
    const { data: existingGroups, error: groupsFetchError } = await supabase
      .from('groups')
      .select('id')
      .eq('trip_id', tripId)

    if (groupsFetchError) {
      console.error('Error fetching existing groups:', groupsFetchError)
      return NextResponse.json({ error: 'Failed to fetch existing groups' }, { status: 500 })
    }

    // Delete all group_pilgrims if there are any groups
    if (existingGroups && existingGroups.length > 0) {
      const groupIds = existingGroups.map(g => g.id)
      const { error: deletePilgrimsError } = await supabase
        .from('group_pilgrims')
        .delete()
        .in('group_id', groupIds)

      if (deletePilgrimsError) {
        console.error('Error deleting group_pilgrims:', deletePilgrimsError)
        return NextResponse.json({ error: 'Failed to delete existing group assignments' }, { status: 500 })
      }
    }

    // Then delete all groups
    const { error: deleteGroupsError } = await supabase
      .from('groups')
      .delete()
      .eq('trip_id', tripId)

    if (deleteGroupsError) {
      console.error('Error deleting groups:', deleteGroupsError)
      return NextResponse.json({ error: 'Failed to delete existing groups' }, { status: 500 })
    }

    console.log('✅ Deleted all existing groups')

    // Create new groups and assign pilgrims
    console.log('🏗️ Creating new groups...')
    
    let groupNumber = 1
    let currentGroupPilgrims = 0
    let currentGroupId: string | null = null

    for (const pilgrimId of finalPilgrimIds) {
      // Create new group if needed
      if (currentGroupPilgrims === 0) {
        const { data: newGroup, error: createGroupError } = await supabase
          .from('groups')
          .insert({
            trip_id: tripId,
            group_name: `Groep ${groupNumber}`,
            guide_id: groupNumber === 1 ? tripData.begeleider_id : null, // Assign guide to first group
            max_pilgrims: maxGroupSize
          })
          .select()
          .single()

        if (createGroupError) {
          console.error('❌ Error creating group:', createGroupError)
          return NextResponse.json({ error: 'Failed to create group', details: createGroupError.message }, { status: 500 })
        }

        if (!newGroup || !newGroup.id) {
          console.error('❌ Group created but no ID returned:', newGroup)
          return NextResponse.json({ error: 'Failed to create group: no ID returned' }, { status: 500 })
        }

        currentGroupId = newGroup.id
        console.log(`✅ Created ${newGroup.group_name} (ID: ${currentGroupId})`)
      }

      // Validate that we have a valid group ID
      if (!currentGroupId) {
        console.error('❌ No current group ID available for pilgrim:', pilgrimId)
        return NextResponse.json({ error: 'Failed to assign pilgrim: no group ID available' }, { status: 500 })
      }

      // Assign pilgrim to current group
      console.log(`🔗 Assigning pilgrim ${pilgrimId} to group ${currentGroupId}`)
      const { error: assignError } = await supabase
        .from('group_pilgrims')
        .insert({
          group_id: currentGroupId,
          pilgrim_id: pilgrimId
        })

      if (assignError) {
        console.error('❌ Error assigning pilgrim to group:', assignError)
        console.error('   Group ID:', currentGroupId)
        console.error('   Pilgrim ID:', pilgrimId)
        return NextResponse.json({ 
          error: 'Failed to assign pilgrim to group', 
          details: assignError.message,
          groupId: currentGroupId,
          pilgrimId: pilgrimId
        }, { status: 500 })
      }

      currentGroupPilgrims++
      console.log(`✅ Assigned pilgrim ${pilgrimId} to group ${currentGroupId} (${currentGroupPilgrims}/${maxGroupSize})`)

      // Move to next group if current group is full
      if (currentGroupPilgrims >= maxGroupSize) {
        groupNumber++
        currentGroupPilgrims = 0
        currentGroupId = null
        console.log(`📦 Group full, moving to next group (will be Groep ${groupNumber})`)
      }
    }

    console.log(`✅ Successfully refreshed groups for trip ${tripId}`)

    return NextResponse.json({ 
      message: 'Groups refreshed successfully',
      groupsCreated: groupNumber,
      pilgrimsAssigned: finalPilgrimIds.length
    })

  } catch (error) {
    console.error('Error refreshing groups:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
