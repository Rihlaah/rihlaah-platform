// ============================================
// Delete Specific Users from auth.users
// ============================================
// This script deletes specific users from auth.users table
// Based on the provided user IDs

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

// Specific user IDs to delete
const userIdsToDelete = [
  '36f8e832-d57b-4f23-a82c-e9bad34560b6', // mohammed.benkacem@email.com
  '76108137-0c7e-45bb-a93f-95e2a1d5bece', // rashid.benlahcen@email.com
  'b9b26734-829b-4d3a-9441-4895c8f48c58', // sara.benali@email.com
  'bcd5c1ec-6312-4d16-a128-221cac1a2c0a', // rashid.el-haddad@email.com
  '872ada3d-8a24-4286-a8bf-23b4df2d8f36', // hassan.el-karim@email.com
  '3fd4b399-b21f-4af3-a15a-ee6a0b944a3b', // mariam.al-hassan@email.com
  '9f34c9c9-21e5-4f18-aec8-ebcfa70befb0', // asma.al-sabah@email.com
  '4b5986db-dc75-4a39-aa8f-7a4815e23c68', // ahmed.al-badawi@email.com
  '79fac52f-5c23-4fd0-ad58-fe595099fa24', // sara.el-mahdi@email.com
  '4cbaff67-c4dc-4bb3-b044-3e933be0ddfc', // bilal.al-amiri@email.com
  'd780e489-8072-4312-ba43-f6f865dfc5ef', // bilal.el-mokhtar@email.com
  '1c66b4f3-85b1-44e3-81f7-37c63290ee8a'  // zaynab.al-khatib@email.com
]

async function deleteSpecificUsers() {
  try {
    console.log(`🔍 Deleting ${userIdsToDelete.length} specific users from auth.users...`)
    
    let successCount = 0
    let errorCount = 0
    
    for (const userId of userIdsToDelete) {
      try {
        const { error: authError } = await supabase.auth.admin.deleteUser(userId)
        
        if (authError) {
          console.error(`❌ Error deleting user ${userId}:`, authError.message)
          errorCount++
        } else {
          console.log(`✅ Deleted user ${userId}`)
          successCount++
        }
      } catch (error) {
        console.error(`❌ Error deleting user ${userId}:`, error.message)
        errorCount++
      }
    }
    
    console.log('\n🎉 Deletion completed!')
    console.log(`✅ Successfully deleted: ${successCount} users`)
    console.log(`❌ Failed to delete: ${errorCount} users`)
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the function
deleteSpecificUsers()
