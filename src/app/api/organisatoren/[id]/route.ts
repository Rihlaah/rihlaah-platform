import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  deleteOrganizer,
  OrganizerNotFoundError,
} from '@/lib/services/organization/organizer-manage-service';

import type { NextRequest } from 'next/server';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organizer ID is required' }, { status: 400 });
    }

    const message = await deleteOrganizer(id);

    return NextResponse.json({ success: true, message });
  } catch (error) {
    if (error instanceof OrganizerNotFoundError) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organizers-delete' });
  }
}
