'use server';

import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { resetPilgrimPassword as resetPassword } from '@/lib/services/pilgrim/password-reset-service';
import {
  getEarliestReinviteDate as getEarliestDate,
  reinvitePilgrim as reinvite,
} from '@/lib/services/pilgrim/reinvite-service';
import { updatePilgrimUserStatus as updateStatus } from '@/lib/services/pilgrim/update-status-service';

export async function resetPilgrimPassword(pilgrimId: string) {
  return resetPassword(pilgrimId);
}

export async function reinvitePilgrim(pilgrimId: string) {
  return reinvite(pilgrimId);
}

export async function getEarliestReinviteDate(pilgrimId: string) {
  return getEarliestDate(pilgrimId);
}

export async function updatePilgrimUserStatus(
  userId: string,
  status: 'active' | 'inactive' | 'pending',
) {
  return updateStatus(userId, status);
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Complete' | 'Incomplete',
) {
  return updateDocStatus(pilgrimId, status);
}
