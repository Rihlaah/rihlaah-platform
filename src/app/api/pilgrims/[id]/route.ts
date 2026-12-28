import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deletePilgrim,
  PilgrimHasBookingError,
  PilgrimNotFoundError,
} from '@/lib/services/pilgrim/pilgrim-delete-service';
import { updatePilgrim } from '@/lib/services/pilgrim/pilgrim-update-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { updatePilgrimSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

async function assertPilgrimOrgAccess(id: string): Promise<void> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', id)
    .maybeSingle();

  if (!data) {
    throw new PilgrimNotFoundError(id);
  }
  await assertOrgMembership(data.organization_id);
}

const HTTP_CONFLICT = 409;

async function pilgrimErrorResponse(error: unknown, context: string): Promise<NextResponse> {
  if (error instanceof PilgrimHasBookingError) {
    return NextResponse.json(
      { error: await serverMessage('errors.pilgrimHasBooking') },
      { status: HTTP_CONFLICT },
    );
  }
  if (error instanceof PilgrimNotFoundError) {
    return apiError(await serverMessage('errors.resourceNotFound'), 404, { error, context });
  }
  if (error instanceof OrgAccessError) {
    return NextResponse.json({ error: error.publicMessage }, { status: error.status });
  }
  return apiError(await serverMessage('errors.internal'), 500, { error, context });
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let id: string | undefined;
  try {
    ({ id } = await params);
    await assertPilgrimOrgAccess(id);

    const body = await req.json();
    const validation = await validateBodyInRequestLanguage(updatePilgrimSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const updatedPilgrim = await updatePilgrim(id, validation.data);
    return NextResponse.json({ pilgrim: updatedPilgrim });
  } catch (error) {
    if (!(error instanceof PilgrimNotFoundError) && !(error instanceof OrgAccessError)) {
      void sendAlert({
        severity: 'P2',
        eventKey: 'api.pilgrims.update.unhandled',
        title: 'Unhandled error updating a pilgrim profile',
        context: { pilgrimId: id },
      });
    }
    return pilgrimErrorResponse(error, 'pilgrims-patch');
  }
}

async function handleDelete(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json(
        { error: await serverMessage('required.pilgrimId') },
        { status: 400 },
      );
    }

    await assertPilgrimOrgAccess(id);
    await deletePilgrim(id);

    return NextResponse.json({
      success: true,
      message: await serverMessage('messages.pilgrimDeleted'),
    });
  } catch (error) {
    return pilgrimErrorResponse(error, 'pilgrims-delete');
  }
}

export const PATCH = withFailedRequestLog('/api/pilgrims/[id]', handlePatch);
export const DELETE = withFailedRequestLog('/api/pilgrims/[id]', handleDelete);
