import { revalidatePath } from 'next/cache';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { canAccessOrganization, getAuthenticatedOrganizer } from './organizer-auth';

import type { DeleteDiscountCodeResult } from '@/lib/actions/organizer/discount-code-types';

const DISCOUNT_CODES_PATH = '/dashboard/organisator/boekingen/kortingscodes';

async function fetchCodeForDeletion(
  codeId: string,
  organizationId: string,
): Promise<{ usedCount: number } | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('discount_codes')
    .select('id, used_count')
    .eq('id', codeId)
    .eq('organization_id', organizationId)
    .single();

  if (error || !data) {
    return null;
  }
  return { usedCount: data.used_count };
}

async function deleteTripRelationships(codeId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('discount_code_trips')
    .delete()
    .eq('discount_code_id', codeId);

  if (error) {
    console.error('[deleteDiscountCode] Error deleting trip relationships:', error);
  }
}

async function deleteCodeFromDb(codeId: string, organizationId: string): Promise<string | null> {
  const { error } = await getSupabaseAdmin()
    .from('discount_codes')
    .delete()
    .eq('id', codeId)
    .eq('organization_id', organizationId);

  if (error) {
    console.error('[deleteDiscountCode] Error deleting code:', error);
    return `Database error: ${error.message}`;
  }
  return null;
}

export async function deleteDiscountCode(
  codeId: string,
  organizationId: string,
): Promise<DeleteDiscountCodeResult> {
  try {
    const organizer = await getAuthenticatedOrganizer(organizationId);
    if (!organizer) {
      return { success: false, error: 'Niet geautoriseerd' };
    }

    if (!canAccessOrganization(organizer, organizationId)) {
      return {
        success: false,
        error: 'Je kunt alleen kortingscodes van je eigen organisatie verwijderen',
      };
    }

    const code = await fetchCodeForDeletion(codeId, organizationId);
    if (!code) {
      return { success: false, error: 'Kortingscode niet gevonden' };
    }

    if (code.usedCount > 0) {
      return {
        success: false,
        error:
          'Deze kortingscode is al gebruikt door boekingen en kan niet verwijderd worden. Deactiveer de code in city daarvan om de historie te bewaren.',
      };
    }

    await deleteTripRelationships(codeId);

    const deleteError = await deleteCodeFromDb(codeId, organizationId);
    if (deleteError) {
      return { success: false, error: deleteError };
    }

    revalidatePath(DISCOUNT_CODES_PATH);
    return { success: true };
  } catch (error: unknown) {
    console.error('[deleteDiscountCode] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, error: message };
  }
}
