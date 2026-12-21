import Image from 'next/image';
import { useTranslations } from 'next-intl';

// Card #787: accommodation images are managed centrally in the admin dashboard.
// Organizers see the hotel's image, read-only; a hotel without an image shows the
// standard picture (the app's bundled one).
const STANDARD_HOTEL_IMAGE_SRC = '/images/accommodation-default.jpg';

interface HotelStandardImageProps {
  imageUrl?: string | null;
}

export default function HotelStandardImage({ imageUrl }: HotelStandardImageProps) {
  const translate = useTranslations('trips.detail.accommodation');
  return (
    <Image
      src={imageUrl || STANDARD_HOTEL_IMAGE_SRC}
      alt={translate('imageAlt')}
      width={349}
      height={225}
      className="mt-6 h-auto w-full max-w-[349px] rounded border border-gray-200 object-cover"
    />
  );
}
