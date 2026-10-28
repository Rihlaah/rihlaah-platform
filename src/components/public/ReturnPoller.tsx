'use client';

import { useEffect, useState } from 'react';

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
  return (
    <div className="flex justify-center py-4" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-gray-800" />
      <span className="sr-only">Status wordt gecontroleerd</span>
    </div>
  );
}

function NoConfirmationYet({
  fallbackUrl,
  fallbackLabel = 'Bekijk de status van uw boeking',
  contact,
}: ReturnPollerProps) {
  return (
    <div className="space-y-4 text-gray-700" role="status" aria-live="polite">
      <p className="font-bold">Nog geen bevestiging ontvangen</p>
      <a href={fallbackUrl} className="underline">
        {fallbackLabel}
      </a>
      {contact && (contact.email || contact.phone) && <ContactLine contact={contact} />}
    </div>
  );
}

function ContactLine({ contact }: { contact: ReturnPollerContact }) {
  return (
    <p className="text-gray-600">
      Vragen? Neem contact op met uw reisorganisatie
      {contact.email && (
        <>
          {' '}
          via{' '}
          <a href={`mailto:${contact.email}`} className="underline">
            {contact.email}
          </a>
        </>
      )}
      {contact.phone && (
        <>
          {contact.email ? ' of ' : ' via '}
          <a href={`tel:${contact.phone}`} className="underline">
            {contact.phone}
          </a>
        </>
      )}
      .
    </p>
  );
}
