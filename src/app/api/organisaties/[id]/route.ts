import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  getOrganisatieById,
  OrganisationNotFoundError,
} from '@/lib/services/organisation/organisation-manage-service';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organisatie ID is required' }, { status: 400 });
    }

    const organisatie = await getOrganisatieById(id);

    return NextResponse.json(organisatie);
  } catch (error) {
    if (error instanceof OrganisationNotFoundError) {
      return NextResponse.json({ error: 'Organisatie not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organisaties/[id]' });
  }
}
