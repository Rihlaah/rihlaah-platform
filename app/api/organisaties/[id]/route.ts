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

    // Step 3: Delete all organisatoren from auth.users
    const deletionResults = {
      successful: 0,
      failed: 0,
      errors: [] as string[]
    };

    for (const authUserId of organisatorAuthUserIds) {
      try {
        const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(authUserId);

        if (deleteAuthError) {
          console.error(`[API] Error deleting auth user ${authUserId}:`, deleteAuthError);
          deletionResults.failed++;
          deletionResults.errors.push(`${authUserId}: ${deleteAuthError.message}`);
        } else {
          console.log(`[API] Auth user ${authUserId} deleted successfully.`);
          deletionResults.successful++;
        }
      } catch (error) {
        console.error(`[API] Exception deleting auth user ${authUserId}:`, error);
        deletionResults.failed++;
        deletionResults.errors.push(`${authUserId}: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }

    console.log(`[API] Auth user deletion summary:`, deletionResults);

    // If some deletions failed, return a warning but don't fail the entire request
    if (deletionResults.failed > 0) {
      return NextResponse.json({
        success: true,
        message: 'Organisatie deleted successfully, but some auth users could not be deleted',
        details: {
          successful: deletionResults.successful,
          failed: deletionResults.failed,
          errors: deletionResults.errors
        },
        warning: true
      }, { status: 200 });
    }

    return NextResponse.json({
      success: true,
      message: 'Organisatie and all organisatoren deleted successfully',
      details: {
        organisatieId,
        organisatorenDeleted: deletionResults.successful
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

