// ============================================
// Delete Pilgrims by Trip ID
// ============================================
// This script deletes pilgrims that are linked to a specific trip
// from public.users, auth.users, and public.pilgrims tables
//
// Usage: node delete-pilgrims-by-trip.js <trip_id>
// Example: node delete-pilgrims-by-trip.js 123e4567-e89b-12d3-a456-426614174000

const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// Load environment variables from .env.local
function loadEnvFile() {
  const envPath = path.join(__dirname, '.env.local')
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8')
    const envLines = envContent.split('\n')
    
    for (const line of envLines) {
      const trimmedLine = line.trim()
      if (trimmedLine && !trimmedLine.startsWith('#')) {
        const [key, ...valueParts] = trimmedLine.split('=')
        if (key && valueParts.length > 0) {
          const value = valueParts.join('=').trim()
          process.env[key.trim()] = value
        }
      }
    }
  }
}

// Load environment variables
loadEnvFile()

// Get environment variables
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing environment variables:')
  console.error('   NEXT_PUBLIC_SUPABASE_URL')
  console.error('   SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

// Get trip ID from command line arguments
const tripId = process.argv[2]

if (!tripId) {
  console.error('❌ Missing trip ID argument')
  console.error('Usage: node delete-pilgrims-by-trip.js <trip_id>')
  console.error('Example: node delete-pilgrims-by-trip.js 123e4567-e89b-12d3-a456-426614174000')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function deletePilgrimsByTrip() {
  try {
    console.log(`🔍 Finding pilgrims linked to trip: ${tripId}`)
    
    // First, verify the trip exists
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .select('id, reisnaam, reiscode')
      .eq('id', tripId)
      .single()
    
    if (tripError || !trip) {
      console.error(`❌ Trip not found: ${tripId}`)
      console.error('Error:', tripError?.message || 'Unknown error')
      return
    }
    
    console.log(`📋 Trip found: ${trip.reisnaam} (${trip.reiscode})`)
    
    // First, delete all groups for this trip
    console.log('\n🗑️  Deleting all groups for this trip...')
    const { data: groups, error: groupsError } = await supabase
      .from('groups')
      .select('id, group_name')
      .eq('trip_id', tripId)
    
    if (groupsError) {
      console.error('❌ Error fetching groups:', groupsError)
    } else if (groups && groups.length > 0) {
      console.log(`📊 Found ${groups.length} groups to delete:`)
      groups.forEach(group => {
        console.log(`   - ${group.group_name}`)
      })
      
      // Delete all groups (this should cascade to group_pilgrims)
      const { error: deleteGroupsError } = await supabase
        .from('groups')
        .delete()
        .eq('trip_id', tripId)
      
      if (deleteGroupsError) {
        console.error('❌ Error deleting groups:', deleteGroupsError)
      } else {
        console.log(`✅ Successfully deleted ${groups.length} groups`)
      }
    } else {
      console.log('✅ No groups found for this trip')
    }
    
    // Get all pilgrims linked to this trip
    const { data: tripPilgrims, error: tripPilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select(`
        pilgrim_id,
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          email,
          auth_user_id
        )
      `)
      .eq('trip_id', tripId)
    
    if (tripPilgrimsError) {
      console.error('❌ Error fetching trip pilgrims:', tripPilgrimsError)
      return
    }
    
    if (!tripPilgrims || tripPilgrims.length === 0) {
      console.log('✅ No pilgrims found for this trip')
      return
    }
    
    console.log(`📊 Found ${tripPilgrims.length} pilgrims linked to this trip:`)
    tripPilgrims.forEach(tp => {
      console.log(`   - ${tp.pilgrim.voornaam} ${tp.pilgrim.achternaam} (${tp.pilgrim.email})`)
    })
    
    // Confirmation prompt
    console.log('\n⚠️  WARNING: This will permanently delete:')
    console.log('   - All groups for this trip')
    console.log('   - Pilgrim records from public.pilgrims')
    console.log('   - User records from public.users')
    console.log('   - Auth users from auth.users')
    console.log('   - All related data (room assignments, documents, etc.)')
    console.log('\nThis action cannot be undone!')
    
    // In a real scenario, you might want to add a confirmation prompt here
    // For now, we'll proceed with the deletion
    
    let deletedCount = 0
    let errorCount = 0
    
    // Delete each pilgrim
    for (const tripPilgrim of tripPilgrims) {
      const pilgrim = tripPilgrim.pilgrim
      
      try {
        console.log(`\n🗑️  Deleting pilgrim: ${pilgrim.voornaam} ${pilgrim.achternaam}`)
        
        // Step 1: Remove from trip_pilgrims (this should cascade to other tables)
        const { error: tripPilgrimError } = await supabase
          .from('trip_pilgrims')
          .delete()
          .eq('trip_id', tripId)
          .eq('pilgrim_id', pilgrim.id)
        
        if (tripPilgrimError) {
          console.error(`❌ Error removing from trip_pilgrims:`, tripPilgrimError.message)
          errorCount++
          continue
        }
        
        // Step 2: Delete from auth.users if auth_user_id exists
        if (pilgrim.auth_user_id) {
          const { error: authError } = await supabase.auth.admin.deleteUser(pilgrim.auth_user_id)
          
          if (authError) {
            console.error(`❌ Error deleting from auth.users:`, authError.message)
            // Continue with other deletions even if auth deletion fails
          } else {
            console.log(`✅ Deleted from auth.users`)
          }
        }
        
        // Step 3: Delete from public.pilgrims (this should cascade to public.users)
        const { error: pilgrimError } = await supabase
          .from('pilgrims')
          .delete()
          .eq('id', pilgrim.id)
        
        if (pilgrimError) {
          console.error(`❌ Error deleting from public.pilgrims:`, pilgrimError.message)
          errorCount++
          continue
        }
        
        console.log(`✅ Successfully deleted: ${pilgrim.voornaam} ${pilgrim.achternaam}`)
        deletedCount++
        
      } catch (error) {
        console.error(`❌ Unexpected error deleting ${pilgrim.voornaam} ${pilgrim.achternaam}:`, error.message)
        errorCount++
      }
    }
    
    console.log('\n🎉 Deletion completed!')
    console.log(`✅ Successfully deleted: ${deletedCount} pilgrims`)
    if (errorCount > 0) {
      console.log(`❌ Errors encountered: ${errorCount} pilgrims`)
    }
    
    // Verify deletion
    console.log('\n🔍 Verifying deletion...')
    const { data: remainingPilgrims, error: verifyError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)
    
    if (verifyError) {
      console.error('❌ Error verifying deletion:', verifyError)
    } else {
      const remainingCount = remainingPilgrims?.length || 0
      if (remainingCount === 0) {
        console.log('✅ All pilgrims successfully removed from trip')
      } else {
        console.log(`⚠️  ${remainingCount} pilgrims still linked to trip`)
      }
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the function
deletePilgrimsByTrip()
