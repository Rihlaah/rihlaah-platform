import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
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

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const guideId = formData.get('guideId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!guideId) {
      return NextResponse.json({ error: 'Guide ID is vereist' }, { status: 400 });
    }

    const organizationId = await resolveGuideOrganizationId(guideId);
    if (!organizationId) {
      return NextResponse.json({ error: 'Gids niet gevonden' }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const result = await uploadGuidePhoto({ guideId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'profile-photo',
    });
  }
}
