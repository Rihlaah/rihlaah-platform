import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  CompletionRpcError,
  CompletionTokenError,
  processCompletion,
} from '@/lib/services/booking/completion-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token, pilgrims } = body;

    if (!token) {
      return apiError('Token is required', 400);
    }

    if (!pilgrims || !Array.isArray(pilgrims) || pilgrims.length === 0) {
      return apiError('Pilgrims array is required and must not be empty', 400);
    }

    const result = await processCompletion({ token, pilgrims });

    return NextResponse.json({
      ok: true,
      message: 'Booking completed successfully',
      booking_id: result.bookingId,
      booking_number: result.bookingNumber,
      pilgrims_processed: result.pilgrimsProcessed,
      version: result.version,
    });
  } catch (error) {
    if (error instanceof CompletionTokenError) {
      return apiError(error.message, error.statusCode);
    }
    if (error instanceof CompletionRpcError) {
      return apiError(error.message, error.statusCode);
    }
    return apiError(API_ERRORS.INTERNAL, 500, error, 'process-completion');
  }
}
