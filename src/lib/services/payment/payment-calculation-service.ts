import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface PaymentRecord {
  amount: number;
  stripe_status: string;
  payment_provider?: string;
}

interface PaymentSummary {
  totalPaid: number;
  outstandingBalance: number;
}

interface DepositInfo {
  depositAmount: number | undefined;
  outstandingAmount: number | undefined;
}

export async function fetchSuccessfulPayments(bookingId: string): Promise<PaymentRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('amount, stripe_status, payment_provider')
    .eq('booking_id', bookingId)
    .or(
      'stripe_status.in.(paid,succeeded),payment_provider.eq.cash,payment_provider.eq.contant,payment_provider.eq.imported',
    );

  if (error) {
    console.warn('[payment] Error fetching payments:', error);
    return [];
  }

  return (data || []) as PaymentRecord[];
}

export function calculatePaymentSummary(
  payments: PaymentRecord[],
  totalAmount: number,
): PaymentSummary {
  const totalPaid = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
  const outstandingBalance = Math.max(0, totalAmount - totalPaid);

  return { totalPaid, outstandingBalance };
}

export function resolveDepositInfo(params: {
  payments: PaymentRecord[];
  totalAmount: number;
  bookingDepositAmount: number | null;
  paymentMethod: string;
  isCashPayment: boolean;
}): DepositInfo {
  if (params.payments.length > 0) {
    const { outstandingBalance } = calculatePaymentSummary(params.payments, params.totalAmount);
    return {
      depositAmount: undefined,
      outstandingAmount: outstandingBalance > 0 ? outstandingBalance : undefined,
    };
  }

  const depositAmount = params.bookingDepositAmount ? Number(params.bookingDepositAmount) : 0;
  if (params.paymentMethod === 'deposit' && depositAmount && !params.isCashPayment) {
    return {
      depositAmount,
      outstandingAmount: params.totalAmount - depositAmount,
    };
  }

  return { depositAmount: undefined, outstandingAmount: undefined };
}

export async function fetchLatestPaymentLink(bookingId: string): Promise<string | undefined> {
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('payment_link')
    .eq('booking_id', bookingId)
    .not('payment_link', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.payment_link || undefined;
}
