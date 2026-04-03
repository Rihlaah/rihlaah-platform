'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { hasRole } from '@/lib/helpers/role-utils';

import type {
  DiscountCode,
  DiscountCodeFormData,
  DiscountCodeTrip,
  DiscountCodeWithTrips,
} from '@/lib/types';

// Initialize Supabase admin client (service role for server actions)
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

// Zod schema for discount code form data
const DiscountCodeFormSchema = z.object({
  code: z
    .string()
    .min(1, 'Code is verplicht')
    .max(50, 'Code mag maximaal 50 karakters zijn')
    .refine((val) => !/\s/.test(val), 'Code mag geen spaties bevatten'),
  value: z.number().min(0.01, 'Waarde moet groter zijn dan 0'),
  discount_type: z.enum(['fixed', 'percentage']),
  discount_scope: z.enum(['total', 'per_pax']),
  applies_to_all_trips: z.boolean(),
  is_active: z.boolean().optional().default(true),
  min_booking_amount: z.number().nullable().optional(),
  max_uses: z.number().int().positive().nullable().optional(),
  starts_at: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  trip_ids: z.array(z.string().uuid()).optional(),
});

export interface GetDiscountCodesResult {
  success: boolean;
  data?: DiscountCodeWithTrips[];
  error?: string;
}

export interface UpsertDiscountCodeResult {
  success: boolean;
  data?: DiscountCode;
  error?: string;
}

/**
 * Get all discount codes for an organization with trip information
 */
export async function getDiscountCodes(organisatieId: string): Promise<GetDiscountCodesResult> {
  try {
    // Auth check: Verify user is an organizer
    const cookieStore = await cookies();
    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {
            // Server Actions can't set cookies
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();
    if (authError || !authUser) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (!dbUser || !hasRole(dbUser.role, 'organisator')) {
      return { success: false, error: 'Alleen organisatoren kunnen kortingscodes bekijken' };
    }

    // Verify organisatie_id matches (unless admin)
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie bekijken',
      };
    }

    // Fetch discount codes with trip relationships
    const { data: discountCodes, error: fetchError } = await supabaseAdmin
      .from('discount_codes')
      .select(
        `
        *,
        discount_code_trips (
          trip_id,
          trips (
            id,
            reisnaam,
            startdatum,
            einddatum
          )
        )
      `,
      )
      .eq('organisatie_id', organisatieId)
      .order('created_at', { ascending: false });

    if (fetchError) {
      console.error('[getDiscountCodes] Error fetching codes:', fetchError);
      return { success: false, error: `Database error: ${fetchError.message}` };
    }

    // Transform data to include trips array
    const transformedData: DiscountCodeWithTrips[] = (discountCodes || []).map((code) => {
      const tripRelations = (code.discount_code_trips as any[]) || [];
      const trips = tripRelations
        .map((dct: any) => dct.trips)
        .filter((trip: any) => trip !== null && trip !== undefined);

      return {
        ...code,
        trips,
      };
    });

    return { success: true, data: transformedData };
  } catch (error: any) {
    console.error('[getDiscountCodes] Unexpected error:', error);
    return { success: false, error: error.message || 'Er is een onverwachte fout opgetreden' };
  }
}

/**
 * Create or update a discount code
 */
