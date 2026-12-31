import 'server-only';

import { listPublicOverviewRows } from '@/lib/repositories/hajj-package-overview-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';

import { toPackagesOverview } from './overview-mapper';

import type { HajjSeasonRow } from '@/lib/repositories/hajj-season-repository';
import type { HajjPackagesOverview } from '@/lib/types/hajj-packages-overview';

// The packages overview of the public page and the site API. A read that fails counts as "no
// packages": the platform can be live before its backend has the tables, and the rest of the page
// (registration above all) must keep working.

export async function loadPublicPackagesOverview(
  season: HajjSeasonRow,
): Promise<HajjPackagesOverview | null> {
  if (!normalizeHajjFeatures(season.features).packages) {
    return null;
  }
  try {
    const rows = await listPublicOverviewRows(getSupabaseAdmin(), {
      organizationId: season.organization_id,
      seasonId: season.id,
    });
    return toPackagesOverview(rows);
  } catch (error: unknown) {
    console.error('[hajj] packages overview read failed', error);
    return null;
  }
}
