import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  getInvoiceData,
  updateInvoiceNumber,
} from '@/lib/services/organizer/organizer-invoice-service';
import {
  OrganizerAuthError,
  OrganizerDatabaseError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

function mapServiceError(error: unknown, context: string): NextResponse {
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
    return apiError(API_ERRORS.INTERNAL, 500, { error, context });
  }
  console.error(`[${context}] unexpected error:`, error);
  return apiError(API_ERRORS.INTERNAL, 500, { error, context });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;
    const body = await req.json();

    const invoice = await updateInvoiceNumber({
      bookingId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
      invoiceNumber: body.invoice_number,
    });

    return NextResponse.json({ invoice });
  } catch (error: unknown) {
    return mapServiceError(error, 'organizer-invoice-patch');
  }
}
