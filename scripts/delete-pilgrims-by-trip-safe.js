// ============================================
// Delete Pilgrims by Trip ID (Safe Version)
// ============================================
// This script deletes pilgrims that are linked to a specific trip
// from public.users, auth.users, and public.pilgrims tables
// Includes confirmation prompts for safety
//
// Usage: node delete-pilgrims-by-trip-safe.js <trip_id>
// Example: node delete-pilgrims-by-trip-safe.js 123e4567-e89b-12d3-a456-426614174000

const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')
const readline = require('readline')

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
  console.error('Usage: node delete-pilgrims-by-trip-safe.js <trip_id>')
  console.error('Example: node delete-pilgrims-by-trip-safe.js 123e4567-e89b-12d3-a456-426614174000')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

// Create readline interface for user input
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

// Helper function to ask for confirmation
function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer.trim().toLowerCase())
    })
  })
}

async function deletePilgrimsByTripSafe() {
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
      rl.close()
      return
    }
    
    console.log(`📋 Trip found: ${trip.reisnaam} (${trip.reiscode})`)
    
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
      rl.close()
      return
    }
    
    if (!tripPilgrims || tripPilgrims.length === 0) {
      console.log('✅ No pilgrims found for this trip')
      rl.close()
      return
    }
    
    console.log(`\n📊 Found ${tripPilgrims.length} pilgrims linked to this trip:`)
    tripPilgrims.forEach((tp, index) => {
      console.log(`   ${index + 1}. ${tp.pilgrim.voornaam} ${tp.pilgrim.achternaam} (${tp.pilgrim.email})`)
    })
    
    // First confirmation
    console.log('\n⚠️  WARNING: This will permanently delete:')
    console.log('   - Pilgrim records from public.pilgrims')
    console.log('   - User records from public.users')
    console.log('   - Auth users from auth.users')
    console.log('   - All related data (room assignments, documents, etc.)')
    console.log('\nThis action cannot be undone!')
    
    const firstConfirm = await askQuestion('\nAre you sure you want to proceed? (yes/no): ')
    
    if (firstConfirm !== 'yes') {
      console.log('❌ Operation cancelled by user')
      rl.close()
      return
    }
    
    // Second confirmation with trip name
    const secondConfirm = await askQuestion(`\nType the trip name "${trip.reisnaam}" to confirm deletion: `)
    
    if (secondConfirm !== trip.reisnaam) {
      console.log('❌ Trip name does not match. Operation cancelled.')
      rl.close()
      return
    }
    
    // Final confirmation
    const finalConfirm = await askQuestion('\nThis is your final chance. Type "DELETE" to proceed: ')
    
    if (finalConfirm !== 'delete') {
      console.log('❌ Final confirmation failed. Operation cancelled.')
      rl.close()
      return
    }
    
    console.log('\n🚀 Starting deletion process...')
    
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
  } finally {
    rl.close()
  }
}

// Run the function
deletePilgrimsByTripSafe()
