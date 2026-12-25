'use server';

import { localizePilgrimActionResult } from '@/lib/i18n/server/pilgrim-action-messages';
import { updatePilgrimDocumentStatus as updateDocStatus } from '@/lib/services/pilgrim/document-status-service';
import { makePilgrimIndependent as makeIndependent } from '@/lib/services/pilgrim/make-independent-service';
import { resendPassportUpdateLinkForOrganizer as resendPassportLink } from '@/lib/services/pilgrim/passport-update-resend-service';
import { assertPilgrimAccess } from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { computeWindowStatus as computeWindow } from '@/lib/services/pilgrim/reinvite-service';
import { updatePilgrimUserStatus as updateStatus } from '@/lib/services/pilgrim/update-status-service';

export async function makePilgrimIndependent(
  pilgrimId: string,
  input: { email: string; mobile: string; countryCode: string },
) {
  return localizePilgrimActionResult(await makeIndependent(pilgrimId, input));
}

export async function resendPassportUpdateLink(pilgrimId: string) {
  return localizePilgrimActionResult(await resendPassportLink(pilgrimId));
}

export async function computeWindowStatus(pilgrimId: string) {
  await assertPilgrimAccess(pilgrimId);
  return computeWindow(pilgrimId);
}

export async function updatePilgrimUserStatus(
  userId: string,
  status: 'active' | 'inactive' | 'pending',
) {
  return localizePilgrimActionResult(await updateStatus(userId, status));
}

export async function updatePilgrimDocumentStatus(
  pilgrimId: string,
  status: 'Complete' | 'Incomplete',
) {
  return localizePilgrimActionResult(await updateDocStatus(pilgrimId, status));
}
