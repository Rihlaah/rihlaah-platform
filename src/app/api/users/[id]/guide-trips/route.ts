import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getGuideTripsForUser } from '@/lib/services/user/user-guide-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function fetchTargetUserOrg(userId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id')
    .eq('id', userId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const organizationId = await fetchTargetUserOrg(id);
    if (!organizationId) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { context: 'guide-trips' });
    }
    await assertOrgMembership(organizationId);

    const trips = await getGuideTripsForUser(id);

    return NextResponse.json({ trips }, { status: 200 });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'guide-trips' });
  }
}
