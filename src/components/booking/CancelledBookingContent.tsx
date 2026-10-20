import ContactMethods from '@/components/booking/ContactMethods';

interface CancelledBookingContentProps {
  organizationEmail: string | null;
  organizationPhone: string | null;
  secondaryColor: string;
}

export default function CancelledBookingContent({
  organizationEmail,
  organizationPhone,
  secondaryColor,
}: CancelledBookingContentProps) {
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">Deze boeking is geannuleerd</h1>
      <p className="mb-8 text-gray-600">
        Heeft u voor deze boeking betaald? Dan neemt de reisorganisatie contact met u op over de
        terugbetaling.
      </p>
      {(organizationEmail || organizationPhone) && (
        <p className="text-gray-600">
          Voor vragen kunt u ons{' '}
          <ContactMethods email={organizationEmail} phone={organizationPhone} />
        </p>
      )}
    </div>
  );
}
