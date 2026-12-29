import 'server-only';

import { fetchOrganizationHajjEnabled } from '@/lib/repositories/hajj-dashboard-repository';
import { countWaitingForHajjPrices } from '@/lib/repositories/hajj-price-subscription-repository';
import {
  findOrganizationSlug,
  findSeasonRow,
  insertSeasonRow,
  listSeasonRows,
  updateSeasonRow,
} from '@/lib/repositories/hajj-season-admin-repository';
import { ensureBookingDomainsLoaded } from '@/lib/services/booking/booking-domain-loader';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createBearerUserClient } from '@/lib/supabase/bearer';
import {
  createHajjSeasonInputSchema,
  hajjSeasonInputSchema,
} from '@/lib/validations/hajj-season.schema';

import { buildSeasonAddresses } from './hajj-season-addresses';
import {
  conflictOf,
  HajjSeasonPermissionError,
  HajjSeasonRepositoryError,
  HajjSeasonStateError,
} from './hajj-season-errors';
import { toSeasonDetail, toSeasonListItem, toSeasonPayload } from './hajj-season-mapper';

import type { HajjSeasonRow } from './hajj-season-rows';
import type { HajjSeasonDetail, HajjSeasonListItem } from './hajj-season-types';
import type { Translate } from '@/lib/i18n/translate';
import type { HajjSeasonPatch } from '@/lib/repositories/hajj-season-admin-repository';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: an organisation manages its Hajj seasons. Everything runs as the SIGNED-IN user
// (their bearer token), so RLS is the authorisation, and every statement names the organisation of
// the session: an organisation id in a body or URL is never read. An admin may only read: when RLS
// lets the admin see a season but change no row, the answer is "geen rechten", never a retry with
// the service role.

const BEARER_PREFIX = 'Bearer ';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

interface SeasonCaller {
  authHeader: string | null;
  organizationId?: string | null;
}

export interface SeasonRequest extends SeasonCaller {
  seasonId: string;
}

/**
 * The input of a write. `translate` (the `hajj.seasonForm.validation` translator) gives the messages
 * of a wrong input in the language of the request; without one they are Dutch.
 */
interface SeasonWriteInput {
  input: unknown;
  translate?: Translate;
}

function parseSeasonInput({ input, translate }: SeasonWriteInput, storedContent: unknown = null) {
  const schema = translate ? createHajjSeasonInputSchema(translate) : hajjSeasonInputSchema;
  return toSeasonPayload(schema.parse(input), storedContent);
}

interface OpenedSeasons {
  client: SupabaseClient;
  organizationId: string;
}

async function openSeasons(caller: SeasonCaller): Promise<OpenedSeasons> {
  const { organizationId } = await authenticateOrganizer(caller.authHeader, caller.organizationId);
  const client = createBearerUserClient((caller.authHeader ?? '').slice(BEARER_PREFIX.length));
  if (!(await fetchOrganizationHajjEnabled(client, organizationId))) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return { client, organizationId };
}

async function requireSeasonRow(opened: OpenedSeasons, seasonId: string): Promise<HajjSeasonRow> {
  const row = UUID_PATTERN.test(seasonId)
    ? await findSeasonRow(opened.client, opened.organizationId, seasonId)
    : null;
  if (!row) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return row;
}

function addressesOf(orgSlug: string | null, row: HajjSeasonRow) {
  return buildSeasonAddresses({
    orgSlug: orgSlug ?? '',
    seasonSlug: row.slug,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  });
}

/** The season stays editable when only this number cannot be read. */
async function waitingForPricesOf({ client }: OpenedSeasons, row: HajjSeasonRow): Promise<number> {
  try {
    return await countWaitingForHajjPrices(client, row.id);
  } catch (error: unknown) {
    console.error('[hajj-season-service] the price subscriptions are unreadable', error);
    return 0;
  }
}

