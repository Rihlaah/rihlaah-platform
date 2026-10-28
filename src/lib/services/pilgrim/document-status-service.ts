import { revalidatePath } from 'next/cache';

import { refusePilgrimAccess } from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

type DocumentStatus = 'Complete' | 'Incomplete';

interface UpdateStatusResult {
  success: boolean;
  message: string;
  code?: string;
}

const VALID_STATUSES: ReadonlySet<string> = new Set(['Complete', 'Incomplete']);

function isValidStatus(status: string): status is DocumentStatus {
  return VALID_STATUSES.has(status);
}

async function fetchPilgrimOrganizationId(pilgrimId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

async function refuseUnauthorizedCaller(pilgrimId: string): Promise<UpdateStatusResult | null> {
  const organizationId = await fetchPilgrimOrganizationId(pilgrimId);
  if (!organizationId) {
    return { success: false, code: 'FORBIDDEN', message: 'Geen toegang.' };
  }
  return refusePilgrimAccess(organizationId);
}

async function updateDocumentVerificationStatus(
  pilgrimId: string,
  status: DocumentStatus,
): Promise<string | null> {
  const { error } = await getSupabaseAdmin()
    .from('pilgrims')
    .update({
      document_verification_status: status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', pilgrimId);

  if (error) {
    return 'Fout bij het bijwerken van de status.';
  }
  return null;
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: string,
): Promise<UpdateStatusResult> {
  try {
    if (!isValidStatus(status)) {
      return { success: false, message: 'Ongeldige status waarde.' };
    }

    const refusal = await refuseUnauthorizedCaller(pilgrimId);
    if (refusal) {
      return refusal;
    }

    const updateError = await updateDocumentVerificationStatus(pilgrimId, status);
    if (updateError) {
      return { success: false, message: updateError };
    }

    revalidatePath(`/dashboard/organisator/pelgrims/${pilgrimId}`);
    return { success: true, message: `Status bijgewerkt naar ${status}` };
  } catch (error: unknown) {
    console.error('[document-status] update failed', error);
    return { success: false, message: 'Er is een fout opgetreden. Probeer het later opnieuw.' };
  }
}
