import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function DELETE(request: NextRequest) {
  try {
    const { email } = await request.json()

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 })
    }

    console.log('Deleting auth user for:', email)

    // First get the user by email to get the user ID
    const { data: users, error: fetchError } = await supabaseAdmin.auth.admin.listUsers()
    
    if (fetchError) {
      console.error('Error fetching users:', fetchError)
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
    }

    const user = users.users.find(u => u.email === email)
    
    if (!user) {
      console.log('Auth user not found for email:', email)
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Delete the auth user
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id)
    
    if (deleteError) {
      console.error('Error deleting auth user:', deleteError)
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 })
    }

    console.log('Auth user deleted successfully:', user.id)
    return NextResponse.json({ success: true, userId: user.id })

  } catch (error) {
    console.error('Exception deleting auth user:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
