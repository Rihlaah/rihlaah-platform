import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadPilgrimPhoto } from '@/lib/services/upload/upload-pilgrim-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolvePilgrimOrganizationId(pilgrimId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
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
    const pilgrimId = formData.get('pilgrimId') as string;
    const skipCleanup = formData.get('skipCleanup') === 'true';

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!pilgrimId) {
      return NextResponse.json({ error: texts.pilgrimIdRequired }, { status: 400 });
    }

    const organizationId = await resolvePilgrimOrganizationId(pilgrimId);
    if (!organizationId) {
      return NextResponse.json({ error: texts.pilgrimNotFound }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const result = await uploadPilgrimPhoto({ pilgrimId, file, skipCleanup });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(texts.uploadFailed, 500, {
      error: error,
      context: 'pilgrim-photo',
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/pilgrim-photo', handlePost);
