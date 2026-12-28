import { NextResponse } from 'next/server';

import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { parseAmendmentMailInput } from '@/lib/services/booking/amendment-mail-input';
import { sendBookingAmendmentEmail } from '@/lib/services/booking/amendment-mail-service';
import { syncPartialRoomAlertsAfterAmendment } from '@/lib/services/booking/partial-room-alert-service';
import {
  mapInternalError,
  readAuthorizedJsonBody,
} from '@/lib/services/internal/internal-route-errors';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;
const CONTEXT = 'send-booking-amendment';

function reportIfServerError(response: NextResponse, bookingId: string | undefined): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P2',
      eventKey: 'api.internal.send-booking-amendment.unhandled',
      title: 'Unhandled error sending the booking amendment email',
      bookingId,
      context: { status: response.status },
    });
  }
  return response;
}

// Called by the booking-amend edge function after every applied amendment. The
// body only carries ids and the money facts the function created; everything
// else is read from booking_amendments (before/after snapshot, result).
async function handlePost(request: NextRequest) {
  let bookingId: string | undefined;
  try {
    const input = parseAmendmentMailInput(await readAuthorizedJsonBody(request));
    ({ bookingId } = input);
    // #650: an amendment can fill a partially filled room; close those notices
    // before the mail, so a mail failure never leaves them open. Never throws.
    await syncPartialRoomAlertsAfterAmendment(input.bookingId);
    const result = await sendBookingAmendmentEmail(input);
    return NextResponse.json({ success: true, message: result.message });
  } catch (error: unknown) {
    return reportIfServerError(mapInternalError(error, CONTEXT), bookingId);
  }
}

export const POST = withFailedRequestLog('/api/internal/send-booking-amendment', handlePost);
