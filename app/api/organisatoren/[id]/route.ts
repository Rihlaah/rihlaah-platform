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

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const organisatorId = id

    if (!organisatorId) {
      return NextResponse.json(
        { error: 'Organisator ID is required' },
        { status: 400 }
      )
    }

    console.log('[api/organisatoren] Deleting organisator with ID:', organisatorId)

    // First get the organisator to find the associated auth_user_id
    const { data: organisator, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('email, auth_user_id')
      .eq('id', organisatorId)
      .contains('role', ['organisator'])
      .single()

    if (fetchError) {
      console.error('[api/organisatoren] Error fetching organisator:', fetchError)
      return NextResponse.json(
        { error: `Database error: ${fetchError.message}` },
        { status: 500 }
      )
    }

    if (!organisator) {
      return NextResponse.json(
        { error: 'Organisator not found' },
        { status: 404 }
      )
    }

    console.log('[api/organisatoren] Found organisator to delete:', organisator.email)

    // Delete the organisator from users table
    const { error: deleteError } = await supabaseAdmin
      .from('users')
      .delete()
      .eq('id', organisatorId)
      .contains('role', ['organisator'])

    if (deleteError) {
      console.error('[api/organisatoren] Error deleting organisator from users table:', deleteError)
      return NextResponse.json(
        { error: `Database error: ${deleteError.message}` },
        { status: 500 }
      )
    }

    console.log('[api/organisatoren] Organisator deleted successfully from users table')

    // Delete the auth user from Supabase Auth using admin client
    try {
      // Delete using auth_user_id directly (more reliable than email)
      const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(organisator.auth_user_id)

      if (deleteAuthError) {
        console.error('[api/organisatoren] Error deleting auth user:', deleteAuthError)
        // Don't fail the entire request, but log the error
        return NextResponse.json(
          { 
            error: 'Organisator deleted from database but auth user deletion failed',
            details: deleteAuthError.message,
            warning: true
          },
          { status: 500 }
        )
      }

      console.log('[api/organisatoren] Auth user deleted successfully:', organisator.auth_user_id)
    } catch (authDeleteError) {
      console.error('[api/organisatoren] Exception deleting auth user:', authDeleteError)
      // Return error but organisator is already deleted from users table
      return NextResponse.json(
        { 
          error: 'Organisator deleted from database but auth user deletion failed',
          details: authDeleteError instanceof Error ? authDeleteError.message : 'Unknown error',
          warning: true
        },
        { status: 500 }
      )
    }

    return NextResponse.json({ 
      success: true,
      message: 'Organisator and auth user deleted successfully'
    })
  } catch (error) {
    console.error('[api/organisatoren] Unexpected error:', error)
    return NextResponse.json(
      { 
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

