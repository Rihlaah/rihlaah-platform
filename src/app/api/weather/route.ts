import { NextResponse } from 'next/server';

import { fetchWeatherAndHijriData } from '@/lib/services/weather/weather-service';

export async function GET() {
  try {
    const data = await fetchWeatherAndHijriData();

    return NextResponse.json({ success: true, data });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to fetch data' }, { status: 500 });
  }
}
