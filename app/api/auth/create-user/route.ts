import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { createUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success } = rateLimit(`create-user:${ip}`, 10, 15 * 60 * 1000);
    if (!success) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const body = await request.json();
    const validation = validateBody(createUserSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const { email, password = 'TempPassword123!' } = validation.data;

    // Create admin client with service role key (server-side only)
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

    console.log('Creating auth user for:', email);

    // First check if user already exists in auth.users
    // Note: listUsers() has pagination, so we need to handle that
    let existingUser = null;
    let page = 0;
    const perPage = 1000; // Max per page

    while (true) {
      const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage,
      });

      if (listError) {
        console.error('Error listing users:', listError);
        // If listing fails, we'll try to create and handle the error
        break;
      }

      // Check if email already exists in this page
      existingUser = existingUsers.users.find((user) => user.email === email);
      if (existingUser) {
        console.log('User already exists in auth.users:', existingUser.id);
        return NextResponse.json({
          success: true,
          userId: existingUser.id,
          wasAlreadyCreated: true, // Flag to indicate user already existed
          message: 'User already exists, returning existing ID',
        });
      }

      // If we got fewer users than perPage, we've reached the end
      if (existingUsers.users.length < perPage) {
        break;
      }

      page++;
    }

    // User doesn't exist, try to create
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      console.error('Error creating auth user:', error);

      // If user already exists error, try to find the user
      if (
        error.message.includes('already exists') ||
        error.message.includes('already registered') ||
        error.message.includes('User already registered')
      ) {
        console.log('User creation failed because user already exists, looking up user...');

        // Try to find the user by email (with pagination)
        page = 0;
        while (true) {
          const { data: searchUsers, error: searchError } =
            await supabaseAdmin.auth.admin.listUsers({
              page,
              perPage,
            });

          if (searchError) {
            console.error('Error searching for existing user:', searchError);
            break;
          }

          const foundUser = searchUsers.users.find((user) => user.email === email);
          if (foundUser) {
            console.log('Found existing user:', foundUser.id);
            return NextResponse.json({
              success: true,
              userId: foundUser.id,
              wasAlreadyCreated: true,
              message: 'User already exists, returning existing ID',
            });
          }

          if (searchUsers.users.length < perPage) {
            break;
          }

          page++;
        }
      }

      return apiError('Failed to create auth user', 400, error, 'create-user');
    }

    if (!data.user?.id) {
      return NextResponse.json(
        { error: 'No user ID returned from auth user creation' },
        { status: 500 },
      );
    }

    console.log('Auth user created successfully:', data.user.id);

    return NextResponse.json({
      success: true,
      userId: data.user.id,
      wasAlreadyCreated: false, // Flag to indicate this is a newly created user
    });
  } catch (error) {
    console.error('Exception creating auth user:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
