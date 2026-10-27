import Link from 'next/link';

import ContactMethods from '@/components/booking/ContactMethods';

// The cancel page of a booking that is already paid (PLAT-244): Stripe's
// cancel URL can be opened after the payment went through in another tab.
// Never "Betaling niet gelukt" here.

interface AlreadyPaidContentProps {
  bookingUrl: string;
  organizationEmail: string | null;
  organizationPhone: string | null;
  secondaryColor: string;
  backgroundColor: string;
}

export default function AlreadyPaidContent(props: AlreadyPaidContentProps) {
  return (
    <div className="p-12 text-center" style={{ backgroundColor: props.secondaryColor }}>
      <h1 className="mb-4 text-2xl font-bold text-gray-800">Uw boeking is al betaald.</h1>
      <p className="mb-8 text-gray-700">U hoeft niets meer te doen.</p>
      {(props.organizationEmail || props.organizationPhone) && (
        <p className="mb-8 text-gray-600">
          Vragen? U kunt ons{' '}
          <ContactMethods email={props.organizationEmail} phone={props.organizationPhone} />.
        </p>
      )}
      <Link
        href={props.bookingUrl}
        className="block w-full rounded-xl border-2 border-gray-800 py-4 text-center text-lg font-bold transition hover:brightness-95"
        style={{ backgroundColor: props.backgroundColor, color: '#000000' }}
      >
        Naar uw boeking
      </Link>
    </div>
  );
}
