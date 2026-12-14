import { useTranslations } from 'next-intl';

// The payment-method block's message when the organization offers no method
// the pilgrim can pay with (G28 U-10). Each template passes its own styling.
export default function OnlinePaymentUnavailableNotice({ className }: { className?: string }) {
  const translate = useTranslations('bookings.apiErrors');
  return (
    <p role="status" className={className ?? 'text-base text-gray-700'}>
      {translate('PAYMENT_PROVIDER_NOT_CONNECTED')}
    </p>
  );
}
