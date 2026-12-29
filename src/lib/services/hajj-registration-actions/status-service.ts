import 'server-only';

import { z } from 'zod';

import { setHajjRegistrationStatus } from '@/lib/repositories/hajj-dashboard-action-repository';
import { personName } from '@/lib/services/hajj-conversion/conversion-mappers';
import { HAJJ_STATUS_ACTIONS } from '@/lib/services/hajj-dashboard/registration-status';

import { HajjRegistrationActionError } from './action-error';
import { type HajjOrganizerCaller, openHajjRegistration } from './open-registration';
import { refusalWithPassport } from './passport-refusal';

import type { HajjActionRegistration } from '@/lib/repositories/hajj-dashboard-action-repository';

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

/** By `sort_order`, which the database names in a refusal. */
function travellerNames({ persons }: HajjActionRegistration): string[] {
  const names: string[] = [];
  for (const person of persons ?? []) {
    names[person.sort_order ?? 0] = personName(person.first_name, person.last_name);
  }
  return names;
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
    throw refusalWithPassport(result, travellerNames(registration));
  }
  return { status: result.data.status, statusReason: result.data.status_reason };
}
