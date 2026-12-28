import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { listInvoices } from '@/lib/services/organizer/organizer-invoice-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

async function mapServiceError(error: unknown): Promise<NextResponse> {
  if (error instanceof OrganizerValidationError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof OrganizerAuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof OrganizerForbiddenError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  if (error instanceof OrganizerNotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof OrganizerDatabaseError) {
    console.error('[organizer-invoices] database error:', error);
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'organizer-invoices',
    });
  }
  console.error('[organizer-invoices] unexpected error:', error);
  return apiError(await serverMessage('errors.internal'), 500, {
    error: error,
    context: 'organizer-invoices',
  });
}

async function handleGet(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  try {
    const { bookingId } = await params;

    const invoices = await listInvoices({
      bookingId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
    });

    return NextResponse.json({ invoices });
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}

export const GET = withFailedRequestLog('/api/organizer/bookings/[bookingId]/invoices', handleGet);
