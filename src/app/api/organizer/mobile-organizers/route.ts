import { NextResponse } from 'next/server';

import { refuseWhenAccountCreationLimited } from '@/lib/helpers/account-creation-limit';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertActiveOrganizer } from '@/lib/services/mobile-organizer/access';
import { addMobileOrganizer } from '@/lib/services/mobile-organizer/add-service';
import { listMobileOrganizers } from '@/lib/services/mobile-organizer/manage-service';
import {
  invalidRequestResponse,
  mobileOrganizerErrorResponse,
} from '@/lib/services/mobile-organizer/responses';
import { isUuid } from '@/lib/utils/uuid';
import { addMobileOrganizerSchema } from '@/lib/validations/account.schema';

import type { NextRequest } from 'next/server';

// Card #817: the mobile organizers of a company. Only its active organizers may
// read or change them, and the role is fixed here, never taken from the request.

async function handleGet(request: NextRequest) {
  try {
    const organizationId = request.nextUrl.searchParams.get('organization_id');
    if (!organizationId || !isUuid(organizationId)) {
      return await invalidRequestResponse();
    }
    await assertActiveOrganizer(organizationId);
    return NextResponse.json({ organizers: await listMobileOrganizers(organizationId) });
  } catch (error) {
    return mobileOrganizerErrorResponse(error, 'mobile-organizers-list');
  }
}

async function handlePost(request: NextRequest) {
  try {
    const body: unknown = await request.json().catch(() => null);
    const validation = await validateBodyInRequestLanguage(addMobileOrganizerSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const actor = await assertActiveOrganizer(validation.data.organization_id);
    const rateLimited = await refuseWhenAccountCreationLimited(request);
    if (rateLimited) {
      return rateLimited;
    }
    const added = await addMobileOrganizer(validation.data, actor);
    return NextResponse.json({ success: true, ...added });
  } catch (error) {
    return mobileOrganizerErrorResponse(error, 'mobile-organizers-add');
  }
}

export const GET = withFailedRequestLog('/api/organizer/mobile-organizers', handleGet);
export const POST = withFailedRequestLog('/api/organizer/mobile-organizers', handlePost);
