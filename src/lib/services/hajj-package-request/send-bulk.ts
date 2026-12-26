import 'server-only';

import { z } from 'zod';

import {
  countHajjRequestRecipients,
  listHajjRequestRecipients,
} from '@/lib/repositories/hajj-dashboard-package-repository';
import { fetchHajjSeasonRows } from '@/lib/repositories/hajj-dashboard-repository';
import { HAJJ_REQUEST_STEPS } from '@/lib/services/hajj-dashboard/registration-status';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  type HajjOrganizerSession,
  openHajjOrganizerSession,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { hadPackageLink, type HajjPackageMailOutcome } from './mail-package-link';
import { requestHajjStep } from './request-package';

// Cards #769 and #830: "Vraag of klant een pakket heeft gekocht" goes to every registration of a
// season with status `new`, "Vraag om gegevens" to every one with a package whose details are not
// submitted. One request mails one small batch, so it stays inside the route's time limit; the browser asks for
// the next batch with `next`. Registrations created later are not mailed by themselves.

const BATCH_SIZE = 10;

const stepSchema = z.enum(HAJJ_REQUEST_STEPS);
const bulkSchema = z.object({
  season: z.string().min(1),
  step: stepSchema,
  after: z.string().min(1).nullable(),
});

export interface HajjBulkResult {
  results: {
    id: string;
    registrationNumber: string;
    outcome: HajjPackageMailOutcome;
    /** A failed mail that ended a link the customer had. */
    linkLost?: true;
  }[];
  /** Null after the last batch. */
  next: string | null;
}

async function openSeason(session: HajjOrganizerSession, slug: string | null) {
  const seasons = await fetchHajjSeasonRows(session.client, session.organizationId);
  const season = seasons.find((row) => row.slug === slug);
  if (!season) {
    throw new OrganizerNotFoundError('Not found');
  }
  return { organizationId: session.organizationId, seasonId: season.id };
}

export async function countPackageRecipients(
  request: HajjOrganizerCaller & { season: string | null; step: string | null },
): Promise<number> {
  const session = await openHajjOrganizerSession(request);
  const step = stepSchema.safeParse(request.step);
  if (!step.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const key = await openSeason(session, request.season);
  return countHajjRequestRecipients(session.client, { ...key, step: step.data });
}

export async function sendPackageBatch(
  request: HajjOrganizerCaller & { body: unknown },
): Promise<HajjBulkResult> {
  const session = await openHajjOrganizerSession(request);
  const parsed = bulkSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const { season, step, after } = parsed.data;
  const key = await openSeason(session, season);
  const page = { ...key, step, after, limit: BATCH_SIZE + 1 };
  const found = await listHajjRequestRecipients(session.client, page);
  const batch = found.slice(0, BATCH_SIZE);
  const results: HajjBulkResult['results'] = [];
  for (const registration of batch) {
    const outcome = await requestHajjStep({
      organizationId: key.organizationId,
      registration,
      step,
    });
    results.push({
      id: registration.id,
      registrationNumber: registration.registration_number,
      outcome,
      ...(outcome === 'failed' && hadPackageLink(registration) ? { linkLost: true } : {}),
    });
  }
  return { results, next: found.length > BATCH_SIZE ? batch[BATCH_SIZE - 1].id : null };
}
