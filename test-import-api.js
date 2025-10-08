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

async function testGroupService() {
  console.log('🔍 Testing group service functions...\n')
  
  const tripId = '5f4790a3-1882-424c-8e15-a00527aa2c27'
  
  try {
    // 1. Get all pilgrims linked to trip
    console.log('1️⃣ Getting pilgrims linked to trip...')
    const { data: tripPilgrims, error: tripPilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id')
      .eq('trip_id', tripId)
    
    if (tripPilgrimsError) {
      console.error('❌ Trip pilgrims error:', tripPilgrimsError)
      return
    }
    
    const allPilgrimIds = tripPilgrims.map(tp => tp.pilgrim_id)
    console.log(`✅ Found ${allPilgrimIds.length} pilgrims:`, allPilgrimIds)
    
    // 2. Test getNextAvailableGroup
    console.log('\n2️⃣ Testing getNextAvailableGroup...')
    
    // First, get existing groups
    const { data: existingGroups, error: groupsError } = await supabase
      .from('groups')
      .select('*')
      .eq('trip_id', tripId)
    
    if (groupsError) {
      console.error('❌ Groups error:', groupsError)
      return
    }
    
    console.log(`✅ Found ${existingGroups.length} existing groups`)
    
    // Simulate getNextAvailableGroup logic
    const maxPilgrims = 10
    let availableGroup = null
    
    // Find a group that has space
    for (const group of existingGroups) {
      // Get pilgrim count for this group
      const { data: groupPilgrims, error: groupPilgrimsError } = await supabase
        .from('group_pilgrims')
        .select('pilgrim_id')
        .eq('group_id', group.id)
      
      if (groupPilgrimsError) {
        console.error('❌ Group pilgrims error:', groupPilgrimsError)
        continue
      }
      
      const pilgrimCount = groupPilgrims.length
      console.log(`   - ${group.group_name}: ${pilgrimCount}/${group.max_pilgrims} pilgrims`)
      
      if (pilgrimCount < group.max_pilgrims) {
        availableGroup = group
        console.log(`   ✅ Found available group: ${group.group_name}`)
        break
      }
    }
    
    // If no group has space, create a new one
    if (!availableGroup) {
      console.log('   ℹ️ No group has space, creating new group...')
      const nextGroupNumber = existingGroups.length + 1
      
      const { data: newGroup, error: createError } = await supabase
        .from('groups')
        .insert({
          trip_id: tripId,
          group_name: `Groep ${nextGroupNumber}`,
          max_pilgrims: maxPilgrims
        })
        .select()
        .single()
      
      if (createError) {
        console.error('❌ Group creation error:', createError)
        return
      }
      
      availableGroup = newGroup
      console.log(`   ✅ Created new group: ${newGroup.group_name}`)
    }
    
    // 3. Test assigning pilgrims to groups
    console.log('\n3️⃣ Testing pilgrim assignments...')
    
    let assignedCount = 0
    for (const pilgrimId of allPilgrimIds) {
      // Check if pilgrim is already assigned
      const { data: existingAssignment } = await supabase
        .from('group_pilgrims')
        .select('*')
        .eq('pilgrim_id', pilgrimId)
        .single()
      
      if (existingAssignment) {
        console.log(`   ℹ️ Pilgrim ${pilgrimId} already assigned, skipping`)
        continue
      }
      
      // Get current group (might need to create new one if current is full)
      const { data: currentGroups, error: currentGroupsError } = await supabase
        .from('groups')
        .select('*')
        .eq('trip_id', tripId)
        .order('created_at', { ascending: true })
      
      if (currentGroupsError) {
        console.error('❌ Current groups error:', currentGroupsError)
        continue
      }
      
      let targetGroup = null
      
      // Find a group with space
      for (const group of currentGroups) {
        const { data: groupPilgrims, error: groupPilgrimsError } = await supabase
          .from('group_pilgrims')
          .select('pilgrim_id')
          .eq('group_id', group.id)
        
        if (groupPilgrimsError) continue
        
        const pilgrimCount = groupPilgrims.length
        if (pilgrimCount < group.max_pilgrims) {
          targetGroup = group
          break
        }
      }
      
      // If no group has space, create new one
      if (!targetGroup) {
        const nextGroupNumber = currentGroups.length + 1
        const { data: newGroup, error: createError } = await supabase
          .from('groups')
          .insert({
            trip_id: tripId,
            group_name: `Groep ${nextGroupNumber}`,
            max_pilgrims: maxPilgrims
          })
          .select()
          .single()
        
        if (createError) {
          console.error('❌ Group creation error:', createError)
          continue
        }
        
        targetGroup = newGroup
        console.log(`   ✅ Created new group: ${newGroup.group_name}`)
      }
      
      // Assign pilgrim to group
      const { data: assignment, error: assignError } = await supabase
        .from('group_pilgrims')
        .insert({
          group_id: targetGroup.id,
          pilgrim_id: pilgrimId
        })
        .select()
        .single()
      
      if (assignError) {
        console.error(`❌ Assignment error for pilgrim ${pilgrimId}:`, assignError)
      } else {
        console.log(`   ✅ Assigned pilgrim ${pilgrimId} to ${targetGroup.group_name}`)
        assignedCount++
      }
    }
    
    console.log(`\n🎉 Successfully assigned ${assignedCount} pilgrims to groups`)
    
    // 4. Show final result
    console.log('\n4️⃣ Final groups:')
    const { data: finalGroups, error: finalGroupsError } = await supabase
      .from('groups')
      .select(`
        *,
        group_pilgrims(count)
      `)
      .eq('trip_id', tripId)
      .order('created_at', { ascending: true })
    
    if (finalGroupsError) {
      console.error('❌ Final groups error:', finalGroupsError)
    } else {
      finalGroups.forEach(group => {
        console.log(`   - ${group.group_name}: ${group.group_pilgrims[0]?.count || 0}/${group.max_pilgrims} pilgrims`)
      })
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

testGroupService()
