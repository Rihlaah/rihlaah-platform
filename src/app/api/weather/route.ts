import { NextResponse } from 'next/server';

import { serverMessage } from '@/lib/i18n/server/server-messages';
import { fetchWeatherAndHijriData } from '@/lib/services/weather/weather-service';

export async function GET() {
  try {
    const data = await fetchWeatherAndHijriData();

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json(
      { success: false, error: await serverMessage('errors.fetchFailed') },
      { status: 500 },
    );
  }
}