export async function upsertDiscountCode(
  data: DiscountCodeFormData,
  organisatieId: string,
  codeId?: string,
): Promise<UpsertDiscountCodeResult> {
  try {
    // Validate input
    const validatedData = DiscountCodeFormSchema.parse(data);

    // Auth check: Verify user is an organizer
    const cookieStore = await cookies();
    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {
            // Server Actions can't set cookies
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();
    if (authError || !authUser) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (!dbUser || !hasRole(dbUser.role, 'organisator')) {
      return { success: false, error: 'Alleen organisatoren kunnen kortingscodes beheren' };
    }

    // Verify organisatie_id matches (unless admin)
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie beheren',
      };
    }

    // Normalize code to uppercase
    const normalizedCode = validatedData.code.trim().toUpperCase();

    // Prepare discount code data
    const discountCodeData = {
      organisatie_id: organisatieId,
      code: normalizedCode,
      value: validatedData.value,
      discount_type: validatedData.discount_type,
      discount_scope: validatedData.discount_scope,
      applies_to_all_trips: validatedData.applies_to_all_trips,
      is_active: validatedData.is_active ?? true,
      min_booking_amount: validatedData.min_booking_amount || null,
      max_uses: validatedData.max_uses || null,
      starts_at: validatedData.starts_at || null,
      expires_at: validatedData.expires_at || null,
    };

    let resultCode: DiscountCode;

    if (codeId) {
      // Update existing code
      const { data: updatedCode, error: updateError } = await supabaseAdmin
        .from('discount_codes')
        .update(discountCodeData)
        .eq('id', codeId)
        .eq('organisatie_id', organisatieId) // Security: ensure code belongs to organization
        .select()
        .single();

      if (updateError) {
        console.error('[upsertDiscountCode] Error updating code:', updateError);

        // Check for duplicate active code error
        if (
          updateError.message?.includes('DUPLICATE_ACTIVE_CODE') ||
          updateError.code === '23505' ||
          updateError.message?.includes('Een actieve kortingscode met deze naam bestaat al')
        ) {
          return {
            success: false,
            error:
              'Naam van kortingscode reeds gebruikt door een actieve kortingscode. Verander de naam, of deactiveer de andere kortingscode.',
          };
        }

        return { success: false, error: `Database error: ${updateError.message}` };
      }

      if (!updatedCode) {
        return { success: false, error: 'Kortingscode niet gevonden' };
      }

      resultCode = updatedCode;

      // Delete existing trip relationships
      const { error: deleteError } = await supabaseAdmin
        .from('discount_code_trips')
        .delete()
        .eq('discount_code_id', codeId);

      if (deleteError) {
        console.error('[upsertDiscountCode] Error deleting old trip relationships:', deleteError);
        return { success: false, error: `Database error: ${deleteError.message}` };
      }
    } else {
      // Create new code
      const { data: newCode, error: createError } = await supabaseAdmin
        .from('discount_codes')
        .insert({
          ...discountCodeData,
          used_count: 0, // Initialize used count
        })
        .select()
        .single();

      if (createError) {
        console.error('[upsertDiscountCode] Error creating code:', createError);

        // Check for duplicate active code error
        if (
          createError.message?.includes('DUPLICATE_ACTIVE_CODE') ||
          createError.code === '23505' ||
          createError.message?.includes('Een actieve kortingscode met deze naam bestaat al')
        ) {
          return {
            success: false,
            error:
              'Naam van kortingscode reeds gebruikt door een actieve kortingscode. Verander de naam, of deactiveer de andere kortingscode.',
          };
        }

        return { success: false, error: `Database error: ${createError.message}` };
      }

      if (!newCode) {
        return { success: false, error: 'Fout bij aanmaken van kortingscode' };
      }

      resultCode = newCode;
    }

    // Handle trip relationships if applies_to_all_trips is false
    if (
      !validatedData.applies_to_all_trips &&
      validatedData.trip_ids &&
      validatedData.trip_ids.length > 0
    ) {
      const tripRelationships = validatedData.trip_ids.map((tripId) => ({
        discount_code_id: resultCode.id,
        trip_id: tripId,
      }));

      const { error: insertError } = await supabaseAdmin
        .from('discount_code_trips')
        .insert(tripRelationships);

      if (insertError) {
        console.error('[upsertDiscountCode] Error creating trip relationships:', insertError);
        // Don't fail the whole operation, but log the error
        console.warn('[upsertDiscountCode] Code created but trip relationships failed');
      }
    }

    // Revalidate the discount codes page
    revalidatePath('/dashboard/organisator/boekingen/kortingscodes');

    return { success: true, data: resultCode };
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return { success: false, error: error.issues[0]?.message || 'Validatiefout' };
    }
    console.error('[upsertDiscountCode] Unexpected error:', error);
    return { success: false, error: error.message || 'Er is een onverwachte fout opgetreden' };
  }
}

export interface DeleteDiscountCodeResult {
  success: boolean;
  error?: string;
}

export interface BookingWithMainBooker {
  id: string;
  booking_number: string;
  total_amount: number;
  booking_status: string;
  payment_status: string;
  created_at: string;
  main_booker: {
    first_name: string | null;
    last_name: string | null;
  } | null;
}

export interface GetBookingsByDiscountCodeResult {
  success: boolean;
  data?: BookingWithMainBooker[];
  error?: string;
}

/**
 * Get all bookings that used a specific discount code
 */
