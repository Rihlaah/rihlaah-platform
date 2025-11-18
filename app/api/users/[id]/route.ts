import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// Create admin client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
)

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    
    console.log('[api/users] Updating user with ID:', id)
    console.log('[api/users] Update data:', body)
    
    // Get the current user to determine role and get related IDs
    const { data: currentUser, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('role, auth_user_id')
      .eq('id', id)
      .single()
    
    if (fetchError) {
      console.error('[api/users] Error fetching user:', fetchError)
      return NextResponse.json(
        { error: 'User not found', details: fetchError.message },
        { status: 404 }
      )
    }
    
    if (!currentUser) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }
    
    const { role, auth_user_id } = currentUser
    
    // Update public.users (always)
    const usersUpdateData: any = {
      updated_at: new Date().toISOString()
    }
    
    if (body.voornaam !== undefined) usersUpdateData.voornaam = body.voornaam
    if (body.achternaam !== undefined) usersUpdateData.achternaam = body.achternaam
    if (body.status !== undefined) usersUpdateData.status = body.status
    
    // Email can be updated for all roles via admin route
    if (body.email !== undefined) {
      usersUpdateData.email = body.email
    }
    
    const { data: updatedUser, error: usersUpdateError } = await supabaseAdmin
      .from('users')
      .update(usersUpdateData)
      .eq('id', id)
      .select()
      .single()
    
    if (usersUpdateError) {
      console.error('[api/users] Error updating users table:', usersUpdateError)
      return NextResponse.json(
        { error: 'Failed to update user', details: usersUpdateError.message },
        { status: 500 }
      )
    }
    
    // Handle role-specific updates
    const { hasRole } = await import('@/lib/roleUtils')
    if (hasRole(role, 'pilgrim')) {
      // Find the pilgrim by auth_user_id
      const { data: pilgrim, error: pilgrimFetchError } = await supabaseAdmin
        .from('pilgrims')
        .select('id, email')
        .eq('auth_user_id', auth_user_id)
        .single()
      
      if (pilgrimFetchError) {
        console.error('[api/users] Error fetching pilgrim:', pilgrimFetchError)
        // Don't fail - user update succeeded
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but pilgrim table update failed'
        })
      }
      
      const emailChanged = body.email && pilgrim.email !== body.email
      
      // Update pilgrims table (including email when provided by admin)
      const pilgrimUpdateData: any = {
        updated_at: new Date().toISOString()
      }
      
      if (body.voornaam !== undefined) pilgrimUpdateData.voornaam = body.voornaam
      if (body.achternaam !== undefined) pilgrimUpdateData.achternaam = body.achternaam
      if (body.email !== undefined) pilgrimUpdateData.email = body.email
      
      const { error: pilgrimUpdateError } = await supabaseAdmin
        .from('pilgrims')
        .update(pilgrimUpdateData)
        .eq('id', pilgrim.id)
      
      if (pilgrimUpdateError) {
        console.error('[api/users] Error updating pilgrims table:', pilgrimUpdateError)
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but pilgrim table update failed'
        })
      }
      
      // If email changed, update auth.users
      if (emailChanged && body.email && auth_user_id) {
        try {
          const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
            auth_user_id,
            { email: body.email }
          )
          
          if (authUpdateError) {
            console.error('[api/users] Error updating auth.users email:', authUpdateError)
            return NextResponse.json({
              user: updatedUser,
              warning: 'User and pilgrim updated but auth.users email update failed'
            })
          } else {
            console.log('[api/users] Auth.users email updated successfully for pilgrim')
          }
        } catch (authError) {
          console.error('[api/users] Exception updating auth.users email:', authError)
          return NextResponse.json({
            user: updatedUser,
            warning: 'User and pilgrim updated but auth.users email update failed'
          })
        }
      }
      
      console.log('[api/users] Pilgrim updated successfully in all tables')
      return NextResponse.json({ user: updatedUser })
      
    } else if (hasRole(role, 'guide')) {
      // Find the guide by auth_user_id
      const { data: guide, error: guideFetchError } = await supabaseAdmin
        .from('guides')
        .select('id, email')
        .eq('auth_user_id', auth_user_id)
        .single()
      
      if (guideFetchError) {
        console.error('[api/users] Error fetching guide:', guideFetchError)
        // Don't fail - user update succeeded
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but guide table update failed'
        })
      }
      
      const emailChanged = body.email && guide.email !== body.email
      
      // Update guides table
      const guideUpdateData: any = {
        updated_at: new Date().toISOString()
      }
      
      if (body.voornaam !== undefined) guideUpdateData.voornaam = body.voornaam
      if (body.achternaam !== undefined) guideUpdateData.achternaam = body.achternaam
      if (body.email !== undefined) guideUpdateData.email = body.email
      
      const { error: guideUpdateError } = await supabaseAdmin
        .from('guides')
        .update(guideUpdateData)
        .eq('id', guide.id)
      
      if (guideUpdateError) {
        console.error('[api/users] Error updating guides table:', guideUpdateError)
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but guide table update failed'
        })
      }
      
      // If email changed, update auth.users
      if (emailChanged && body.email && auth_user_id) {
        try {
          const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
            auth_user_id,
            { email: body.email }
          )
          
          if (authUpdateError) {
            console.error('[api/users] Error updating auth.users email:', authUpdateError)
            return NextResponse.json({
              user: updatedUser,
              warning: 'User and guide updated but auth.users email update failed'
            })
          } else {
            console.log('[api/users] Auth.users email updated successfully')
          }
        } catch (authError) {
          console.error('[api/users] Exception updating auth.users email:', authError)
          return NextResponse.json({
            user: updatedUser,
            warning: 'User and guide updated but auth.users email update failed'
          })
        }
      }
      
      console.log('[api/users] Guide updated successfully in all tables')
      return NextResponse.json({ user: updatedUser })
    }
    
    // For organisator and admin roles, only public.users was updated
    console.log('[api/users] User updated successfully')
    return NextResponse.json({ user: updatedUser })
    
  } catch (error) {
    console.error('[api/users] Unexpected error:', error)
    return NextResponse.json(
      { 
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    
    if (!id) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      )
    }

    console.log('[api/users] Deleting user with ID:', id)

    // First get the user to find the associated auth_user_id
    const { data: user, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('email, auth_user_id, role')
      .eq('id', id)
      .single()

    if (fetchError) {
      console.error('[api/users] Error fetching user:', fetchError)
      return NextResponse.json(
        { error: `Database error: ${fetchError.message}` },
        { status: 500 }
      )
    }

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    console.log('[api/users] Found user to delete:', user.email, 'role:', user.role)

    // Check if user is admin and if there are other admins
    const { hasRole } = await import('@/lib/roleUtils')
    if (hasRole(user.role, 'admin')) {
      const { count, error: countError } = await supabaseAdmin
        .from('users')
        .select('*', { count: 'exact', head: true })
        .contains('role', ['admin'])
      
      if (countError) {
        console.error('[api/users] Error checking admin count:', countError)
        return NextResponse.json(
          { error: 'Failed to check admin count', details: countError.message },
          { status: 500 }
        )
      }
      
      if (count === null || count === undefined) {
        console.error('[api/users] Admin count is null or undefined')
        return NextResponse.json(
          { error: 'Failed to check admin count' },
          { status: 500 }
        )
      }
      
      if (count <= 1) {
        console.log('[api/users] Cannot delete last admin. Total admins:', count)
        return NextResponse.json(
          { error: 'Admin verwijderen niet mogelijk, omdat er geen andere admins bestaan.' },
          { status: 400 }
        )
      }
      
      console.log('[api/users] Admin count check passed. Total admins:', count)
    }

    // Delete storage files BEFORE deleting the user
    // This ensures we can still access the related records (pilgrims/guides)
    if (user.auth_user_id) {
      try {
        // Import userService to use storage cleanup functions
        const { userService } = await import('@/lib/database')
        
        // Check if user is a pilgrim and delete their storage files
        await userService.deletePilgrimStorageFiles(user.auth_user_id)
        
        // Check if user is a guide and delete their storage files
        await userService.deleteGuideStorageFiles(user.auth_user_id)
        
        console.log('[api/users] Storage cleanup completed')
      } catch (storageError) {
        console.error('[api/users] Error during storage cleanup:', storageError)
        // Log but don't fail - we still want to delete the user
        console.warn('[api/users] Warning: Storage cleanup failed, but continuing with user deletion')
      }
    }

    // Delete the user from users table
    const { error: deleteError } = await supabaseAdmin
      .from('users')
      .delete()
      .eq('id', id)

    if (deleteError) {
      console.error('[api/users] Error deleting user from users table:', deleteError)
      return NextResponse.json(
        { error: `Database error: ${deleteError.message}` },
        { status: 500 }
      )
    }

    console.log('[api/users] User deleted successfully from users table')

    // Note: auth.users cleanup is now handled automatically by database trigger
    // The trigger cleanup_specific_orphan_auth_user() will check if this auth_user_id
    // is still used in other organizations, and only delete auth.users if it's orphaned

    return NextResponse.json({ 
      success: true,
      message: 'User deleted successfully. Auth user cleanup handled automatically by database trigger.'
    })
  } catch (error) {
    console.error('[api/users] Unexpected error:', error)
    return NextResponse.json(
      { 
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

