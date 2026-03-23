/**
 * Delete Orphaned Auth Users
 * 
 * This script uses the Supabase Admin API to delete orphaned auth users
 * that exist in auth.users but not in public.users
 * 
 * Usage:
 *   node delete-orphaned-auth-users.js
 * 
 * IMPORTANT:
 * - Make sure you have SUPABASE_SERVICE_ROLE_KEY set in your environment
 * - Run the SQL verification script first to confirm these users are orphaned
 * - This action is PERMANENT and cannot be undone
 */

import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'

// Load environment variables
dotenv.config()

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Error: Missing required environment variables')
  console.error('   Required: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

// Create Supabase admin client
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

// List of orphaned auth user IDs to delete
const orphanedAuthUserIds = [
  'ada73353-2b02-4c24-9a80-3994d67d10f3',
  '5aef6512-5bb1-4995-b304-edd59998740d',
  '8166d986-1365-4563-9abe-56bf84209665',
  '4c83dbd9-79bd-415c-b628-34304c0f9a93',
  'c314e658-e437-4178-a9c0-5540ffb3829f',
  '95a0a7ec-4ee6-424c-8e07-d5889916fd24',
  '443fe1d3-0e7c-4e61-a657-61bf0accb6ae',
  'c84bc321-b388-43ed-b988-944f93484ba3',
  'b3bc7ca9-1166-4306-9e05-4eba976c98ee',
  '1c4f4587-352c-4a60-b54f-1c773570307e',
  '10e0b9a9-6ea6-43e6-8971-c388a34db187'
]

/**
 * Verify a user is orphaned (not in public.users)
 */
async function verifyOrphaned(userId) {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id')
    .eq('auth_user_id', userId)
    .single()

  if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
    throw error
  }

  return !data // If no data found, user is orphaned
}

/**
 * Delete a single auth user
 */
async function deleteAuthUser(userId) {
  try {
    // First verify the user is orphaned
    const isOrphaned = await verifyOrphaned(userId)
    
    if (!isOrphaned) {
      console.log(`⚠️  SKIPPING ${userId} - User exists in public.users!`)
      return { success: false, skipped: true, reason: 'Exists in public.users' }
    }

    // Get user info before deletion for logging
    const { data: userInfo } = await supabaseAdmin.auth.admin.getUserById(userId)
    const email = userInfo?.user?.email || 'unknown'

    // Delete the auth user
    const { data, error } = await supabaseAdmin.auth.admin.deleteUser(userId)

    if (error) {
      console.error(`❌ Failed to delete ${userId} (${email}):`, error.message)
      return { success: false, error: error.message }
    }

    console.log(`✅ Deleted ${userId} (${email})`)
    return { success: true }
  } catch (error) {
    console.error(`❌ Error deleting ${userId}:`, error.message)
    return { success: false, error: error.message }
  }
}

/**
 * Main function to delete all orphaned auth users
 */
async function main() {
  console.log('🚀 Starting deletion of orphaned auth users...')
  console.log(`📋 Total users to process: ${orphanedAuthUserIds.length}\n`)

  const results = {
    success: 0,
    failed: 0,
    skipped: 0,
    errors: []
  }

  // Process each user sequentially to avoid overwhelming the API
  for (const userId of orphanedAuthUserIds) {
    const result = await deleteAuthUser(userId)
    
    if (result.success) {
      results.success++
    } else if (result.skipped) {
      results.skipped++
    } else {
      results.failed++
      results.errors.push({ userId, error: result.error })
    }

    // Small delay between deletions to be gentle on the API
    await new Promise(resolve => setTimeout(resolve, 200))
  }

  // Summary
  console.log('\n' + '='.repeat(60))
  console.log('📊 Deletion Summary:')
  console.log('='.repeat(60))
  console.log(`✅ Successfully deleted: ${results.success}`)
  console.log(`⚠️  Skipped (not orphaned): ${results.skipped}`)
  console.log(`❌ Failed: ${results.failed}`)
  
  if (results.errors.length > 0) {
    console.log('\n❌ Errors:')
    results.errors.forEach(({ userId, error }) => {
      console.log(`   - ${userId}: ${error}`)
    })
  }

  console.log('='.repeat(60))
}

// Run the script
main()
  .then(() => {
    console.log('\n✨ Script completed')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n💥 Fatal error:', error)
    process.exit(1)
  })

