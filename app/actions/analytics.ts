'use server'

import { supabase } from '@/lib/supabaseClient'

export interface LogAnalyticsEventInput {
  tripId: string
  sessionId: string
  eventType: 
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
    | 'drop_off'
  deviceType: 'mobile' | 'desktop' | 'tablet'
  metadata?: Record<string, any> | null
}

/**
 * Server action to log booking analytics events
 * This can be called from client components without exposing database credentials
 */
export async function logAnalyticsEvent(input: LogAnalyticsEventInput) {
  try {
    const { error } = await supabase
      .from('booking_analytics_events')
      .insert({
        trip_id: input.tripId,
        session_id: input.sessionId,
        event_type: input.eventType,
        device_type: input.deviceType,
        metadata: input.metadata || null,
      })

    if (error) {
      console.error('Error logging analytics event:', error)
      // Don't throw error to prevent breaking user experience
      return { success: false, error: error.message }
    }

    return { success: true }
  } catch (error: any) {
    console.error('Unexpected error in logAnalyticsEvent:', error)
    return { success: false, error: error.message || 'Unknown error' }
  }
}
