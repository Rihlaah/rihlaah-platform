'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { pollPaymentStatus } from '@/lib/services/payment/payment-status-poller';

// Keeps asking payment-status after a return while the payment is still being
// processed (card #309), then moves the customer on. The target URLs are
// computed server-side; this component only follows them.

interface ReturnPollerContact {
  email: string | null;
  phone: string | null;
}

export interface ReturnPollerProps {
  paymentId?: string;
  bookingId: string;
  paidUrl: string;
  failedUrl: string;
  fallbackUrl: string;
  // When set, a payment still unconfirmed after the last attempt is treated as
  // failed and the customer moves on to this URL (card #445).
  exhaustedUrl?: string;
  fallbackLabel?: string;
  contact?: ReturnPollerContact;
}

export default function ReturnPoller(props: ReturnPollerProps) {
  const { paymentId, bookingId, paidUrl, failedUrl, exhaustedUrl } = props;
  const [exhausted, setExhausted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const query = paymentId ? { paymentId } : { bookingId };
    void pollPaymentStatus({ query, isCancelled: () => cancelled }).then((outcome) => {
      if (outcome === 'paid') {
        window.location.replace(paidUrl);
      } else if (outcome === 'failed') {
        window.location.replace(failedUrl);
      } else if (outcome === 'exhausted' && exhaustedUrl) {
        window.location.replace(exhaustedUrl);
      } else if (outcome === 'exhausted') {
        setExhausted(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [paymentId, bookingId, paidUrl, failedUrl, exhaustedUrl]);

  if (!exhausted) {
    return <PollingIndicator />;
  }
  return <NoConfirmationYet {...props} />;
}

function PollingIndicator() {
  const translate = useTranslations('public.returnPoller');
  return (
    <div className="flex justify-center py-4" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-gray-800" />
      <span className="sr-only">{translate('checking')}</span>
    </div>
  );
}

function NoConfirmationYet({ fallbackUrl, fallbackLabel, contact }: ReturnPollerProps) {
  const translate = useTranslations('public.returnPoller');
  return (
    <div className="space-y-4 text-gray-700" role="status" aria-live="polite">
      <p className="font-bold">{translate('noConfirmation')}</p>
      <a href={fallbackUrl} className="underline">
        {fallbackLabel ?? translate('viewBookingStatus')}
      </a>
      {contact && (contact.email || contact.phone) && <ContactLine contact={contact} />}
    </div>
  );
}

function contactMessageKey(contact: ReturnPollerContact): string {
  if (contact.email && contact.phone) {
    return 'questionsEmailAndPhone';
  }
  return contact.email ? 'questionsEmail' : 'questionsPhone';
}

function ContactLine({ contact }: { contact: ReturnPollerContact }) {
  const translate = useTranslations('public.returnPoller');
  return (
    <p className="text-gray-600">
      {translate.rich(contactMessageKey(contact), {
        emailLink: (email) => (
          <a href={`mailto:${contact.email}`} dir="ltr" className="underline">
            {email}
          </a>
        ),
        phoneLink: (phone) => (
          <a href={`tel:${contact.phone}`} dir="ltr" className="underline">
            {phone}
          </a>
        ),
        email: contact.email ?? '',
        phone: contact.phone ?? '',
      })}
    </p>
  );
}
