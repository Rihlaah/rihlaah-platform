import { NextResponse } from 'next/server';

import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { uploadOrganizationLogo } from '@/lib/services/upload/upload-organization-service';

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

    const result = await uploadOrganizationLogo({ organizationId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return uploadErrorResponse(
      error,
      'Er is een fout opgetreden bij het uploaden',
      'organization-logo',
    );
  }
}
