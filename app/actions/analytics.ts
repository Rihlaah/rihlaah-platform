'use server';

import { logAnalyticsEvent as logEvent } from '@/app/actions/analytics';

export async function logAnalyticsEvent(input: Parameters<typeof logEvent>[0]) {
  return logEvent(input);
}
