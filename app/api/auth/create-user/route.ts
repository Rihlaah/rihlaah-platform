import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(request: NextRequest) {
  try {
    const { email, password = 'TempPassword123!' } = await request.json()

    if (!email) {
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      )
    }

    // Create admin client with service role key (server-side only)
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

    console.log('Creating auth user for:', email)

    // First check if user already exists in auth.users
    const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers()
    
    if (listError) {
      console.error('Error listing users:', listError)
      return NextResponse.json(
        { error: `Failed to check existing users: ${listError.message}` },
        { status: 500 }
      )
    }

    // Check if email already exists
    const existingUser = existingUsers.users.find(user => user.email === email)
    if (existingUser) {
      console.log('User already exists in auth.users:', existingUser.id)
      return NextResponse.json({
        success: true,
        userId: existingUser.id,
        wasAlreadyCreated: true, // Flag to indicate user already existed
        message: 'User already exists, returning existing ID'
      })
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true
    })

    if (error) {
      console.error('Error creating auth user:', error)
      return NextResponse.json(
        { error: `Failed to create auth user: ${error.message}` },
        { status: 400 }
      )
    }

    if (!data.user?.id) {
      return NextResponse.json(
        { error: 'No user ID returned from auth user creation' },
        { status: 500 }
      )
    }

    console.log('Auth user created successfully:', data.user.id)

    return NextResponse.json({
      success: true,
      userId: data.user.id,
      wasAlreadyCreated: false // Flag to indicate this is a newly created user
    })

  } catch (error) {
    console.error('Exception creating auth user:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
