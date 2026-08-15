import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadPilgrimDocument } from '@/lib/services/upload/upload-pilgrim-service';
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

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const pilgrimId = formData.get('pilgrimId') as string;
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!pilgrimId) {
      return NextResponse.json({ error: 'Pilgrim ID is vereist' }, { status: 400 });
    }

    if (!documentName) {
      return NextResponse.json({ error: 'Document naam is vereist' }, { status: 400 });
    }

    const organizationId = await resolvePilgrimOrganizationId(pilgrimId);
    if (!organizationId) {
      return NextResponse.json({ error: 'Pelgrim niet gevonden' }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const { result, document } = await uploadPilgrimDocument({
      pilgrimId,
      documentName,
      documentType,
      file,
    });

    if (!document) {
      return NextResponse.json({ error: 'Document opslaan is mislukt' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError('Er is een fout opgetreden bij het uploaden van het document', 500, {
      error,
      context: 'pilgrim-document',
    });
  }
}
