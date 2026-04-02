import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { updateUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const validation = validateBody(updateUserSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    console.log('[api/users] Updating user with ID:', id);
    console.log('[api/users] Update data:', validation.data);

    // Get the current user to determine role and get related IDs
    const { data: currentUser, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('role, auth_user_id')
      .eq('id', id)
      .single();

    if (fetchError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, fetchError, 'users-patch');
    }

    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const { role, auth_user_id } = currentUser;

    // Update public.users (always)
    const usersUpdateData: any = {
      updated_at: new Date().toISOString(),
    };

    if (validation.data.voornaam !== undefined) {
      usersUpdateData.voornaam = validation.data.voornaam;
    }
    if (validation.data.achternaam !== undefined) {
      usersUpdateData.achternaam = validation.data.achternaam;
    }
    if (validation.data.status !== undefined) {
      usersUpdateData.status = validation.data.status;
    }

    // Email can be updated for all roles via admin route
    if (validation.data.email !== undefined) {
      usersUpdateData.email = validation.data.email;
    }

    const { data: updatedUser, error: usersUpdateError } = await supabaseAdmin
      .from('users')
      .update(usersUpdateData)
      .eq('id', id)
      .select()
      .single();

    if (usersUpdateError) {
      return apiError(API_ERRORS.INTERNAL, 500, usersUpdateError, 'users-patch');
    }

    // Handle role-specific updates
    const { hasRole } = await import('@/lib/helpers/role-utils');
    if (hasRole(role, 'pilgrim')) {
      // Find the pilgrim by auth_user_id
      const { data: pilgrim, error: pilgrimFetchError } = await supabaseAdmin
        .from('pilgrims')
        .select('id, email')
        .eq('auth_user_id', auth_user_id)
        .single();

      if (pilgrimFetchError) {
        console.error('[api/users] Error fetching pilgrim:', pilgrimFetchError);
        // Don't fail - user update succeeded
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but pilgrim table update failed',
        });
      }

      const emailChanged = validation.data.email && pilgrim.email !== validation.data.email;

      // Update pilgrims table (including email when provided by admin)
      const pilgrimUpdateData: any = {
        updated_at: new Date().toISOString(),
      };

      if (validation.data.voornaam !== undefined) {
        pilgrimUpdateData.voornaam = validation.data.voornaam;
      }
      if (validation.data.achternaam !== undefined) {
        pilgrimUpdateData.achternaam = validation.data.achternaam;
      }
      if (validation.data.email !== undefined) {
        pilgrimUpdateData.email = validation.data.email;
      }

      const { error: pilgrimUpdateError } = await supabaseAdmin
        .from('pilgrims')
        .update(pilgrimUpdateData)
        .eq('id', pilgrim.id);

      if (pilgrimUpdateError) {
        console.error('[api/users] Error updating pilgrims table:', pilgrimUpdateError);
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but pilgrim table update failed',
        });
      }

      // If email changed, update auth.users
      if (emailChanged && validation.data.email && auth_user_id) {
        try {
          const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
            auth_user_id,
            { email: validation.data.email },
          );

          if (authUpdateError) {
            console.error('[api/users] Error updating auth.users email:', authUpdateError);
            return NextResponse.json({
              user: updatedUser,
              warning: 'User and pilgrim updated but auth.users email update failed',
            });
          } else {
            console.log('[api/users] Auth.users email updated successfully for pilgrim');
          }
        } catch (authError) {
          console.error('[api/users] Exception updating auth.users email:', authError);
          return NextResponse.json({
            user: updatedUser,
            warning: 'User and pilgrim updated but auth.users email update failed',
          });
        }
      }

      console.log('[api/users] Pilgrim updated successfully in all tables');
      return NextResponse.json({ user: updatedUser });
    } else if (hasRole(role, 'guide')) {
      // Find the guide by auth_user_id
      const { data: guide, error: guideFetchError } = await supabaseAdmin
        .from('guides')
        .select('id, email')
        .eq('auth_user_id', auth_user_id)
        .single();

      if (guideFetchError) {
        console.error('[api/users] Error fetching guide:', guideFetchError);
        // Don't fail - user update succeeded
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but guide table update failed',
        });
      }

      const emailChanged = validation.data.email && guide.email !== validation.data.email;

      // Update guides table
      const guideUpdateData: any = {
        updated_at: new Date().toISOString(),
      };

      if (validation.data.voornaam !== undefined) {
        guideUpdateData.voornaam = validation.data.voornaam;
      }
      if (validation.data.achternaam !== undefined) {
        guideUpdateData.achternaam = validation.data.achternaam;
      }
      if (validation.data.email !== undefined) {
        guideUpdateData.email = validation.data.email;
      }

      const { error: guideUpdateError } = await supabaseAdmin
        .from('guides')
        .update(guideUpdateData)
        .eq('id', guide.id);

      if (guideUpdateError) {
        console.error('[api/users] Error updating guides table:', guideUpdateError);
        return NextResponse.json({
          user: updatedUser,
          warning: 'User updated but guide table update failed',
        });
      }

      // If email changed, update auth.users
      if (emailChanged && validation.data.email && auth_user_id) {
        try {
          const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
            auth_user_id,
            { email: validation.data.email },
          );

          if (authUpdateError) {
            console.error('[api/users] Error updating auth.users email:', authUpdateError);
            return NextResponse.json({
              user: updatedUser,
              warning: 'User and guide updated but auth.users email update failed',
            });
          } else {
            console.log('[api/users] Auth.users email updated successfully');
          }
        } catch (authError) {
          console.error('[api/users] Exception updating auth.users email:', authError);
          return NextResponse.json({
            user: updatedUser,
            warning: 'User and guide updated but auth.users email update failed',
          });
        }
      }

      console.log('[api/users] Guide updated successfully in all tables');
      return NextResponse.json({ user: updatedUser });
    }

    // For organisator and admin roles, only public.users was updated
    console.log('[api/users] User updated successfully');
    return NextResponse.json({ user: updatedUser });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'users-patch');
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    console.log('[api/users] Deleting user with ID:', id);

    // First get the user to find the associated auth_user_id
    const { data: user, error: fetchError } = await supabaseAdmin
      .from('users')
      .select('email, auth_user_id, role')
      .eq('id', id)
      .single();

    if (fetchError) {
      return apiError(API_ERRORS.INTERNAL, 500, fetchError, 'users-delete');
    }

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    console.log('[api/users] Found user to delete:', user.email, 'role:', user.role);

    // Check if user is admin and if there are other admins
    const { hasRole } = await import('@/lib/helpers/role-utils');
    if (hasRole(user.role, 'admin')) {
      const { count, error: countError } = await supabaseAdmin
        .from('users')
        .select('*', { count: 'exact', head: true })
        .contains('role', ['admin']);

      if (countError) {
        return apiError(API_ERRORS.INTERNAL, 500, countError, 'users-delete');
      }

      if (count === null || count === undefined) {
        console.error('[api/users] Admin count is null or undefined');
        return NextResponse.json({ error: 'Failed to check admin count' }, { status: 500 });
      }

      if (count <= 1) {
        console.log('[api/users] Cannot delete last admin. Total admins:', count);
        return NextResponse.json(
          { error: 'Admin verwijderen niet mogelijk, omdat er geen andere admins bestaan.' },
          { status: 400 },
        );
      }

      console.log('[api/users] Admin count check passed. Total admins:', count);
    }

    // Delete storage files BEFORE deleting the user
    // This ensures we can still access the related records (pilgrims/guides)
    if (user.auth_user_id) {
      try {
        // Import userService to use storage cleanup functions
        const { userService } = await import('@/lib/database');

        // Check if user is a pilgrim and delete their storage files
        await userService.deletePilgrimStorageFiles(user.auth_user_id);

        // Check if user is a guide and delete their storage files
        await userService.deleteGuideStorageFiles(user.auth_user_id);

        console.log('[api/users] Storage cleanup completed');
      } catch (storageError) {
        console.error('[api/users] Error during storage cleanup:', storageError);
        // Log but don't fail - we still want to delete the user
        console.warn(
          '[api/users] Warning: Storage cleanup failed, but continuing with user deletion',
        );
      }
    }

    // Delete the user from users table
    const { error: deleteError } = await supabaseAdmin.from('users').delete().eq('id', id);

    if (deleteError) {
      return apiError(API_ERRORS.INTERNAL, 500, deleteError, 'users-delete');
    }

    console.log('[api/users] User deleted successfully from users table');

    // Note: auth.users cleanup is now handled automatically by database trigger
    // The trigger cleanup_specific_orphan_auth_user() will check if this auth_user_id
    // is still used in other organizations, and only delete auth.users if it's orphaned

    return NextResponse.json({
      success: true,
      message:
        'User deleted successfully. Auth user cleanup handled automatically by database trigger.',
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'users-delete');
  }
}
