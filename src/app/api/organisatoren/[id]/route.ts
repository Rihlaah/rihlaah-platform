import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  deleteOrganisator,
  OrganisatorNotFoundError,
} from '@/lib/services/organisation/organisator-manage-service';

import type { NextRequest } from 'next/server';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organisator ID is required' }, { status: 400 });
    }

    const message = await deleteOrganisator(id);

    return NextResponse.json({ success: true, message });
  } catch (error) {
    if (error instanceof OrganisatorNotFoundError) {
      return NextResponse.json({ error: 'Organisator not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organisatoren-delete' });
  }
}
