'use server';

import { revalidatePath } from 'next/cache';

import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface UpdateInvoiceStatusResult {
  success: boolean;
  message: string;
  error?: string;
}

interface UpdateInvoiceInput {
  organizationId: string;
  month: number;
  year: number;
  newStatus: 'open' | 'paid';
}

const MIN_MONTH = 1;
const MAX_MONTH = 12;
const MIN_YEAR = 2020;
const MAX_YEAR = 2100;

async function verifyAdminAuthorization(): Promise<UpdateInvoiceStatusResult | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
  }

  const admin = getSupabaseAdmin();
  const { data: dbUser, error: dbError } = await admin
    .from('users')
    .select('role')
    .eq('auth_user_id', user.id)
    .single();

  if (dbError || !dbUser) {
    return { success: false, message: 'Je gebruikersprofiel kon niet worden gevonden.' };
  }

  if (!hasRole(dbUser.role, 'admin')) {
    return { success: false, message: 'Alleen admins kunnen factuurstatussen wijzigen.' };
  }

  return null;
}

function validateInvoiceInput({
  month,
  year,
  newStatus,
}: UpdateInvoiceInput): UpdateInvoiceStatusResult | null {
  if (month < MIN_MONTH || month > MAX_MONTH) {
    return { success: false, message: 'Ongeldige maand. Moet tussen 1 en 12 zijn.' };
  }
  if (year < MIN_YEAR || year > MAX_YEAR) {
    return { success: false, message: 'Ongeldig jaar.' };
  }
  if (newStatus !== 'open' && newStatus !== 'paid') {
    return { success: false, message: 'Ongeldige status. Moet "open" of "paid" zijn.' };
  }
  return null;
}

async function executeInvoiceUpdate(input: UpdateInvoiceInput): Promise<UpdateInvoiceStatusResult> {
  const supabase = getSupabaseAdmin();

  const { error } = await supabase
    .from('organization_invoice_payments')
    .upsert(
      {
        organisation_id: input.organizationId,
        month: input.month,
        year: input.year,
        status: input.newStatus,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organisation_id,month,year' },
    )
    .select()
    .single();

  if (error) {
    console.error('[finance] Error upserting payment status:', error);
    return {
      success: false,
      message: 'Fout bij het bijwerken van de factuurstatus.',
      error: error.message,
    };
  }

  const statusLabel = input.newStatus === 'paid' ? 'Betaald' : 'Onbetaald';
  return { success: true, message: `Factuurstatus bijgewerkt naar ${statusLabel}` };
}

export async function updateInvoiceStatus(
  organizationId: string,
  month: number,
  year: number,
  newStatus: 'open' | 'paid',
): Promise<UpdateInvoiceStatusResult> {
  try {
    const input: UpdateInvoiceInput = { organizationId, month, year, newStatus };

    const authError = await verifyAdminAuthorization();
    if (authError) {
      return authError;
    }

    const validationError = validateInvoiceInput(input);
    if (validationError) {
      return validationError;
    }

    const result = await executeInvoiceUpdate(input);

    if (result.success) {
      revalidatePath('/dashboard/admin/finance');
    }

    return result;
  } catch (error: unknown) {
    console.error('[finance] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message, error: message };
  }
}
