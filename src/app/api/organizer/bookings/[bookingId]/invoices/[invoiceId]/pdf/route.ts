import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { InvoicePdfDataError } from '@/lib/services/invoice/invoice-pdf-model';
import { getOrganizerInvoicePdf } from '@/lib/services/organizer/organizer-invoice-pdf-service';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from '@/lib/services/organizer/organizer-service-errors';

import type { NextRequest } from 'next/server';

const CONTEXT = 'organizer-invoice-pdf';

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
  if (error instanceof OrganizerNotFoundError || error instanceof InvoicePdfDataError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  console.error(`[${CONTEXT}] unexpected error:`, error);
  return apiError(await serverMessage('errors.internal'), 500, { error, context: CONTEXT });
}

/**
 * Card #650: the server-rendered invoice / credit note PDF — the same file the
 * invoice mails attach — for the "PDF downloaden" and "Printen" buttons.
 */
async function handleGet(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string; invoiceId: string }> },
) {
  try {
    const { bookingId, invoiceId } = await params;
    const { buffer, filename } = await getOrganizerInvoicePdf({
      bookingId,
      invoiceId,
      authHeader: req.headers.get('authorization'),
      organizationId: req.headers.get('x-organization-id'),
    });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error: unknown) {
    return mapServiceError(error);
  }
}

export const GET = withFailedRequestLog(
  '/api/organizer/bookings/[bookingId]/invoices/[invoiceId]/pdf',
  handleGet,
);
