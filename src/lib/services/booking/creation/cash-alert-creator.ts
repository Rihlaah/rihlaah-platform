import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface CashAlertParams {
  organizationId: string;
  tripId: string;
  bookingId: string;
  bookingNumber: string;
}

export async function createCashBookingAlert(params: CashAlertParams): Promise<void> {
  try {
    await raiseOrgAlert(getSupabaseAdmin(), {
      organizationId: params.organizationId,
      tripId: params.tripId,
      bookingId: params.bookingId,
      category: 'financial',
      urgency: 'medium',
      title: 'Contante boeking verificatie',
      message: `Nieuwe boeking #${params.bookingNumber} geplaatst met 'Contant betalen'. Verifieer betaling.`,
      actionLink: `/dashboard/organisator/boekingen/${params.bookingId}`,
    });
  } catch {
    // intentionally ignored
  }
}
