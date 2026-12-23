import Image from 'next/image';
import { useTranslations } from 'next-intl';

// Card #787: accommodation images are managed centrally in the admin dashboard.
// Organizers see the hotel's image, read-only; a hotel without an image shows the
// standard picture (the app's bundled one).
// Card #792: whatever its size, the image is shown in the frame of the app's room
// card (104x80, centre crop, rounded), here at twice that size.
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
      width={208}
      height={160}
      className="aspect-[13/10] w-[208px] shrink-0 rounded-xl border border-gray-200 object-cover"
    />
  );
}
