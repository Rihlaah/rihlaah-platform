import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  deleteOrganizer,
  OrganizerHasRegisteredDataError,
  OrganizerNotFoundError,
} from '@/lib/services/organization/organizer-manage-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveOrganizerOrg(organizerId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id')
    .eq('id', organizerId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organizer ID is required' }, { status: 400 });
    }

    const organizationId = await resolveOrganizerOrg(id);
    if (!organizationId) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const message = await deleteOrganizer(id);

    return NextResponse.json({ success: true, message });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    if (error instanceof OrganizerNotFoundError) {
      return NextResponse.json({ error: 'Organizer not found' }, { status: 404 });
    }
    if (error instanceof OrganizerHasRegisteredDataError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'organizers-delete' });
  }
}
