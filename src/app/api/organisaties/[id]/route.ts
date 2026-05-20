import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  getOrganizationById,
  OrganizationNotFoundError,
} from '@/lib/services/organization/organization-manage-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organization ID is required' }, { status: 400 });
    }

    const organization = await getOrganizationById(id);

    return NextResponse.json(organization);
  } catch (error) {
    if (error instanceof OrganizationNotFoundError) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organizations/[id]' });
  }
}
