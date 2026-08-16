import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { sendAlert } from '@/lib/monitoring/alert';
import { deletePilgrim, PilgrimNotFoundError } from '@/lib/services/pilgrim/pilgrim-delete-service';
import { updatePilgrim } from '@/lib/services/pilgrim/pilgrim-update-service';
import { updatePilgrimSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let id: string | undefined;
  try {
    ({ id } = await params);
    const body = await req.json();
    const validation = validateBody(updatePilgrimSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const updatedPilgrim = await updatePilgrim(id, validation.data);
    return NextResponse.json({ pilgrim: updatedPilgrim });
  } catch (error) {
    void sendAlert({
      severity: 'P2',
      eventKey: 'api.pilgrims.update.unhandled',
      title: 'Unhandled error updating a pilgrim profile',
      context: { pilgrimId: id },
    });
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'pilgrims-patch' });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Pilgrim ID is required' }, { status: 400 });
    }

    await deletePilgrim(id);

    return NextResponse.json({
      success: true,
      message: 'Pilgrim deleted successfully',
    });
  } catch (error) {
    if (error instanceof PilgrimNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'pilgrims-delete' });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'pilgrims-delete' });
  }
}
