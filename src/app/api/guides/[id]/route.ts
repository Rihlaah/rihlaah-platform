import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { deleteGuide, GuideNotFoundError } from '@/lib/services/guide/guide-manage-service';

import type { NextRequest } from 'next/server';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Guide ID is required' }, { status: 400 });
    }

    await deleteGuide(id);

    return NextResponse.json({
      success: true,
      message: 'Guide deleted successfully',
    });
  } catch (error) {
    if (error instanceof GuideNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'guides-delete' });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'guides-delete' });
  }
}
