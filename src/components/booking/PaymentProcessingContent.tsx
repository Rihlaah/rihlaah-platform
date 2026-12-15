import { useTranslations } from 'next-intl';

import ReturnPoller from '@/components/public/ReturnPoller';

// Result page of an online booking whose payment is not confirmed yet
// (card #445): never claims payment, polls payment-status every 2 s for up
// to 30 s, then reloads as paid or moves on to the retry page.

interface PaymentProcessingContentProps {
  bookingId: string;
  paidUrl: string;
  retryUrl: string;
  organizationEmail: string | null;
  organizationPhone: string | null;
  secondaryColor: string;
}

export default function PaymentProcessingContent(props: PaymentProcessingContentProps) {
  const translate = useTranslations('public.notices.processing');
  return (
    <div className="p-12 text-center" style={{ backgroundColor: props.secondaryColor }}>
      <h1 className="mb-4 text-2xl font-bold text-gray-800">{translate('title')}</h1>
      <p className="mb-8 text-gray-700">{translate('body')}</p>
      <ReturnPoller
        bookingId={props.bookingId}
        paidUrl={props.paidUrl}
        failedUrl={props.retryUrl}
        fallbackUrl={props.retryUrl}
        exhaustedUrl={props.retryUrl}
        contact={{ email: props.organizationEmail, phone: props.organizationPhone }}
      />
    </div>
  );
}
