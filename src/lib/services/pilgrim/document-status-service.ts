import { revalidatePath } from 'next/cache';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

type DocumentStatus = 'Compleet' | 'Incompleet';

interface UpdateStatusResult {
  success: boolean;
  message: string;
}

const VALID_STATUSES: ReadonlySet<string> = new Set(['Compleet', 'Incompleet']);

function isValidStatus(status: string): status is DocumentStatus {
  return VALID_STATUSES.has(status);
}

async function updateDocumentVerificationStatus(
  pilgrimId: string,
  status: DocumentStatus,
): Promise<string | null> {
  const { error } = await getSupabaseAdmin()
    .from('pilgrims')
    .update({
      verificatiestatus_documenten: status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', pilgrimId);

  if (error) {
    console.error('[documentStatus] Error updating pilgrim:', error);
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

    const updateError = await updateDocumentVerificationStatus(pilgrimId, status);
    if (updateError) {
      return { success: false, message: updateError };
    }

    revalidatePath(`/dashboard/organisator/pelgrims/${pilgrimId}`);
    return { success: true, message: `Status bijgewerkt naar ${status}` };
  } catch (error: unknown) {
    console.error('[documentStatus] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message };
  }
}
