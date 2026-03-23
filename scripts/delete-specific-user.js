// ============================================
// Delete Specific User Script (JavaScript)
// ============================================
// This script removes a specific user from both public.users and auth.users
// User ID: 6c311aaf-0c22-4f72-a151-0bf53a67764b

import { createClient } from '@supabase/supabase-js'

// Initialize Supabase client with service role key for admin access
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const userIdToDelete = '6c311aaf-0c22-4f72-a151-0bf53a67764b'

async function deleteSpecificUser() {
  try {
    console.log('🗑️  Starting deletion process for user:', userIdToDelete)
    
    // ============================================
    // 1. Check if user exists in public.users
    // ============================================
    
    console.log('\n📋 Checking user in public.users...')
    const { data: publicUser, error: publicUserError } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', userIdToDelete)
      .single()
    
    if (publicUserError && publicUserError.code !== 'PGRST116') {
      console.error('❌ Error checking public.users:', publicUserError)
      return
    }
    
    if (publicUser) {
      console.log('✅ Found user in public.users:', {
        id: publicUser.id,
        email: publicUser.email,
        role: publicUser.role,
        status: publicUser.status
      })
    } else {
      console.log('ℹ️  User not found in public.users')
    }
    
    // ============================================
    // 2. Check if user exists in auth.users
    // ============================================
    
    console.log('\n📋 Checking user in auth.users...')
    const { data: authUsers, error: authUsersError } = await supabaseAdmin.auth.admin.listUsers()
    
    if (authUsersError) {
      console.error('❌ Error fetching auth users:', authUsersError)
      return
    }
    
    const authUser = authUsers.users.find(u => u.id === userIdToDelete)
    
    if (authUser) {
      console.log('✅ Found user in auth.users:', {
        id: authUser.id,
        email: authUser.email,
        created_at: authUser.created_at,
        last_sign_in_at: authUser.last_sign_in_at
      })
    } else {
      console.log('ℹ️  User not found in auth.users')
    }
    
    // ============================================
    // 3. Delete from public.users
    // ============================================
    
    if (publicUser) {
      console.log('\n🗑️  Deleting from public.users...')
      const { error: deletePublicError } = await supabaseAdmin
        .from('users')
        .delete()
        .eq('auth_user_id', userIdToDelete)
      
      if (deletePublicError) {
        console.error('❌ Error deleting from public.users:', deletePublicError)
      } else {
        console.log('✅ Successfully deleted from public.users')
      }
    }
    
    // ============================================
    // 4. Delete from auth.users
    // ============================================
    
    if (authUser) {
      console.log('\n🗑️  Deleting from auth.users...')
      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(userIdToDelete)
      
      if (deleteAuthError) {
        console.error('❌ Error deleting from auth.users:', deleteAuthError)
      } else {
        console.log('✅ Successfully deleted from auth.users')
      }
    }
    
    // ============================================
    // 5. Verify deletion
    // ============================================
    
    console.log('\n🔍 Verifying deletion...')
    
    // Check public.users
    const { data: remainingPublicUser, error: checkPublicError } = await supabaseAdmin
      .from('users')
      .select('id')
      .eq('auth_user_id', userIdToDelete)
      .single()
    
    if (checkPublicError && checkPublicError.code !== 'PGRST116') {
      console.error('❌ Error checking public.users:', checkPublicError)
    } else if (remainingPublicUser) {
      console.log('⚠️  User still exists in public.users')
    } else {
      console.log('✅ User successfully removed from public.users')
    }
    
    // Check auth.users
    const { data: updatedAuthUsers, error: checkAuthError } = await supabaseAdmin.auth.admin.listUsers()
    
    if (checkAuthError) {
      console.error('❌ Error checking auth.users:', checkAuthError)
    } else {
      const remainingAuthUser = updatedAuthUsers.users.find(u => u.id === userIdToDelete)
      if (remainingAuthUser) {
        console.log('⚠️  User still exists in auth.users')
      } else {
        console.log('✅ User successfully removed from auth.users')
      }
    }
    
    console.log('\n🎉 Deletion process completed!')
    
  } catch (error) {
    console.error('❌ Unexpected error:', error)
  }
}

// Run the deletion
deleteSpecificUser()
