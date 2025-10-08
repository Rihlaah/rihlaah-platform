// ============================================
// Delete Pilgrims from auth.users
// ============================================
// This script deletes pilgrims from auth.users table
// Run this after running the SQL scripts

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

async function deletePilgrimsFromAuth() {
  try {
    console.log('🔍 Finding pilgrims in auth.users...')
    
    // Get all pilgrim users from public.users
    const { data: pilgrimUsers, error: userError } = await supabase
      .from('users')
      .select('auth_user_id, email')
      .eq('role', 'pilgrim')
    
    if (userError) {
      console.error('❌ Error fetching pilgrim users:', userError)
      return
    }
    
    if (!pilgrimUsers || pilgrimUsers.length === 0) {
      console.log('✅ No pilgrims found in public.users')
      return
    }
    
    console.log(`📊 Found ${pilgrimUsers.length} pilgrims to delete from auth.users`)
    
    // Delete from auth.users
    for (const pilgrim of pilgrimUsers) {
      try {
        const { error: authError } = await supabase.auth.admin.deleteUser(pilgrim.auth_user_id)
        
        if (authError) {
          console.error(`❌ Error deleting ${pilgrim.email}:`, authError.message)
        } else {
          console.log(`✅ Deleted ${pilgrim.email} from auth.users`)
        }
      } catch (error) {
        console.error(`❌ Error deleting ${pilgrim.email}:`, error.message)
      }
    }
    
    console.log('🎉 Finished deleting pilgrims from auth.users')
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the function
deletePilgrimsFromAuth()