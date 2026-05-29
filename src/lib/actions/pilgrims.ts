'use server';

import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { resetPilgrimPassword as resetPassword } from '@/lib/services/pilgrim/password-reset-service';
import { reinvitePilgrim as reinvite } from '@/lib/services/pilgrim/reinvite-service';

export async function resetPilgrimPassword(pilgrimId: string) {
  return resetPassword(pilgrimId);
}

export async function reinvitePilgrim(pilgrimId: string, force = false) {
  return reinvite(pilgrimId, force);
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Complete' | 'Incomplete',
) {
  return updateDocStatus(pilgrimId, status);
}
