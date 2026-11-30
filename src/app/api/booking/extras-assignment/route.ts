import { NextResponse } from 'next/server';

import { z } from 'zod';

import { validateBody } from '@/lib/helpers/api-validation';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { saveBookingExtrasAssignments } from '@/lib/services/booking/booking-extras-service';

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
export async function POST(req: NextRequest) {
  try {
    const validation = validateBody(saveExtrasAssignmentSchema, await req.json());
    if (!validation.success) {
      return validation.response;
    }
    await saveBookingExtrasAssignments(validation.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return mapBookingErrorToResponse(error, 'extras-assignment');
  }
}
