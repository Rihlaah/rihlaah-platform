import { NextResponse } from 'next/server';

import {
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
  isDocumentTypeMissing,
} from '@/lib/documents/document-type-required';
import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { uploadGuideDocument } from '@/lib/services/upload/upload-guide-service';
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
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!guideId) {
      return NextResponse.json({ error: 'Guide ID is vereist' }, { status: 400 });
    }

    if (!documentName) {
      return NextResponse.json({ error: 'Document naam is vereist' }, { status: 400 });
    }

    const organizationId = await resolveGuideOrganizationId(guideId);
    if (!organizationId) {
      return NextResponse.json({ error: 'Gids niet gevonden' }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    if (isDocumentTypeMissing(documentType)) {
      return NextResponse.json({ error: DOCUMENT_TYPE_REQUIRED_MESSAGE }, { status: 400 });
    }

    const { result, document } = await uploadGuideDocument({
      guideId,
      documentName,
      documentType,
      file,
    });

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    return uploadErrorResponse(
      error,
      'Er is een fout opgetreden bij het uploaden van het document',
      'guide-document',
    );
  }
}
