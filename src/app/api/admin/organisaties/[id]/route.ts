import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { rateLimit } from '@/lib/helpers/rate-limit';
import {
  deleteOrganization,
  OrganizationNotFoundError,
} from '@/lib/services/organization/organization-manage-service';

import type { NextRequest } from 'next/server';

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

// Lives under /api/admin/* so middleware gates it to active admins (see
// src/middleware.ts). Deleting the organization row cascades to its children
// via ON DELETE CASCADE foreign keys.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success: allowed } = rateLimit(
      `admin-organisaties-delete:${ip}`,
      RATE_LIMIT_MAX,
      RATE_LIMIT_WINDOW_MS,
    );
    if (!allowed) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organization ID is required' }, { status: 400 });
    }

    await deleteOrganization(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof OrganizationNotFoundError) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'admin-organisaties-delete' });
  }
}
