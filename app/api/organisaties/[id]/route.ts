import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase Admin Client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const organisatieId = id;
  console.log(`[API] Attempting to delete organisatie with ID: ${organisatieId}`);

  try {
    // Step 1: Fetch all organisatoren (users with role='organisator') for this organisatie
    // We need to get their auth_user_ids BEFORE deleting the organisatie
    const { data: organisatoren, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('id, email, auth_user_id')
      .eq('organisatie_id', organisatieId)
      .contains('role', ['organisator']);

    if (fetchError) {
      console.error(`[API] Error fetching organisatoren for organisatie ${organisatieId}:`, fetchError);
      return NextResponse.json(
        { error: 'Failed to fetch organisatoren', details: fetchError.message },
        { status: 500 }
      );
    }

    const organisatorAuthUserIds = (organisatoren || [])
      .map(org => org.auth_user_id)
      .filter(Boolean) as string[];

    console.log(`[API] Found ${organisatorAuthUserIds.length} organisatoren to delete from auth.users`);

    // Step 2: Delete the organisatie (this will cascade delete organisatoren from public.users)
    const { error: deleteError } = await supabaseAdmin
      .from('organisaties')
      .delete()
      .eq('id', organisatieId);

    if (deleteError) {
      console.error(`[API] Error deleting organisatie ${organisatieId}:`, deleteError);
      return NextResponse.json(
        { error: 'Failed to delete organisatie', details: deleteError.message },
        { status: 500 }
      );
    }
    console.log(`[API] Organisatie ${organisatieId} deleted from organisaties table.`);

    // Note: auth.users cleanup is now handled automatically by database trigger
    // When public.users records are deleted (via cascade from organisaties deletion),
    // the trigger cleanup_specific_orphan_auth_user() will check for each auth_user_id
    // if it's still used in other organizations, and only delete auth.users if it's orphaned
    console.log(`[API] Organisatie deleted. Auth user cleanup for ${organisatorAuthUserIds.length} organisatoren will be handled automatically by database trigger.`);

    return NextResponse.json({
      success: true,
      message: 'Organisatie deleted successfully. Auth user cleanup handled automatically by database trigger.',
      details: {
        organisatieId,
        organisatorenCount: organisatorAuthUserIds.length
      }
    }, { status: 200 });

  } catch (error) {
    console.error('[API] Internal Server Error during organisatie deletion:', error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