async function detailOf(opened: OpenedSeasons, row: HajjSeasonRow): Promise<HajjSeasonDetail> {
  const orgSlug = await findOrganizationSlug(opened.client, opened.organizationId);
  await ensureBookingDomainsLoaded();
  return toSeasonDetail(row, {
    addresses: addressesOf(orgSlug, row),
    waitingForPrices: await waitingForPricesOf(opened, row),
  });
}

function writeFailure(error: unknown): unknown {
  if (!(error instanceof HajjSeasonRepositoryError)) {
    return error;
  }
  if (error.isPrivilegeRefusal()) {
    return new HajjSeasonPermissionError();
  }
  return conflictOf(error) ?? error;
}

async function writeSeason(
  opened: OpenedSeasons,
  seasonId: string,
  patch: HajjSeasonPatch,
): Promise<HajjSeasonRow> {
  let row: HajjSeasonRow | null;
  try {
    row = await updateSeasonRow(
      opened.client,
      { organizationId: opened.organizationId, seasonId },
      patch,
    );
  } catch (error: unknown) {
    throw writeFailure(error);
  }
  if (!row) {
    throw new HajjSeasonPermissionError();
  }
  return row;
}

/**
 * A season this person may change, for work the service role does. An admin may read it only, so the
 * status is written as it is: RLS answers without a row when it refuses (card #764).
 */
export async function openWritableSeason(
  request: SeasonRequest,
): Promise<{ opened: OpenedSeasons; row: HajjSeasonRow }> {
  const opened = await openSeasons(request);
  const { status } = await requireSeasonRow(opened, request.seasonId);
  return { opened, row: await writeSeason(opened, request.seasonId, { status }) };
}

export async function listHajjSeasons(caller: SeasonCaller): Promise<HajjSeasonListItem[]> {
  const opened = await openSeasons(caller);
  const rows = await listSeasonRows(opened.client, opened.organizationId);
  const orgSlug = await findOrganizationSlug(opened.client, opened.organizationId);
  await ensureBookingDomainsLoaded();
  return rows.map((row) => toSeasonListItem(row, addressesOf(orgSlug, row)));
}

export async function getHajjSeason(request: SeasonRequest): Promise<HajjSeasonDetail> {
  const opened = await openSeasons(request);
  return detailOf(opened, await requireSeasonRow(opened, request.seasonId));
}

export async function createHajjSeason(
  request: SeasonCaller & SeasonWriteInput,
): Promise<HajjSeasonDetail> {
  const opened = await openSeasons(request);
  const payload = parseSeasonInput(request);
  try {
    const row = await insertSeasonRow(opened.client, opened.organizationId, payload);
    return detailOf(opened, row);
  } catch (error: unknown) {
    throw writeFailure(error);
  }
}

export async function updateHajjSeason(
  request: SeasonRequest & SeasonWriteInput,
): Promise<HajjSeasonDetail> {
  const opened = await openSeasons(request);
  const current = await requireSeasonRow(opened, request.seasonId);
  const payload = parseSeasonInput(request, current.content);
  return detailOf(opened, await writeSeason(opened, request.seasonId, payload));
}

async function changeStatus(
  request: SeasonRequest,
  change: { from: 'draft' | 'published'; to: 'draft' | 'published' },
): Promise<HajjSeasonDetail> {
  const opened = await openSeasons(request);
  const current = await requireSeasonRow(opened, request.seasonId);
  if (current.status === change.to) {
    return detailOf(opened, current);
  }
  if (current.status !== change.from) {
    throw new HajjSeasonStateError();
  }
  const row = await writeSeason(opened, request.seasonId, { status: change.to });
  return detailOf(opened, row);
}

export function publishHajjSeason(request: SeasonRequest): Promise<HajjSeasonDetail> {
  return changeStatus(request, { from: 'draft', to: 'published' });
}

export function unpublishHajjSeason(request: SeasonRequest): Promise<HajjSeasonDetail> {
  return changeStatus(request, { from: 'published', to: 'draft' });
}
