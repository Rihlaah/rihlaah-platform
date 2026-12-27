import { hajjCallerOf, hajjJson } from '@/lib/helpers/hajj-dashboard-api';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { deleteHajjSeason } from '@/lib/services/hajj-seasons/hajj-season-delete-service';
import {
  hajjSeasonErrorResponse,
  readJsonBody,
  seasonValidationTranslator,
} from '@/lib/services/hajj-seasons/hajj-season-http';
import { getHajjSeason, updateHajjSeason } from '@/lib/services/hajj-seasons/hajj-season-service';

import type { NextRequest } from 'next/server';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const translate = await getRequestTranslator('hajj');
  try {
    const { id } = await params;
    return hajjJson({ season: await getHajjSeason({ ...hajjCallerOf(request), seasonId: id }) });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, translate);
  }
}

// Deleting also removes the documents of every registration from storage.
export const maxDuration = 60;

// The whole form is sent; a key the form does not know is rejected by the schema.
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const translate = await getRequestTranslator('hajj');
  try {
    const { id } = await params;
    const season = await updateHajjSeason({
      ...hajjCallerOf(request),
      seasonId: id,
      input: await readJsonBody(request),
      translate: seasonValidationTranslator(translate),
    });
    return hajjJson({ season });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, translate);
  }
}

/** Card #764: a season that is not published, with everything in it. It cannot be undone. */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const { id } = await params;
    await deleteHajjSeason({ ...hajjCallerOf(request), seasonId: id });
    return hajjJson({ deleted: true });
  } catch (error: unknown) {
    return hajjSeasonErrorResponse(error, await getRequestTranslator('hajj'));
  }
}
