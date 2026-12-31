import 'server-only';

import { fetchOrganizationHajjEnabled } from '@/lib/repositories/hajj-dashboard-repository';
import {
  deletePackageRow,
  findPackageRow,
  insertPackageRow,
  listHajjTripRows,
  listPackageRows,
  updatePackageRow,
} from '@/lib/repositories/hajj-package-repository';
import { findSeasonRow } from '@/lib/repositories/hajj-season-admin-repository';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createBearerUserClient } from '@/lib/supabase/bearer';
import {
  createHajjPackageInputSchema,
  hajjPackageStatusSchema,
} from '@/lib/validations/hajj-package.schema';

import {
  HajjPackagePermissionError,
  packageDeleteFailure,
  packageWriteFailure,
} from './hajj-package-errors';
import { toHajjPackage, toHajjPackageTrip, toPackagePayload } from './hajj-package-mapper';

import type { HajjPackage, HajjPackageList } from './hajj-package-types';
import type { Translate } from '@/lib/i18n/translate';
import type {
  HajjPackagePatch,
  PackageScope,
  PackageTarget,
} from '@/lib/repositories/hajj-package-repository';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #765: an organisation manages the packages of its Hajj seasons. As the season service
// (#683): everything runs as the SIGNED-IN user, so RLS is the authorisation, and the organisation
// is the one of the session. Changing the trip of a package moves nobody who was converted already.

const BEARER_PREFIX = 'Bearer ';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

export interface SeasonPackagesRequest {
  authHeader: string | null;
  organizationId?: string | null;
  seasonId: string;
}

export interface PackageRequest extends SeasonPackagesRequest {
  packageId: string;
}

/** `translate` is the `hajjSeasons.packages.validation` translator of the request. */
interface PackageWriteInput {
  input: unknown;
  translate: Translate;
}

interface OpenedSeason {
  client: SupabaseClient;
  scope: PackageScope;
}

function notFound(): OrganizerNotFoundError {
  return new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
}

async function openSeason(request: SeasonPackagesRequest): Promise<OpenedSeason> {
  const { authHeader, seasonId } = request;
  const { organizationId } = await authenticateOrganizer(authHeader, request.organizationId);
  const client = createBearerUserClient((authHeader ?? '').slice(BEARER_PREFIX.length));
  const usable =
    UUID_PATTERN.test(seasonId) && (await fetchOrganizationHajjEnabled(client, organizationId));
  if (!usable || !(await findSeasonRow(client, organizationId, seasonId))) {
    throw notFound();
  }
  return { client, scope: { organizationId, seasonId } };
}

/** The signed-in client and the package of the caller's own season, or not found. */
export async function openPackage(request: PackageRequest) {
  const { client, scope } = await openSeason(request);
  const target: PackageTarget = { ...scope, packageId: request.packageId };
  if (!UUID_PATTERN.test(target.packageId) || !(await findPackageRow(client, target))) {
    throw notFound();
  }
  return { client, target };
}

function parsePackage({ input, translate }: PackageWriteInput) {
  return toPackagePayload(createHajjPackageInputSchema(translate).parse(input));
}

/** An activation sends only `isActive`; everything else is the whole form. */
function parsePatch(write: PackageWriteInput): HajjPackagePatch {
  const { input } = write;
  if (typeof input === 'object' && input !== null && 'isActive' in input) {
    return { is_active: hajjPackageStatusSchema.parse(input).isActive };
  }
  return parsePackage(write);
}

export async function listHajjPackages(request: SeasonPackagesRequest): Promise<HajjPackageList> {
  const { client, scope } = await openSeason(request);
  const [packages, trips] = await Promise.all([
    listPackageRows(client, scope),
    listHajjTripRows(client, scope.organizationId),
  ]);
  return { packages: packages.map(toHajjPackage), trips: trips.map(toHajjPackageTrip) };
}

export async function createHajjPackage(
  request: SeasonPackagesRequest & PackageWriteInput,
): Promise<HajjPackage> {
  const { client, scope } = await openSeason(request);
  const payload = parsePackage(request);
  try {
    return toHajjPackage(await insertPackageRow(client, scope, payload));
  } catch (error: unknown) {
    throw packageWriteFailure(error);
  }
}

export async function updateHajjPackage(
  request: PackageRequest & PackageWriteInput,
): Promise<HajjPackage> {
  const { client, target } = await openPackage(request);
  const patch = parsePatch(request);
  const row = await updatePackageRow(client, target, patch).catch((error: unknown) => {
    throw packageWriteFailure(error);
  });
  if (!row) {
    throw new HajjPackagePermissionError();
  }
  return toHajjPackage(row);
}

export async function deleteHajjPackage(request: PackageRequest): Promise<void> {
  const { client, target } = await openPackage(request);
  const deleted = await deletePackageRow(client, target).catch((error: unknown) => {
    throw packageDeleteFailure(error);
  });
  if (!deleted) {
    throw new HajjPackagePermissionError();
  }
}
