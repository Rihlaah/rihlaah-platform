import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadGuidePhoto } from '@/lib/services/upload/upload-guide-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveGuideOrganizationId(guideId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', guideId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.uploadFailed);
    }
    const file = formData.get('file') as File;
    const guideId = formData.get('guideId') as string;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!guideId) {
      return NextResponse.json({ error: texts.guideIdRequired }, { status: 400 });
    }

    const organizationId = await resolveGuideOrganizationId(guideId);
    if (!organizationId) {
      return NextResponse.json({ error: texts.guideNotFound }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const result = await uploadGuidePhoto({ guideId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(texts.uploadFailed, 500, {
      error: error,
      context: 'profile-photo',
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/profile-photo', handlePost);
