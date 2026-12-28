import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  getOrganizationById,
  OrganizationNotFoundError,
} from '@/lib/services/organization/organization-manage-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type { NextRequest } from 'next/server';

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: await serverMessage('required.organizationId') },
        { status: 400 },
      );
    }

    await assertOrgMembership(id);

    const organization = await getOrganizationById(id);

    return NextResponse.json(organization);
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    if (error instanceof OrganizationNotFoundError) {
      return NextResponse.json(
        { error: await serverMessage('errors.organizationNotFound') },
        { status: 404 },
      );
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'organizations/[id]',
    });
  }
}

export const GET = withFailedRequestLog('/api/organisaties/[id]', handleGet);
