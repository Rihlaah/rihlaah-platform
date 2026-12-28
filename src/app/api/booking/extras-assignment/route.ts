import { NextResponse } from 'next/server';

import { z } from 'zod';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { saveBookingExtrasAssignments } from '@/lib/services/booking/booking-extras-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { NextRequest } from 'next/server';

const saveExtrasAssignmentSchema = z.object({
  token: z.string().min(1),
  extras: z
    .array(
      z.object({
        extra_code: z.string().min(1),
        assignments: z.array(
          z.object({
            booking_pilgrim_id: z.uuid(),
            quantity: z.number().int().positive(),
          }),
        ),
      }),
    )
    .min(1),
});

// Card #612: the main booker's completion token is the only credential; it is
// validated server-side and the RPCs run with the service-role client.
// Card #703: the refusals are in the language of the request (the profile page sends it).
async function handlePost(req: NextRequest) {
  const { mapError } = await getRequestBookingErrors();
  try {
    const validation = await validateBodyInRequestLanguage(
      saveExtrasAssignmentSchema,
      await req.json(),
    );
    if (!validation.success) {
      return validation.response;
    }
    await saveBookingExtrasAssignments(validation.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mapError(error, 'extras-assignment');
  }
}

export const POST = withFailedRequestLog('/api/booking/extras-assignment', handlePost);
