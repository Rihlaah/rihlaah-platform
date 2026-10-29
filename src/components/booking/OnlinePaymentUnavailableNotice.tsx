import { ONLINE_PAYMENT_UNAVAILABLE_MESSAGE } from '@/lib/utils/payment-method-options';

// The payment-method block's message when the organization offers no method
// the pilgrim can pay with (G28 U-10). Each template passes its own styling.
export default function OnlinePaymentUnavailableNotice({ className }: { className?: string }) {
  return (
    <p role="status" className={className ?? 'text-base text-gray-700'}>
      {ONLINE_PAYMENT_UNAVAILABLE_MESSAGE}
    </p>
  );
}
