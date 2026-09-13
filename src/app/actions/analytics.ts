'use server';

import { sendAlert } from '@/lib/monitoring/alert';
import { supabase } from '@/lib/supabase/client';

type AnalyticsEventType =
  | 'view_page'
  | 'interaction_start'
  | 'interaction_persons'
  | 'interaction_rooms'
  | 'interaction_extras'
  | 'interaction_payment_schedule'
  | 'step_1_completed'
  | 'interaction_details_form'
  | 'interaction_payment_method'
  | 'step2_details'
  | 'purchase_attempt'
  | 'purchase_completed'
  | 'drop_off';

interface LogAnalyticsEventInput {
  tripId: string;
  sessionId: string;
  eventType: AnalyticsEventType;
  deviceType: 'mobile' | 'desktop' | 'tablet';
  metadata?: Record<string, unknown> | null;
}

export async function logAnalyticsEvent(input: LogAnalyticsEventInput) {
  try {
    const { error } = await supabase.from('booking_analytics_events').insert({
      trip_id: input.tripId,
      session_id: input.sessionId,
      event_type: input.eventType,
      device_type: input.deviceType,
      metadata: input.metadata || null,
    });

    if (error) {
      void sendAlert({
        severity: 'P3',
        eventKey: 'actions.log-analytics-event.unhandled',
        title: 'Unhandled error logging a booking analytics event',
        tripId: input.tripId,
        context: { reason: 'db_error' },
      });
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.log-analytics-event.unhandled',
      title: 'Unhandled error logging a booking analytics event',
      tripId: input.tripId,
      context: { reason: 'exception' },
    });
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
}