export async function getBookingsByDiscountCode(
  discountCodeId: string,
  organisatieId: string,
): Promise<GetBookingsByDiscountCodeResult> {
  try {
    // Auth check: Verify user is an organizer
    const cookieStore = await cookies();
    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {
            // Server Actions can't set cookies
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();
    if (authError || !authUser) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (!dbUser || !hasRole(dbUser.role, 'organisator')) {
      return { success: false, error: 'Alleen organisatoren kunnen boekingen bekijken' };
    }

    // Verify organisatie_id matches (unless admin)
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
      return {
        success: false,
        error: 'Je kunt alleen boekingen van je eigen organisatie bekijken',
      };
    }

    // Verify discount code belongs to organization
    const { data: discountCode, error: codeError } = await supabaseAdmin
      .from('discount_codes')
      .select('id, organisatie_id')
      .eq('id', discountCodeId)
      .eq('organisatie_id', organisatieId)
      .single();

    if (codeError || !discountCode) {
      return { success: false, error: 'Kortingscode niet gevonden' };
    }

    // Fetch bookings with main booker information from booking_pilgrims
    // Only fetch confirmed bookings, matching the logic on the main discount codes page
    const { data: bookings, error: bookingsError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        total_amount,
        booking_status,
        payment_status,
        created_at,
        booking_pilgrims (
          first_name,
          last_name,
          type
        )
      `,
      )
      .eq('discount_code_id', discountCodeId)
      .eq('organisation_id', organisatieId)
      .eq('booking_status', 'confirmed')
      .order('created_at', { ascending: false });

    if (bookingsError) {
      console.error('[getBookingsByDiscountCode] Error fetching bookings:', bookingsError);
      return { success: false, error: `Database error: ${bookingsError.message}` };
    }

    // Transform data to extract main booker
    const transformedBookings: BookingWithMainBooker[] = (bookings || []).map((booking: any) => {
      // Find the main booker from booking_pilgrims array
      const mainBooker = Array.isArray(booking.booking_pilgrims)
        ? booking.booking_pilgrims.find((bp: any) => bp.type === 'main')
        : null;

      return {
        id: booking.id,
        booking_number: booking.booking_number,
        total_amount: booking.total_amount,
        booking_status: booking.booking_status,
        payment_status: booking.payment_status,
        created_at: booking.created_at,
        main_booker: mainBooker
          ? {
              first_name: mainBooker.first_name || null,
              last_name: mainBooker.last_name || null,
            }
          : null,
      };
    });

    return { success: true, data: transformedBookings };
  } catch (error: any) {
    console.error('[getBookingsByDiscountCode] Unexpected error:', error);
    return { success: false, error: error.message || 'Er is een onverwachte fout opgetreden' };
  }
}

/**
 * Delete a discount code (only if it hasn't been used)
 */
export async function deleteDiscountCode(
  codeId: string,
  organisatieId: string,
): Promise<DeleteDiscountCodeResult> {
  try {
    // Auth check: Verify user is an organizer
    const cookieStore = await cookies();
    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll() {
            // Server Actions can't set cookies
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();
    if (authError || !authUser) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    const { data: dbUser } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('auth_user_id', authUser.id)
      .single();

    if (!dbUser || !hasRole(dbUser.role, 'organisator')) {
      return { success: false, error: 'Alleen organisatoren kunnen kortingscodes verwijderen' };
    }

    // Verify organisatie_id matches (unless admin)
    if (!hasRole(dbUser.role, 'admin') && dbUser.organisatie_id !== organisatieId) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie verwijderen',
      };
    }

    // Step 1: Check if code exists and belongs to organization
    const { data: code, error: fetchError } = await supabaseAdmin
      .from('discount_codes')
      .select('id, used_count')
      .eq('id', codeId)
      .eq('organisatie_id', organisatieId)
      .single();

    if (fetchError || !code) {
      console.error('[deleteDiscountCode] Error fetching code:', fetchError);
      return { success: false, error: 'Kortingscode niet gevonden' };
    }

    // Step 2: Check used_count
    if (code.used_count > 0) {
      return {
        success: false,
        error:
          'Deze kortingscode is al gebruikt door boekingen en kan niet verwijderd worden. Deactiveer de code in plaats daarvan om de historie te bewaren.',
      };
    }

    // Step 3: Delete trip relationships first (CASCADE should handle this, but let's be explicit)
    const { error: deleteTripsError } = await supabaseAdmin
      .from('discount_code_trips')
      .delete()
      .eq('discount_code_id', codeId);

    if (deleteTripsError) {
      console.error('[deleteDiscountCode] Error deleting trip relationships:', deleteTripsError);
      // Continue anyway, CASCADE should handle it
    }

    // Step 4: Delete the discount code
    const { error: deleteError } = await supabaseAdmin
      .from('discount_codes')
      .delete()
      .eq('id', codeId)
      .eq('organisatie_id', organisatieId); // Security: ensure code belongs to organization

    if (deleteError) {
      console.error('[deleteDiscountCode] Error deleting code:', deleteError);
      return { success: false, error: `Database error: ${deleteError.message}` };
    }

    // Revalidate the discount codes page
    revalidatePath('/dashboard/organisator/boekingen/kortingscodes');

    return { success: true };
  } catch (error: any) {
    console.error('[deleteDiscountCode] Unexpected error:', error);
    return { success: false, error: error.message || 'Er is een onverwachte fout opgetreden' };
  }
}
