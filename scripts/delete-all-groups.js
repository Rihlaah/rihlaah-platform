const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

// Load environment variables from .env.local
function loadEnvFile() {
  try {
    const envPath = path.join(__dirname, '.env.local')
    const envContent = fs.readFileSync(envPath, 'utf8')
    
    envContent.split('\n').forEach(line => {
      const [key, ...valueParts] = line.split('=')
      if (key && valueParts.length > 0) {
        const value = valueParts.join('=').trim()
        if (!process.env[key]) {
          process.env[key] = value
        }
      }
    })
  } catch (error) {
    console.error('❌ Could not load .env.local file:', error.message)
    process.exit(1)
  }
}

loadEnvFile()

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase environment variables')
  console.error('Make sure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set in .env.local')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

async function deleteAllGroups() {
  try {
    console.log('🔍 Finding all groups...')
    
    // First, get all groups to show what we're deleting
    const { data: groups, error: fetchError } = await supabase
      .from('groups')
      .select('id, group_name, trip_id')
    
    if (fetchError) {
      console.error('❌ Error fetching groups:', fetchError)
      return
    }
    
    if (!groups || groups.length === 0) {
      console.log('ℹ️ No groups found to delete')
      return
    }
    
    console.log(`📊 Found ${groups.length} groups to delete:`)
    groups.forEach(group => {
      console.log(`  - ${group.group_name} (ID: ${group.id})`)
    })
    
    // Delete all group_pilgrims first (foreign key constraint)
    console.log('\n🗑️ Deleting group_pilgrims...')
    const { error: deletePilgrimsError } = await supabase
      .from('group_pilgrims')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Delete all
    
    if (deletePilgrimsError) {
      console.error('❌ Error deleting group_pilgrims:', deletePilgrimsError)
      return
    }
    
    console.log('✅ Deleted all group_pilgrims')
    
    // Delete all groups
    console.log('\n🗑️ Deleting groups...')
    const { error: deleteGroupsError } = await supabase
      .from('groups')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000') // Delete all
    
    if (deleteGroupsError) {
      console.error('❌ Error deleting groups:', deleteGroupsError)
      return
    }
    
    console.log('✅ Deleted all groups')
    console.log(`🎉 Successfully deleted ${groups.length} groups and all their pilgrim assignments`)
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the cleanup
deleteAllGroups()
