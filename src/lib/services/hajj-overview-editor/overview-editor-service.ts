import 'server-only';

import {
  findEditorOverviewRow,
  saveOverview,
} from '@/lib/repositories/hajj-package-overview-repository';
import {
  openPackage,
  type PackageRequest,
} from '@/lib/services/hajj-packages/hajj-package-service';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createHajjPackageOverviewSchema } from '@/lib/validations/hajj-package-overview.schema';

import { overviewSaveFailure } from './overview-editor-errors';
import { toEditorRecord, toSaveArgs } from './overview-editor-mapper';

import type { HajjOverviewEditorRecord } from './overview-editor-types';
import type { Translate } from '@/lib/i18n/translate';
import type { PackageTarget } from '@/lib/repositories/hajj-package-repository';
import type { SupabaseClient } from '@supabase/supabase-js';

// The hotels, flights and prices of one package. As the package service: everything runs as the
// SIGNED-IN organiser, so RLS is the authorisation.

async function readOverview(
  client: SupabaseClient,
  target: PackageTarget,
): Promise<HajjOverviewEditorRecord> {
  const row = await findEditorOverviewRow(client, target);
  if (!row) {
    throw new OrganizerNotFoundError('Not found');
  }
  return toEditorRecord(row);
}

export async function getHajjPackageOverview(
  request: PackageRequest,
): Promise<HajjOverviewEditorRecord> {
  const { client, target } = await openPackage(request);
  return readOverview(client, target);
}

/** `translate` is the `hajjSeasons.packages.overview.validation` translator of the request. */
export async function saveHajjPackageOverview(
  request: PackageRequest & { input: unknown; translate: Translate },
): Promise<HajjOverviewEditorRecord> {
  const { client, target } = await openPackage(request);
  const input = createHajjPackageOverviewSchema(request.translate).parse(request.input);
  try {
    await saveOverview(client, target.packageId, toSaveArgs(input));
  } catch (error: unknown) {
    throw overviewSaveFailure(error);
  }
  return readOverview(client, target);
}
