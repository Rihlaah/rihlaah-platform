import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface CashAlertParams {
  organisationId: string;
  tripId: string;
  bookingId: string;
  bookingNumber: string;
}

export async function createCashBookingAlert(params: CashAlertParams): Promise<void> {
  try {
    await getSupabaseAdmin()
      .from('org_alerts')
      .insert({
        organisatie_id: params.organisationId,
        trip_id: params.tripId,
        booking_id: params.bookingId,
        category: 'financieel',
        urgency: 'middel',
        title: 'Contante boeking verificatie',
        message: `Nieuwe boeking #${params.bookingNumber} geplaatst met 'Contant betalen'. Verifieer betaling.`,
        action_link: `/dashboard/organisator/boekingen/${params.bookingId}`,
        is_resolved: false,
      });
  } catch (error) {
    console.error('[booking/create] Failed to create alert for cash booking:', error);
  }
}
