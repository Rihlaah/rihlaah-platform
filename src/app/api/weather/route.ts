import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { fetchWeatherAndHijriData } from '@/lib/services/weather/weather-service';

async function handleGet() {
  try {
    const data = await fetchWeatherAndHijriData();

    return NextResponse.json({ success: true, data });
  } catch (error) {
    noteRouteError(error);
    return NextResponse.json(
      { success: false, error: await serverMessage('errors.fetchFailed') },
      { status: 500 },
    );
  }
}

export const GET = withFailedRequestLog('/api/weather', handleGet);
