#!/usr/bin/env node

/**
 * Script to delete trip schedule (activiteiten) for a specific trip
 * Usage: node scripts/delete-trip-schedule.js <tripId>
 * 
 * This script is useful for testing purposes to reset a trip's schedule
 * so it can be regenerated with updated data.
 */

const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// Load environment variables from .env file
function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env')
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8')
    const envVars = {}
    
    envContent.split('\n').forEach(line => {
      const [key, ...valueParts] = line.split('=')
      if (key && valueParts.length > 0) {
        const value = valueParts.join('=').trim()
        envVars[key.trim()] = value.replace(/^["']|["']$/g, '') // Remove quotes
      }
    })
    
    return envVars
  }
  return {}
}

// Load environment variables
const envVars = loadEnvFile()
const supabaseUrl = envVars.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceRoleKey = envVars.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceRoleKey) {
  console.error('❌ Error: Missing required environment variables')
  console.error('')
  console.error('Please create a .env file in the project root with the following variables:')
  console.error('')
  console.error('NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url')
  console.error('SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key')
  console.error('')
  console.error('You can find these values in your Supabase project settings:')
  console.error('- Project URL: Settings > API > Project URL')
  console.error('- Service Role Key: Settings > API > service_role key (secret)')
  console.error('')
  console.error('Example .env file:')
  console.error('NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co')
  console.error('SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function deleteTripSchedule(tripId) {
  try {
    console.log(`🔍 Looking for activities for trip: ${tripId}`)
    
    // First, check if the trip exists
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .select('id, naam, startdatum, einddatum')
      .eq('id', tripId)
      .single()

    if (tripError) {
      console.error('❌ Error fetching trip:', tripError.message)
      return false
    }

    if (!trip) {
      console.error(`❌ Trip with ID ${tripId} not found`)
      return false
    }

    console.log(`✅ Found trip: "${trip.naam}" (${trip.startdatum} - ${trip.einddatum})`)

    // Check existing activities
    const { data: existingActivities, error: activitiesError } = await supabase
      .from('activiteiten')
      .select('id, naam, datum, tijd')
      .eq('reis_id', tripId)

    if (activitiesError) {
      console.error('❌ Error fetching activities:', activitiesError.message)
      return false
    }

    if (!existingActivities || existingActivities.length === 0) {
      console.log('ℹ️  No activities found for this trip')
      return true
    }

    console.log(`📋 Found ${existingActivities.length} activities:`)
    existingActivities.forEach((activity, index) => {
      console.log(`   ${index + 1}. ${activity.datum} ${activity.tijd} - ${activity.naam}`)
    })

    // Delete all activities for this trip
    const { error: deleteError } = await supabase
      .from('activiteiten')
      .delete()
      .eq('reis_id', tripId)

    if (deleteError) {
      console.error('❌ Error deleting activities:', deleteError.message)
      return false
    }

    console.log(`✅ Successfully deleted ${existingActivities.length} activities for trip "${trip.naam}"`)
    console.log('🎯 You can now regenerate the schedule using the "Schema aanmaken" button')
    
    return true

  } catch (error) {
    console.error('❌ Unexpected error:', error.message)
    return false
  }
}

async function main() {
  const tripId = process.argv[2]

  if (!tripId) {
    console.log('📖 Usage: node scripts/delete-trip-schedule.js <tripId>')
    console.log('')
    console.log('Examples:')
    console.log('  node scripts/delete-trip-schedule.js 5f4790a3-1882-424c-8e15-a00527aa2c27')
    console.log('  node scripts/delete-trip-schedule.js abc123-def456-ghi789')
    console.log('')
    console.log('💡 Tip: You can find trip IDs in the URL when viewing a trip:')
    console.log('   /dashboard/organisator/reizen/[tripId]')
    process.exit(1)
  }

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (!uuidRegex.test(tripId)) {
    console.error('❌ Error: Invalid trip ID format')
    console.error('Trip ID should be a valid UUID (e.g., 5f4790a3-1882-424c-8e15-a00527aa2c27)')
    process.exit(1)
  }

  console.log('🗑️  Trip Schedule Deletion Script')
  console.log('================================')
  console.log('')

  const success = await deleteTripSchedule(tripId)
  
  console.log('')
  if (success) {
    console.log('🎉 Script completed successfully!')
    process.exit(0)
  } else {
    console.log('💥 Script failed!')
    process.exit(1)
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason)
  process.exit(1)
})

// Run the script
main()
