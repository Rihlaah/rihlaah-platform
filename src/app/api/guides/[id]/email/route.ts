import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  getGuideOrganizationId,
  GuideLoginEmailError,
  updateGuideLoginEmail,
} from '@/lib/services/guide/guide-login-email-service';
import { GuideNotFoundError } from '@/lib/services/guide/guide-manage-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { emailSchema } from '@/lib/validations/common.schema';

import type { NextRequest } from 'next/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await req.json()) as { email?: unknown };
    const parsed = emailSchema.safeParse(body.email);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Ongeldig e-mailadres' }, { status: 400 });
    }

    await assertOrgMembership(await getGuideOrganizationId(id));
    await updateGuideLoginEmail(id, parsed.data);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof GuideNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error, context: 'guides-email' });
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    if (error instanceof GuideLoginEmailError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'guides-email' });
  }
}
