import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadOrganizationHeaderImage } from '@/lib/services/upload/upload-organization-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const organizationId = formData.get('organizationId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!organizationId) {
      return NextResponse.json({ error: 'Organization ID is vereist' }, { status: 400 });
    }

    await assertOrgMembership(organizationId);

    const result = await uploadOrganizationHeaderImage({ organizationId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error,
      context: 'organization-header-image',
    });
  }
}
