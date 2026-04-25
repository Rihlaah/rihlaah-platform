import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateFlexibleCronAuth } from '@/lib/services/cron/cron-auth-guard';
import { runPilgrimStatusUpdater } from '@/lib/services/cron/pilgrim-status-updater';

import type { NextRequest } from 'next/server';

export async function GET(req: NextRequest) {
  const { authorized, reason } = validateFlexibleCronAuth(req);
  if (!authorized) {
    console.error(`[UpdatePilgrimStatus] Unauthorized: ${reason}`);
    return NextResponse.json({ error: API_ERRORS.UNAUTHORIZED }, { status: 401 });
  }

  try {
    const result = await runPilgrimStatusUpdater();
    return NextResponse.json(result);
  } catch (error: unknown) {
    return apiError(API_ERRORS.INTERNAL, 500, {
      error: error,
      context: 'cron-update-pilgrim-status',
    });
  }
}
