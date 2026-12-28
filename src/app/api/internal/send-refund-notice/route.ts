import { NextResponse } from 'next/server';

import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { parseRefundNoticeInput } from '@/lib/services/booking/amendment-mail-input';
import { sendRefundNoticeEmail } from '@/lib/services/booking/refund-notice-service';
import {
  mapInternalError,
  readAuthorizedJsonBody,
} from '@/lib/services/internal/internal-route-errors';

import type { NextRequest } from 'next/server';

const HTTP_INTERNAL_SERVER_ERROR = 500;
const CONTEXT = 'send-refund-notice';

function reportIfServerError(response: NextResponse, bookingId: string | undefined): NextResponse {
  if (response.status >= HTTP_INTERNAL_SERVER_ERROR) {
    void sendAlert({
      severity: 'P2',
      eventKey: 'api.internal.send-refund-notice.unhandled',
      title: 'Unhandled error sending the refund notice email',
      bookingId,
      context: { status: response.status },
    });
  }
  return response;
}

// Called by the backend once a refund is started (amendment wizard or the
// standalone "Terugbetalen" flow).
async function handlePost(request: NextRequest) {
  let bookingId: string | undefined;
  try {
    const input = parseRefundNoticeInput(await readAuthorizedJsonBody(request));
    ({ bookingId } = input);
    const result = await sendRefundNoticeEmail(input);
    return NextResponse.json({ success: true, message: result.message });
  } catch (error: unknown) {
    return reportIfServerError(mapInternalError(error, CONTEXT), bookingId);
  }
}

export const POST = withFailedRequestLog('/api/internal/send-refund-notice', handlePost);
