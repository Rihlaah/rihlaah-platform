import Image from 'next/image';
import { useTranslations } from 'next-intl';

// Card #787: accommodation images are managed centrally in the admin dashboard.
// Organizers see the same standard hotel picture (the app's bundled one) on every
// accommodation of a trip, read-only.
const STANDARD_HOTEL_IMAGE_SRC = '/images/accommodation-default.jpg';

export default function HotelStandardImage() {
  const translate = useTranslations('trips.detail.accommodation');
  return (
    <Image
      src={STANDARD_HOTEL_IMAGE_SRC}
      alt={translate('imageAlt')}
      width={349}
      height={225}
      className="mt-6 h-auto w-full max-w-[349px] rounded border border-gray-200 object-cover"
    />
  );
}
