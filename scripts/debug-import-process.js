// ============================================
// Debug Import Process
// ============================================
// This script helps debug why groups are not being created during import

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

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function debugImportProcess() {
  try {
    const tripId = '5f4790a3-1882-424c-8e15-a00527aa2c27'
    
    console.log('🔍 Debugging import process for trip:', tripId)
    console.log('=' .repeat(60))
    
    // 1. Check trip details
    console.log('\n1️⃣ Trip Details:')
    const { data: trip, error: tripError } = await supabase
      .from('trips')
      .select('*')
      .eq('id', tripId)
      .single()
    
    if (tripError) {
      console.error('❌ Error fetching trip:', tripError)
    } else {
      console.log('✅ Trip found:', trip.reisnaam)
      console.log('   - Max groepsgrootte:', trip.max_groepsgrootte)
      console.log('   - Organisatie ID:', trip.organisatie_id)
      console.log('   - Begeleider ID:', trip.begeleider_id)
    }
    
    // 2. Check trip settings
    console.log('\n2️⃣ Trip Settings:')
    const { data: settings, error: settingsError } = await supabase
      .from('trip_settings')
      .select('*')
      .eq('organisatie_id', trip.organisatie_id)
      .single()
    
    if (settingsError) {
      console.log('⚠️ No trip settings found:', settingsError.message)
    } else {
      console.log('✅ Trip settings found:')
      console.log('   - Max groepsgrootte:', settings.max_groepsgrootte)
    }
    
    // 3. Check pilgrims in trip
    console.log('\n3️⃣ Pilgrims in Trip:')
    const { data: tripPilgrims, error: pilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)
    
    if (pilgrimsError) {
      console.error('❌ Error fetching trip pilgrims:', pilgrimsError)
    } else {
      console.log(`✅ Found ${tripPilgrims.length} pilgrims in trip`)
      if (tripPilgrims.length > 0) {
        console.log('   - Pilgrim IDs:', tripPilgrims.map(p => p.pilgrim_id).slice(0, 3), '...')
      }
    }
    
    // 4. Check existing groups
    console.log('\n4️⃣ Existing Groups:')
    const { data: groups, error: groupsError } = await supabase
      .from('groups')
      .select('*')
      .eq('trip_id', tripId)
    
    if (groupsError) {
      console.error('❌ Error fetching groups:', groupsError)
    } else {
      console.log(`✅ Found ${groups.length} groups for trip`)
      groups.forEach(group => {
        console.log(`   - ${group.group_name} (max: ${group.max_pilgrims})`)
      })
    }
    
    // 5. Check group assignments
    console.log('\n5️⃣ Group Assignments:')
    const { data: assignments, error: assignmentsError } = await supabase
      .from('group_pilgrims')
      .select(`
        group_id,
        pilgrim_id,
        groups!inner(group_name, trip_id)
      `)
      .eq('groups.trip_id', tripId)
    
    if (assignmentsError) {
      console.error('❌ Error fetching group assignments:', assignmentsError)
    } else {
      console.log(`✅ Found ${assignments.length} group assignments`)
      if (assignments.length > 0) {
        assignments.forEach(assignment => {
          console.log(`   - Pilgrim ${assignment.pilgrim_id} in ${assignment.groups.group_name}`)
        })
      }
    }
    
    // 6. Test group creation manually
    console.log('\n6️⃣ Testing Group Creation:')
    try {
      const testGroup = {
        trip_id: tripId,
        group_name: 'Test Groep',
        max_pilgrims: 15
      }
      
      const { data: newGroup, error: createError } = await supabase
        .from('groups')
        .insert(testGroup)
        .select()
        .single()
      
      if (createError) {
        console.error('❌ Error creating test group:', createError)
        console.error('   This indicates RLS policy issues!')
      } else {
        console.log('✅ Test group created successfully:', newGroup.id)
        
        // Clean up test group
        await supabase
          .from('groups')
          .delete()
          .eq('id', newGroup.id)
        console.log('🧹 Test group cleaned up')
      }
    } catch (error) {
      console.error('❌ Unexpected error during group creation test:', error)
    }
    
    console.log('\n' + '=' .repeat(60))
    console.log('🎯 Debug Summary:')
    console.log(`   - Trip: ${trip?.reisnaam || 'Not found'}`)
    console.log(`   - Pilgrims in trip: ${tripPilgrims?.length || 0}`)
    console.log(`   - Existing groups: ${groups?.length || 0}`)
    console.log(`   - Group assignments: ${assignments?.length || 0}`)
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the function
debugImportProcess()
