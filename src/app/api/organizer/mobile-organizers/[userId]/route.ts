import { NextResponse } from 'next/server';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertActiveOrganizer } from '@/lib/services/mobile-organizer/access';
import {
  removeMobileOrganizer,
  setMobileOrganizerStatus,
} from '@/lib/services/mobile-organizer/manage-service';
import {
  invalidRequestResponse,
  mobileOrganizerErrorResponse,
} from '@/lib/services/mobile-organizer/responses';
import { isUuid } from '@/lib/utils/uuid';
import { mobileOrganizerStatusSchema } from '@/lib/validations/account.schema';

import type { NextRequest } from 'next/server';

type RouteContext = { params: Promise<{ userId: string }> };

async function handlePatch(request: NextRequest, { params }: RouteContext) {
  try {
    const { userId } = await params;
    const body: unknown = await request.json().catch(() => null);
    const validation = await validateBodyInRequestLanguage(mobileOrganizerStatusSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    if (!isUuid(userId)) {
      return await invalidRequestResponse();
    }
    await assertActiveOrganizer(validation.data.organization_id);
    await setMobileOrganizerStatus(userId, validation.data);
    return NextResponse.json({ success: true });
  } catch (error) {
    return mobileOrganizerErrorResponse(error, 'mobile-organizers-status');
  }
}

async function handleDelete(request: NextRequest, { params }: RouteContext) {
  try {
    const { userId } = await params;
    const organizationId = request.nextUrl.searchParams.get('organization_id');
    if (!organizationId || !isUuid(organizationId) || !isUuid(userId)) {
      return await invalidRequestResponse();
    }
    await assertActiveOrganizer(organizationId);
    await removeMobileOrganizer(userId, organizationId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return mobileOrganizerErrorResponse(error, 'mobile-organizers-remove');
  }
}

export const PATCH = withFailedRequestLog('/api/organizer/mobile-organizers/[userId]', handlePatch);
export const DELETE = withFailedRequestLog(
  '/api/organizer/mobile-organizers/[userId]',
  handleDelete,
);
