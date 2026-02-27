import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

// Create admin client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export async function GET(req: NextRequest) {
  try {
    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[admin/users] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[admin/users] Access token received, length:', accessToken.length);

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    console.log('[admin/users] User check:', { user: user?.id, error: authError?.message });

    if (authError || !user) {
      console.log('[admin/users] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Check if user is admin using admin client
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single();

    console.log('[admin/users] DB user check:', { dbUser, dbError });

    const { hasRole } = await import('@/lib/roleUtils');
    if (dbError || !dbUser || !hasRole(dbUser.role, 'admin')) {
      return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 403 });
    }

    console.log('[admin/users] Fetching all users for admin:', user.id);

    // Fetch all users using admin client (bypasses RLS)
    // First, fetch users without joins to avoid RLS issues with joins
    const { data: users, error: usersError } = await supabaseAdmin
      .from('users')
      .select(
        `
        *,
        organisatie:organisaties(id, bedrijfsnaam)
      `,
      )
      .order('created_at', { ascending: false });

    if (usersError) {
      console.error('[admin/users] Error fetching users:', usersError);
      return NextResponse.json(
        { error: 'Failed to fetch users', details: usersError.message },
        { status: 500 },
      );
    }

    // For guides: only include users that have a corresponding record in guides table
    // This ensures consistency - guides table is the source of truth
    const { data: guides, error: guidesError } = await supabaseAdmin
      .from('guides')
      .select('auth_user_id');

    if (guidesError) {
      console.error('[admin/users] Error fetching guides:', guidesError);
      // Continue without filtering if guides fetch fails
    }

    const validGuideAuthUserIds = new Set(
      (guides || [])
        .map((g) => g.auth_user_id)
        .filter((id): id is string => id !== null && id !== undefined),
    );

    console.log('[admin/users] Valid guide auth_user_ids:', validGuideAuthUserIds.size);

    // Fetch created_by_user info separately for each user to avoid join RLS issues
    // Also filter out guides that don't have a record in guides table
    const usersWithCreator = await Promise.all(
      (users || []).map(async (user) => {
        // For guides: only include if they have a record in guides table
        if (hasRole(user.role, 'guide') && user.auth_user_id) {
          if (!validGuideAuthUserIds.has(user.auth_user_id)) {
            console.log(
              '[admin/users] Filtering out guide user without guides table record:',
              user.id,
              user.auth_user_id,
            );
            return null; // Filter out this user
          }
        }

        if (!user.created_by) {
          return { ...user, created_by_user: null };
        }

        try {
          const { data: creator } = await supabaseAdmin
            .from('users')
            .select('id, voornaam, achternaam, role')
            .eq('id', user.created_by)
            .maybeSingle();

          return {
            ...user,
            created_by_user: creator || null,
          };
        } catch (error) {
          console.error('[admin/users] Error fetching creator for user:', user.id, error);
          return { ...user, created_by_user: null };
        }
      }),
    );

    // Filter out null values (filtered guides)
    const filteredUsers = usersWithCreator.filter(
      (user): user is NonNullable<typeof user> => user !== null,
    );

    console.log(
      '[admin/users] Users fetched:',
      filteredUsers.length,
      '(filtered from',
      usersWithCreator.length,
      ')',
    );

    return NextResponse.json(filteredUsers);
  } catch (error) {
    console.error('[admin/users] Error:', error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
