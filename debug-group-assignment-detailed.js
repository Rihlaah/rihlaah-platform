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

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase environment variables')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function debugGroupAssignment() {
  console.log('🔍 Debugging group assignment process...\n')
  
  const tripId = '5f4790a3-1882-424c-8e15-a00527aa2c27' // Replace with your trip ID
  
  try {
    // 1. Check trip details
    console.log('1️⃣ Checking trip details...')
    const { data: tripData, error: tripError } = await supabase
      .from('trips')
      .select('*')
      .eq('id', tripId)
      .single()
    
    if (tripError) {
      console.error('❌ Trip error:', tripError)
      return
    }
    
    console.log('✅ Trip found:', {
      id: tripData.id,
      reisnaam: tripData.reisnaam,
      max_groepsgrootte: tripData.max_groepsgrootte,
      begeleider_id: tripData.begeleider_id
    })
    
    // 2. Check pilgrims linked to trip
    console.log('\n2️⃣ Checking pilgrims linked to trip...')
    const { data: tripPilgrims, error: tripPilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)
    
    if (tripPilgrimsError) {
      console.error('❌ Trip pilgrims error:', tripPilgrimsError)
      return
    }
    
    console.log(`✅ Found ${tripPilgrims.length} pilgrims linked to trip`)
    
    // 3. Check existing groups
    console.log('\n3️⃣ Checking existing groups...')
    const { data: existingGroups, error: groupsError } = await supabase
      .from('groups')
      .select('*')
      .eq('trip_id', tripId)
    
    if (groupsError) {
      console.error('❌ Groups error:', groupsError)
      return
    }
    
    console.log(`✅ Found ${existingGroups.length} existing groups`)
    existingGroups.forEach(group => {
      console.log(`   - ${group.group_name} (max: ${group.max_pilgrims}, guide: ${group.guide_id || 'none'})`)
    })
    
    // 4. Check group_pilgrims assignments
    console.log('\n4️⃣ Checking group assignments...')
    const { data: groupAssignments, error: assignmentsError } = await supabase
      .from('group_pilgrims')
      .select('*')
      .in('pilgrim_id', tripPilgrims.map(tp => tp.pilgrim_id))
    
    if (assignmentsError) {
      console.error('❌ Group assignments error:', assignmentsError)
      return
    }
    
    console.log(`✅ Found ${groupAssignments.length} group assignments`)
    groupAssignments.forEach(assignment => {
      console.log(`   - Pilgrim ${assignment.pilgrim_id} → Group ${assignment.group_id}`)
    })
    
    // 5. Test group creation
    console.log('\n5️⃣ Testing group creation...')
    const { data: newGroup, error: createError } = await supabase
      .from('groups')
      .insert({
        trip_id: tripId,
        group_name: 'Test Groep',
        max_pilgrims: tripData.max_groepsgrootte || 15
      })
      .select()
      .single()
    
    if (createError) {
      console.error('❌ Group creation error:', createError)
    } else {
      console.log('✅ Group creation successful:', newGroup)
      
      // Clean up test group
      await supabase
        .from('groups')
        .delete()
        .eq('id', newGroup.id)
      console.log('🧹 Test group cleaned up')
    }
    
    // 6. Test pilgrim assignment
    if (tripPilgrims.length > 0) {
      console.log('\n6️⃣ Testing pilgrim assignment...')
      const testPilgrimId = tripPilgrims[0].pilgrim_id
      
      // Create a test group first
      const { data: testGroup, error: testGroupError } = await supabase
        .from('groups')
        .insert({
          trip_id: tripId,
          group_name: 'Test Assignment Groep',
          max_pilgrims: tripData.max_groepsgrootte || 15
        })
        .select()
        .single()
      
      if (testGroupError) {
        console.error('❌ Test group creation error:', testGroupError)
      } else {
        console.log('✅ Test group created:', testGroup.id)
        
        // Try to assign pilgrim
        const { data: assignment, error: assignError } = await supabase
          .from('group_pilgrims')
          .insert({
            group_id: testGroup.id,
            pilgrim_id: testPilgrimId
          })
          .select()
          .single()
        
        if (assignError) {
          console.error('❌ Pilgrim assignment error:', assignError)
        } else {
          console.log('✅ Pilgrim assignment successful:', assignment)
        }
        
        // Clean up test data
        await supabase
          .from('group_pilgrims')
          .delete()
          .eq('group_id', testGroup.id)
        
        await supabase
          .from('groups')
          .delete()
          .eq('id', testGroup.id)
        
        console.log('🧹 Test data cleaned up')
      }
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

debugGroupAssignment()
