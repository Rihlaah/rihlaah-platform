import 'server-only';

import { z } from 'zod';

import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  type HajjOrganizerSession,
  openHajjOrganizerSession,
  readHajjRegistration,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { HAJJ_REFUSALS } from '@/lib/services/hajj-registration-actions/refusals';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { HajjConversionIncompleteError } from './conversion-errors';
import {
  type HajjBulkConversionItem,
  type HajjBulkConversionResponse,
  MAX_BULK_CONVERSIONS,
} from './conversion-types';
import { convertOpenedHajjRegistration } from './convert-service';

import type { Translate } from '@/lib/i18n/translate';

// Card #772: "Omzetten" for the registrations picked in the list, one after the other. One that is
// refused or fails never stops the others. A request only starts a next registration within its
// time budget, well inside the route's limit; the browser sends the rest again.

const MAX_ID_LENGTH = 64;
const TIME_BUDGET_MS = 45_000;

const bulkSchema = z.object({
  ids: z.array(z.string().min(1).max(MAX_ID_LENGTH)).min(1).max(MAX_BULK_CONVERSIONS),
});

function refusalOf(error: unknown, translate: Translate): string {
  if (error instanceof HajjRegistrationActionError) {
    return translate(`dashboard.api.${HAJJ_REFUSALS[error.code].messageKey}`);
  }
  if (error instanceof OrganizerNotFoundError) {
    return translate(`dashboard.api.${HAJJ_REFUSALS.REGISTRATION_NOT_FOUND.messageKey}`);
  }
  console.error('[hajj-conversion] bulk conversion of a registration failed', error);
  return translate('dashboard.api.conversionFailed');
}

async function convertOne(
  session: HajjOrganizerSession,
  id: string,
  translate: Translate,
): Promise<HajjBulkConversionItem> {
  let registrationNumber: string | null = null;
  try {
    const registration = await readHajjRegistration(session, id);
    registrationNumber = registration.registration_number;
    const result = await convertOpenedHajjRegistration({ ...session, registration });
    return { id, registrationNumber, outcome: 'converted', result };
  } catch (error: unknown) {
    if (error instanceof HajjConversionIncompleteError) {
      return { id, registrationNumber, outcome: 'incomplete', missing: error.missing };
    }
    const message = refusalOf(error, translate);
    return { id, registrationNumber, outcome: 'refused', message };
  }
}

export async function convertHajjRegistrations(
  request: HajjOrganizerCaller & { body: unknown; translate: Translate },
): Promise<HajjBulkConversionResponse> {
  const session = await openHajjOrganizerSession(request);
  const parsed = bulkSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const ids = [...new Set(parsed.data.ids)];
  const deadline = Date.now() + TIME_BUDGET_MS;
  const results: HajjBulkConversionItem[] = [];
  for (const id of ids) {
    if (results.length > 0 && Date.now() >= deadline) {
      break;
    }
    results.push(await convertOne(session, id, request.translate));
  }
  return { results, remaining: ids.slice(results.length) };
}
