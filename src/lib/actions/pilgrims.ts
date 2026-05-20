'use server';

import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { resetPilgrimPassword as resetPassword } from '@/lib/services/pilgrim/password-reset-service';

export async function resetPilgrimPassword(pilgrimId: string) {
  return resetPassword(pilgrimId);
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Complete' | 'Incomplete',
) {
  return updateDocStatus(pilgrimId, status);
}
