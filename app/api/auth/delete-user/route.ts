import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { validateBody } from '@/lib/helpers/api-validation';
import { deleteUserByEmailSchema, deleteUserByIdOrEmailSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = validateBody(deleteUserByEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const { email } = validation.data;

    console.log('Deleting auth user for:', email);

    // First get the user by email to get the user ID
    const { data: users, error: fetchError } = await supabaseAdmin.auth.admin.listUsers();

    if (fetchError) {
      console.error('Error fetching users:', fetchError);
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
    }

    const user = users.users.find((u) => u.email === email);

    if (!user) {
      console.log('Auth user not found for email:', email);
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Delete the auth user
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      console.error('Error deleting auth user:', deleteError);
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    console.log('Auth user deleted successfully:', user.id);
    return NextResponse.json({ success: true, userId: user.id });
  } catch (error) {
    console.error('Exception deleting auth user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = validateBody(deleteUserByIdOrEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const { userId, email } = validation.data;

    console.log('Deleting auth user:', userId || email);

    let userIdToDelete = userId;

    // If email is provided instead of userId, look up the user
    if (!userIdToDelete && email) {
      const { data: users, error: fetchError } = await supabaseAdmin.auth.admin.listUsers();

      if (fetchError) {
        console.error('Error fetching users:', fetchError);
        return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
      }

      const user = users.users.find((u) => u.email === email);

      if (!user) {
        console.log('Auth user not found for email:', email);
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      userIdToDelete = user.id;
    }

    if (!userIdToDelete) {
      return NextResponse.json({ error: 'Could not determine user ID' }, { status: 400 });
    }

    // Delete the auth user
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userIdToDelete);

    if (deleteError) {
      console.error('Error deleting auth user:', deleteError);
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    console.log('Auth user deleted successfully:', userIdToDelete);
    return NextResponse.json({ success: true, userId: userIdToDelete });
  } catch (error) {
    console.error('Exception deleting auth user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
