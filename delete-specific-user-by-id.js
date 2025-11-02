/**
 * Script to delete a specific user by public.users ID
 * Deletes from both public.users and auth.users
 */

require('dotenv').config({ path: '.env.local' })
require('dotenv').config() // Fallback to .env

const { createClient } = require('@supabase/supabase-js')

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase environment variables')
  console.error('Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
})

const userId = '5c19d3a6-0820-4437-90be-a5a1e8caa8b2'

async function deleteUser() {
  try {
    console.log(`🔍 Looking up user with ID: ${userId}`)

    // First try as public.users.id
    let { data: user, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('id, email, auth_user_id, role, voornaam, achternaam')
      .eq('id', userId)
      .single()

    // If not found, try as auth_user_id
    if (fetchError && fetchError.code === 'PGRST116') {
      console.log(`   Not found as public.users.id, trying as auth_user_id...`)
      const result = await supabaseAdmin
        .from('users')
        .select('id, email, auth_user_id, role, voornaam, achternaam')
        .eq('auth_user_id', userId)
        .maybeSingle()
      
      user = result.data
      fetchError = result.error
    }

    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('❌ Error fetching user:', fetchError)
      process.exit(1)
    }

    if (!user) {
      console.log(`⚠️  User ${userId} not found in public.users (tried both as id and auth_user_id)`)
      console.log('   Attempting to delete from auth.users directly...')
      
      // Try to delete from auth.users directly using the ID
      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(userId)
      
      if (deleteAuthError) {
        console.error('❌ Error deleting auth user:', deleteAuthError)
        console.log('   User not found in either public.users or auth.users')
        process.exit(1)
      }
      
      console.log('✅ Successfully deleted from auth.users (user was not in public.users)')
      process.exit(0)
    }

    console.log(`✅ Found user:`)
    console.log(`   ID: ${user.id}`)
    console.log(`   Email: ${user.email}`)
    console.log(`   Role: ${user.role}`)
    console.log(`   Name: ${user.voornaam} ${user.achternaam}`)
    console.log(`   Auth User ID: ${user.auth_user_id}`)

    // Delete from public.users first
    console.log('\n🗑️  Deleting from public.users...')
    const { error: deleteUserError } = await supabaseAdmin
      .from('users')
      .delete()
      .eq('id', userId)

    if (deleteUserError) {
      console.error('❌ Error deleting user from public.users:', deleteUserError)
      process.exit(1)
    }

    console.log('✅ Successfully deleted from public.users')

    // Delete from auth.users
    if (user.auth_user_id) {
      console.log('\n🗑️  Deleting from auth.users...')
      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(user.auth_user_id)

      if (deleteAuthError) {
        console.error('❌ Error deleting auth user:', deleteAuthError)
        console.log('⚠️  Note: User was already deleted from public.users')
        process.exit(1)
      }

      console.log('✅ Successfully deleted from auth.users')
    } else {
      console.log('⚠️  No auth_user_id found, skipping auth.users deletion')
    }

    console.log('\n✅ User deleted successfully from both tables!')
    process.exit(0)

  } catch (error) {
    console.error('❌ Unexpected error:', error)
    process.exit(1)
  }
}

deleteUser()

