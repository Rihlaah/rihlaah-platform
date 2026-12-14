import { useTranslations } from 'next-intl';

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
  const translate = useTranslations('public.notices.cancelled');
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">{translate('title')}</h1>
      <p className="mb-8 text-gray-600">{translate('refund')}</p>
      {(organizationEmail || organizationPhone) && (
        <p className="text-gray-600">
          {translate.rich('questions', {
            contact: () => <ContactMethods email={organizationEmail} phone={organizationPhone} />,
          })}
        </p>
      )}
    </div>
  );
}
