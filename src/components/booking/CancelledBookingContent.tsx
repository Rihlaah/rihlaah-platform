interface CancelledBookingContentProps {
  organizationEmail: string;
  organizationPhone: string;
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
        Uw betaling is ontvangen, maar deze boeking was al geannuleerd. De reisorganisatie neemt
        contact met u op over de terugbetaling.
      </p>
      <p className="text-gray-600">
        Voor vragen kunt u ons mailen op{' '}
        <a href={`mailto:${organizationEmail}`} className="underline">
          {organizationEmail}
        </a>{' '}
        of bellen op{' '}
        <a href={`tel:${organizationPhone}`} className="underline">
          {organizationPhone}
        </a>
      </p>
    </div>
  );
}
