import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { validateBody } from '@/lib/helpers/api-validation';
import { createAdminSchema } from '@/lib/validations';

export async function POST(request: Request) {
  const body = await request.json();
  const validation = validateBody(createAdminSchema, body);
  if (!validation.success) {
    return validation.response;
  }
  const { email, password, voornaam, achternaam } = validation.data;

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('SUPABASE_SERVICE_ROLE_KEY is not set. Cannot create admin user.');
    return NextResponse.json({ error: 'Service role key not configured' }, { status: 500 });
  }

  // Create admin client with service role key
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

  try {
    console.log('Creating admin user with email:', email);

    // Create auth user
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        voornaam: voornaam || 'Admin',
        achternaam: achternaam || 'User',
      },
    });

    if (authError) {
      console.error('Error creating auth user:', authError);
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    if (!authData.user) {
      return NextResponse.json({ error: 'Failed to create auth user' }, { status: 500 });
    }

    console.log('Auth user created successfully:', authData.user.id);

    // Create user record in public.users table
    // Note: created_by is null for admin users created by system/setup
    const { data: userData, error: userError } = await supabaseAdmin
      .from('users')
      .insert({
        auth_user_id: authData.user.id,
        email: email,
        voornaam: voornaam || 'Admin',
        achternaam: achternaam || 'User',
        role: ['admin'],
        status: 'actief',
        created_by: null, // Admin users are typically created by system, not by other users
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (userError) {
      console.error('Error creating user record:', userError);
      // Try to clean up the auth user if user creation fails
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json({ error: userError.message }, { status: 400 });
    }

    console.log('Admin user created successfully:', userData.id);

    return NextResponse.json({
      message: 'Admin user created successfully',
      user: {
        id: userData.id,
        email: userData.email,
        role: userData.role,
        status: userData.status,
      },
    });
  } catch (error) {
    console.error('Unexpected error creating admin user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
