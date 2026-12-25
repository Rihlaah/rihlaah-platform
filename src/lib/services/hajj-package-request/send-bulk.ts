import 'server-only';

import { z } from 'zod';

import {
  countNewHajjRegistrations,
  listNewHajjRegistrations,
} from '@/lib/repositories/hajj-dashboard-package-repository';
import { fetchHajjSeasonRows } from '@/lib/repositories/hajj-dashboard-repository';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  type HajjOrganizerCaller,
  type HajjOrganizerSession,
  openHajjOrganizerSession,
} from '@/lib/services/hajj-registration-actions/open-registration';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { hadPackageLink, type HajjPackageMailOutcome } from './mail-package-link';
import { requestPackageDetails } from './request-package';

// Card #769: "Vraag om pakketgegevens": every registration of a season with status `new`. One
// request mails one small batch, so it stays inside the route's time limit; the browser asks for
// the next batch with `next`. Registrations created later are not mailed by themselves.

const BATCH_SIZE = 10;

const bulkSchema = z.object({ season: z.string().min(1), after: z.string().min(1).nullable() });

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
  request: HajjOrganizerCaller & { season: string | null },
): Promise<number> {
  const session = await openHajjOrganizerSession(request);
  const key = await openSeason(session, request.season);
  return countNewHajjRegistrations(session.client, key);
}

export async function sendPackageBatch(
  request: HajjOrganizerCaller & { body: unknown },
): Promise<HajjBulkResult> {
  const session = await openHajjOrganizerSession(request);
  const parsed = bulkSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new HajjRegistrationActionError('INVALID_PAYLOAD');
  }
  const { season, after } = parsed.data;
  const key = await openSeason(session, season);
  const page = { ...key, after, limit: BATCH_SIZE + 1 };
  const found = await listNewHajjRegistrations(session.client, page);
  const batch = found.slice(0, BATCH_SIZE);
  const results: HajjBulkResult['results'] = [];
  for (const registration of batch) {
    const outcome = await requestPackageDetails(key.organizationId, registration);
    results.push({
      id: registration.id,
      registrationNumber: registration.registration_number,
      outcome,
      ...(outcome === 'failed' && hadPackageLink(registration) ? { linkLost: true } : {}),
    });
  }
  return { results, next: found.length > BATCH_SIZE ? batch[BATCH_SIZE - 1].id : null };
}
