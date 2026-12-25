import 'server-only';

import { z } from 'zod';

import { setHajjRegistrationStatus } from '@/lib/repositories/hajj-dashboard-action-repository';
import { HAJJ_STATUS_ACTIONS } from '@/lib/services/hajj-dashboard/registration-status';

import { HajjRegistrationActionError } from './action-error';
import { type HajjOrganizerCaller, openHajjRegistration } from './open-registration';

// Card #770: "Geen pakket", "Annuleren" and "Heropenen". The database decides which change is
// allowed from the current status.

const REASON_MAX_LENGTH = 500;

const statusSchema = z
  .object({
    action: z.enum(HAJJ_STATUS_ACTIONS),
    reason: z.string().trim().max(REASON_MAX_LENGTH).nullish(),
  })
  .refine((value) => value.action === 'reopen' || Boolean(value.reason));

export interface HajjStatusRequest extends HajjOrganizerCaller {
  registrationId: string;
  body: unknown;
}

export interface HajjStatusOutcome {
  status: string;
  statusReason: string | null;
}

export async function changeHajjRegistrationStatus(
  request: HajjStatusRequest,
): Promise<HajjStatusOutcome> {
  const { organizationId, registration } = await openHajjRegistration(request);
  const parsed = statusSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const result = await setHajjRegistrationStatus({
    registrationId: registration.id,
    organizationId,
    action: parsed.data.action,
    reason: parsed.data.reason || null,
  });
  if (!result.ok) {
    throw new HajjRegistrationActionError(result.code);
  }
  return { status: result.data.status, statusReason: result.data.status_reason };
}
