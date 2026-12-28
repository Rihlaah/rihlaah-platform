import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { getInvoiceData } from '@/lib/services/organizer/organizer-invoice-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

async function mapServiceError(error: unknown, context: string): Promise<NextResponse> {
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
    console.error(`[${context}] database error:`, error);
    return apiError(await serverMessage('errors.internal'), 500, { error, context });
  }
  console.error(`[${context}] unexpected error:`, error);
  return apiError(await serverMessage('errors.internal'), 500, { error, context });
}

async function handleGet(req: NextRequest, { params }: { params: Promise<{ bookingId: string }> }) {
  try {
    const { bookingId } = await params;
    const { searchParams } = new URL(req.url);

    const result = await getInvoiceData({
      bookingId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
      invoiceId: searchParams.get('invoice_id'),
    });

    return NextResponse.json(result);
  } catch (error: unknown) {
    return mapServiceError(error, 'organizer-invoice-get');
  }
}

export const GET = withFailedRequestLog('/api/organizer/bookings/[bookingId]/invoice', handleGet);
