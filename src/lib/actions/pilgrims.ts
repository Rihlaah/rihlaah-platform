'use server';

import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { makePilgrimIndependent as makeIndependent } from '@/lib/services/pilgrim/make-independent-service';
import { resendPassportUpdateLinkForOrganizer as resendPassportLink } from '@/lib/services/pilgrim/passport-update-resend-service';
import { resetPilgrimPassword as resetPassword } from '@/lib/services/pilgrim/password-reset-service';
import {
  computeWindowStatus as computeWindow,
  reinvitePilgrim as reinvite,
} from '@/lib/services/pilgrim/reinvite-service';
import { updatePilgrimUserStatus as updateStatus } from '@/lib/services/pilgrim/update-status-service';

export async function resetPilgrimPassword(pilgrimId: string) {
  return resetPassword(pilgrimId);
}

export async function reinvitePilgrim(pilgrimId: string) {
  return reinvite(pilgrimId);
}

export async function makePilgrimIndependent(
  pilgrimId: string,
  input: { email: string; mobile: string; countryCode: string },
) {
  return makeIndependent(pilgrimId, input);
}

export async function resendPassportUpdateLink(pilgrimId: string) {
  return resendPassportLink(pilgrimId);
}

export async function computeWindowStatus(pilgrimId: string) {
  return computeWindow(pilgrimId);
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
