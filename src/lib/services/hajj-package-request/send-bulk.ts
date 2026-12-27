import 'server-only';

import { z } from 'zod';

import {
  fetchHajjRequestRecipient,
  type HajjPackageRecipient,
} from '@/lib/repositories/hajj-dashboard-package-repository';
import {
  HAJJ_REQUEST_STEPS,
  parseRegistrationStatus,
} from '@/lib/services/hajj-dashboard/registration-status';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  type HajjOrganizerSession,
  openHajjOrganizerSession,
} from '@/lib/services/hajj-registration-actions/open-registration';

import {
  askedAtOf,
  type HajjBulkRequestLine,
  type HajjBulkRequestResult,
  type HajjRequestCandidate,
  MAX_BULK_REQUESTS,
  skipReasonOf,
} from './bulk-request';
import { readMissingDetails } from './missing-details';
import { requestHajjStep } from './request-package';

// Cards #769, #830 and #764: the package or the details, asked of the registrations picked in the
// list. Each one is read again right before its mail, so nobody is asked twice or for something they
// answered meanwhile. A request only starts a next mail within its time budget, well inside the
// route's limit; the browser sends the rest again.

const TIME_BUDGET_MS = 40_000;

const bulkSchema = z.object({
  step: z.enum(HAJJ_REQUEST_STEPS),
  registrationIds: z.array(z.uuid()).min(1).max(MAX_BULK_REQUESTS),
  includeAsked: z.boolean().default(false),
});

type BulkRequest = z.infer<typeof bulkSchema>;
type Outcome = Pick<HajjBulkRequestLine, 'outcome' | 'reason' | 'askedAt'>;

function candidateOf(registration: HajjPackageRecipient, isComplete: boolean) {
  return {
    status: parseRegistrationStatus(registration.status) ?? 'cancelled',
    detailsState: isComplete ? 'complete' : null,
    packageCheckRequestedAt: registration.package_check_requested_at,
    detailsRequestedAt: registration.details_requested_at,
  } satisfies HajjRequestCandidate;
}

async function isComplete(registration: HajjPackageRecipient, step: BulkRequest['step']) {
  return (
    step === 'details' &&
    registration.status === 'package_bought' &&
    (await readMissingDetails(registration.id)).isComplete
  );
}

async function request(
  organizationId: string,
  registration: HajjPackageRecipient,
  { step, includeAsked }: BulkRequest,
): Promise<Outcome> {
  const candidate = candidateOf(registration, await isComplete(registration, step));
  const reason = skipReasonOf(candidate, { step, includeAsked });
  if (reason) {
    const askedAt = reason === 'already_asked' ? askedAtOf(candidate, step) : null;
    return { outcome: 'skipped', reason, ...(askedAt ? { askedAt } : {}) };
  }
  if (!registration.contact_email) {
    return { outcome: 'skipped', reason: 'no_email' };
  }
  const outcome = await requestHajjStep({ organizationId, registration, step });
  // Closed between the check and the mail.
  return outcome === 'skipped' ? { outcome, reason: 'cancelled' } : { outcome };
}

/** Nobody can be asked any more, so the rest is not tried. */
const stopsEveryone = (error: unknown): boolean =>
  error instanceof HajjRegistrationActionError && error.code === 'HAJJ_MODULE_DISABLED';

async function requestOne(
  { client, organizationId }: HajjOrganizerSession,
  id: string,
  bulk: BulkRequest,
): Promise<HajjBulkRequestLine> {
  const key = { registrationId: id, organizationId };
  let line = { id, registrationNumber: null as string | null, name: '' };
  try {
    const registration = await fetchHajjRequestRecipient(client, key);
    if (!registration) {
      return { ...line, outcome: 'skipped', reason: 'not_found' };
    }
    line = {
      id,
      registrationNumber: registration.registration_number,
      name: `${registration.contact_first_name} ${registration.contact_last_name}`.trim(),
    };
    return { ...line, ...(await request(organizationId, registration, bulk)) };
  } catch (error: unknown) {
    if (stopsEveryone(error)) {
      throw error;
    }
    // One that fails never hides what was sent to the others.
    console.error('[hajj-package-request] one registration of a bulk request failed', error);
    return { ...line, outcome: 'failed' };
  }
}

export async function requestHajjRegistrations(
  request: HajjOrganizerCaller & { body: unknown },
): Promise<HajjBulkRequestResult> {
  const session = await openHajjOrganizerSession(request);
  const parsed = bulkSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const ids = [...new Set(parsed.data.registrationIds)];
  const deadline = Date.now() + TIME_BUDGET_MS;
  const results: HajjBulkRequestLine[] = [];
  for (const id of ids) {
    if (results.length > 0 && Date.now() >= deadline) {
      break;
    }
    results.push(await requestOne(session, id, parsed.data));
  }
  return { results, remaining: ids.slice(results.length) };
}
