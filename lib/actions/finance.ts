'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

import { hasRole } from '@/lib/helpers/role-utils';

// Admin client for database operations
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

interface UpdateInvoiceStatusResult {
  success: boolean;
  message: string;
  error?: string;
}

/**
 * Server action to update invoice payment status for an organization
 * @param organizationId - The ID of the organization
 * @param month - Month number (1-12)
 * @param year - Year (e.g., 2026)
 * @param newStatus - New status ('open' or 'paid')
 */
export async function updateInvoiceStatus(
  organizationId: string,
  month: number,
  year: number,
  newStatus: 'open' | 'paid',
): Promise<UpdateInvoiceStatusResult> {
  try {
    console.log(
      `[updateInvoiceStatus] Updating status for org ${organizationId}, ${month}/${year} to ${newStatus}`,
    );

    // 1. Security: Check if the caller is logged in and is admin
    const cookieStore = await cookies();

    const supabaseAuth = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Server Actions kunnen niet altijd cookies zetten, dat is oké hier
            }
          },
        },
      },
    );

    const {
      data: { user: authUser },
      error: authError,
    } = await supabaseAuth.auth.getUser();

    if (authError || !authUser) {
      console.error('[updateInvoiceStatus] Auth error:', authError);
      return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
    }

    // 2. Fetch user data to check admin role
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', authUser.id)
      .single();

    if (dbError || !dbUser) {
      console.error('[updateInvoiceStatus] User not found in database:', dbError);
      return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
    }

    // Check if user is admin
    if (!hasRole(dbUser.role, 'admin')) {
      console.error('[updateInvoiceStatus] User is not an admin:', dbUser.role);
      return { success: false, message: 'Alleen admins kunnen factuurstatussen wijzigen.' };
    }

    // 3. Validate inputs
    if (month < 1 || month > 12) {
      return { success: false, message: 'Ongeldige maand. Moet tussen 1 en 12 zijn.' };
    }

    if (year < 2020 || year > 2100) {
      return { success: false, message: 'Ongeldig jaar.' };
    }

    if (newStatus !== 'open' && newStatus !== 'paid') {
      return { success: false, message: 'Ongeldige status. Moet "open" of "paid" zijn.' };
    }

    // 4. Perform UPSERT on organization_invoice_payments
    const { data, error: upsertError } = await supabaseAdmin
      .from('organization_invoice_payments')
      .upsert(
        {
          organisation_id: organizationId,
          month: month,
          year: year,
          status: newStatus,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'organisation_id,month,year',
        },
      )
      .select()
      .single();

    if (upsertError) {
      console.error('[updateInvoiceStatus] Error upserting payment status:', upsertError);
      return {
        success: false,
        message: 'Fout bij het bijwerken van de factuurstatus.',
        error: upsertError.message,
      };
    }

    // 5. Revalidate the finance page to show updated data
    revalidatePath('/dashboard/admin/finance');

    console.log(`[updateInvoiceStatus] Successfully updated status to ${newStatus}`);
    return {
      success: true,
      message: `Factuurstatus bijgewerkt naar ${newStatus === 'paid' ? 'Betaald' : 'Onbetaald'}`,
    };
  } catch (error: any) {
    console.error('[updateInvoiceStatus] Unexpected error:', error);
    return {
      success: false,
      message: error.message || 'Er is een onverwachte fout opgetreden.',
      error: error.message,
    };
  }
}
