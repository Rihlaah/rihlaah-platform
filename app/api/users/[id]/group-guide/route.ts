import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

// Initialize Supabase Admin Client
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

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = id;
  console.log(`[API] Getting group and guide for user ID: ${userId}`);

  try {
    // First get the user to find their auth_user_id
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('auth_user_id, role')
      .eq('id', userId)
      .single();

    if (userError || !user) {
      console.log(`[API] User not found: ${userId}`);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    const { hasRole } = await import('@/lib/roleUtils');
    if (!hasRole(user.role, 'pilgrim')) {
      console.log(`[API] User is not a pilgrim: ${user.role}`);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    if (!user.auth_user_id) {
      console.log(`[API] User has no auth_user_id`);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    console.log(`[API] Finding pilgrim for auth_user_id: ${user.auth_user_id}`);

    // Find the pilgrim by auth_user_id
    const { data: pilgrim, error: pilgrimError } = await supabaseAdmin
      .from('pilgrims')
      .select('id')
      .eq('auth_user_id', user.auth_user_id)
      .single();

    if (pilgrimError) {
      if (pilgrimError.code === 'PGRST116') {
        // No rows found - this is expected if not a pilgrim
        console.log(`[API] No pilgrim found for auth_user_id: ${user.auth_user_id}`);
        return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
      }
      console.error(`[API] Pilgrim query error:`, pilgrimError);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    if (!pilgrim) {
      console.log(`[API] No pilgrim found for auth_user_id: ${user.auth_user_id}`);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    console.log(`[API] Found pilgrim: ${pilgrim.id}`);

    // Find the group_pilgrims entry for this pilgrim
    const { data: groupPilgrim, error: groupPilgrimError } = await supabaseAdmin
      .from('group_pilgrims')
      .select(
        `
        group:groups(
          id,
          group_name,
          guide:guides(
            id,
            voornaam,
            achternaam
          )
        )
      `,
      )
      .eq('pilgrim_id', pilgrim.id)
      .maybeSingle();

    if (groupPilgrimError) {
      console.log(`[API] Error finding group:`, groupPilgrimError);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    if (!groupPilgrim || !groupPilgrim.group) {
      console.log(`[API] No group found for pilgrim: ${pilgrim.id}`);
      return NextResponse.json({ groupName: null, guideName: null }, { status: 200 });
    }

    const group = groupPilgrim.group as any;
    const groupName = group.group_name || null;
    const guideName = group.guide
      ? `${group.guide.voornaam || ''} ${group.guide.achternaam || ''}`.trim() || null
      : null;

    console.log(`[API] Found group and guide:`, { groupName, guideName });

    return NextResponse.json({ groupName, guideName }, { status: 200 });
  } catch (error) {
    console.error(`[API] Exception:`, error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
