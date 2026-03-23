// ============================================
// Remove Pilgrims from Trip (Keep Pilgrims)
// ============================================
// This script removes pilgrims from a specific trip
// but keeps the pilgrim records intact
// Useful for removing pilgrims from a trip without deleting them permanently
//
// Usage: node remove-pilgrims-from-trip.js <trip_id>
// Example: node remove-pilgrims-from-trip.js 123e4567-e89b-12d3-a456-426614174000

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
  console.error('Usage: node remove-pilgrims-from-trip.js <trip_id>')
  console.error('Example: node remove-pilgrims-from-trip.js 123e4567-e89b-12d3-a456-426614174000')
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

async function removePilgrimsFromTrip() {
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
          email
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
    
    // Confirmation
    console.log('\n⚠️  This will remove pilgrims from the trip but keep their records intact.')
    console.log('   - Pilgrims will be removed from trip_pilgrims')
    console.log('   - Room assignments will be removed (if any)')
    console.log('   - Pilgrim records will remain in the database')
    console.log('   - Pilgrims can be added to other trips later')
    
    const confirm = await askQuestion('\nAre you sure you want to proceed? (yes/no): ')
    
    if (confirm !== 'yes') {
      console.log('❌ Operation cancelled by user')
      rl.close()
      return
    }
    
    console.log('\n🚀 Starting removal process...')
    
    let removedCount = 0
    let errorCount = 0
    
    // Remove each pilgrim from the trip
    for (const tripPilgrim of tripPilgrims) {
      const pilgrim = tripPilgrim.pilgrim
      
      try {
        console.log(`\n🗑️  Removing pilgrim from trip: ${pilgrim.voornaam} ${pilgrim.achternaam}`)
        
        // Remove from trip_pilgrims
        const { error: tripPilgrimError } = await supabase
          .from('trip_pilgrims')
          .delete()
          .eq('trip_id', tripId)
          .eq('pilgrim_id', pilgrim.id)
        
        if (tripPilgrimError) {
          console.error(`❌ Error removing from trip:`, tripPilgrimError.message)
          errorCount++
          continue
        }
        
        // Remove from room assignments (if any)
        const { error: roomAssignmentError } = await supabase
          .from('room_assignments')
          .delete()
          .eq('pilgrim_id', pilgrim.id)
        
        if (roomAssignmentError) {
          console.error(`❌ Error removing room assignments:`, roomAssignmentError.message)
          // Continue even if room assignment removal fails
        } else {
          console.log(`✅ Removed room assignments`)
        }
        
        console.log(`✅ Successfully removed: ${pilgrim.voornaam} ${pilgrim.achternaam}`)
        removedCount++
        
      } catch (error) {
        console.error(`❌ Unexpected error removing ${pilgrim.voornaam} ${pilgrim.achternaam}:`, error.message)
        errorCount++
      }
    }
    
    console.log('\n🎉 Removal completed!')
    console.log(`✅ Successfully removed: ${removedCount} pilgrims from trip`)
    if (errorCount > 0) {
      console.log(`❌ Errors encountered: ${errorCount} pilgrims`)
    }
    
    // Verify removal
    console.log('\n🔍 Verifying removal...')
    const { data: remainingPilgrims, error: verifyError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)
    
    if (verifyError) {
      console.error('❌ Error verifying removal:', verifyError)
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
removePilgrimsFromTrip()
