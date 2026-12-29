import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getRequestTranslator } from '@/lib/i18n/server/translator';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deleteGuide,
  GuideIsLeadGuideError,
  GuideNotFoundError,
} from '@/lib/services/guide/guide-manage-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

const HTTP_CONFLICT = 409;

async function assertGuideOrgAccess(id: string): Promise<void> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', id)
    .maybeSingle();

  if (!data || !data.organization_id) {
    throw new GuideNotFoundError(id);
  }
  await assertOrgMembership(data.organization_id);
}

async function handleDelete(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: await serverMessage('required.guideId') }, { status: 400 });
    }

    await assertGuideOrgAccess(id);
    await deleteGuide(id);

    return NextResponse.json({
      success: true,
      message: await serverMessage('messages.guideDeleted'),
    });
  } catch (error) {
    if (error instanceof GuideNotFoundError) {
      return apiError(await serverMessage('errors.resourceNotFound'), 404, {
        error: error,
        context: 'guides-delete',
      });
    }
    if (error instanceof GuideIsLeadGuideError) {
      const translate = await getRequestTranslator('trips.guides.serverMessages');
      return NextResponse.json(
        { code: 'GUIDE_IS_LEAD_GUIDE', error: error.publicMessageIn(translate) },
        { status: HTTP_CONFLICT },
      );
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'guides-delete',
    });
  }
}

export const DELETE = withFailedRequestLog('/api/guides/[id]', handleDelete);
