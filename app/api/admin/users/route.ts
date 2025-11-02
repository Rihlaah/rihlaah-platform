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

export async function GET(req: NextRequest) {
  try {
    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[admin/users] No authorization header found')
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 }
      )
    }

    const accessToken = authHeader.substring(7) // Remove 'Bearer ' prefix
    console.log('[admin/users] Access token received, length:', accessToken.length)

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    const supabase = createClient(supabaseUrl, supabaseAnonKey)
    
    // Verify user with access token
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken)
    
    console.log('[admin/users] User check:', { user: user?.id, error: authError?.message })
    
    if (authError || !user) {
      console.log('[admin/users] Auth failed:', authError)
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 }
      )
    }

    // Check if user is admin using admin client
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single()

    console.log('[admin/users] DB user check:', { dbUser, dbError })

    if (dbError || !dbUser || dbUser.role !== 'admin') {
      return NextResponse.json(
        { error: 'Unauthorized - Admin access required' },
        { status: 403 }
      )
    }

    console.log('[admin/users] Fetching all users for admin:', user.id)

    // Fetch all users using admin client (bypasses RLS)
    // First, fetch users without joins to avoid RLS issues with joins
    const { data: users, error: usersError } = await supabaseAdmin
      .from('users')
      .select(`
        *,
        organisatie:organisaties(id, bedrijfsnaam)
      `)
      .order('created_at', { ascending: false })

    if (usersError) {
      console.error('[admin/users] Error fetching users:', usersError)
      return NextResponse.json(
        { error: 'Failed to fetch users', details: usersError.message },
        { status: 500 }
      )
    }

    // Fetch created_by_user info separately for each user to avoid join RLS issues
    const usersWithCreator = await Promise.all(
      (users || []).map(async (user) => {
        if (!user.created_by) {
          return { ...user, created_by_user: null }
        }

        try {
          const { data: creator } = await supabaseAdmin
            .from('users')
            .select('id, voornaam, achternaam, role')
            .eq('id', user.created_by)
            .maybeSingle()

          return {
            ...user,
            created_by_user: creator || null
          }
        } catch (error) {
          console.error('[admin/users] Error fetching creator for user:', user.id, error)
          return { ...user, created_by_user: null }
        }
      })
    )

    console.log('[admin/users] Users fetched:', usersWithCreator.length)

    return NextResponse.json(usersWithCreator)
  } catch (error) {
    console.error('[admin/users] Error:', error)
    return NextResponse.json(
      { error: 'Internal Server Error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

