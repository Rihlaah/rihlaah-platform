'use client';

import { useTranslations } from 'next-intl';

import StandardModal from '@/components/modals/StandardModal';

import type { HotelReferences } from '@/lib/repositories/upgrade-hotel-repository';

interface HotelInUseDialogProps {
  references: HotelReferences | null;
  onClose: () => void;
  onViewBookings: () => void;
}

function ReferenceList({ references }: { references: HotelReferences }) {
  const translate = useTranslations('trips.upgradeHotel.inUse');
  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>;
  const { extraNames, bookingNumbers, upgradeNames, hotelName } = references;
  const attached = upgradeNames.filter((name) => name !== hotelName);
  const nothing = extraNames.length + bookingNumbers.length + attached.length === 0;

  return (
    <ul className="my-2 list-disc ps-5">
      {extraNames.map((name) => (
        <li key={name}>{translate.rich('extra', { name, strong })}</li>
      ))}
      {bookingNumbers.length > 0 && (
        <li>
          {translate('bookings', {
            count: bookingNumbers.length,
            numbers: bookingNumbers.join(', '),
          })}
        </li>
      )}
      {attached.map((name) => (
        <li key={name}>{translate.rich('upgradeHotel', { name, strong })}</li>
      ))}
      {nothing && <li>{translate('other')}</li>}
    </ul>
  );
}

function Advice({ references }: { references: HotelReferences }) {
  const translate = useTranslations('trips.upgradeHotel.inUse');
  const { standardName, upgradeNames, bookingNumbers, extraNames } = references;
  const sentences = [
    bookingNumbers.length > 0 ? translate('bookingsAdvice') : null,
    bookingNumbers.length === 0 && extraNames.length > 0 ? translate('extraAdvice') : null,
    standardName
      ? translate('attached', { standard: standardName, upgrade: upgradeNames.join(', ') })
      : null,
  ];
  return <p>{sentences.filter(Boolean).join(' ')}</p>;
}

/** Why a hotel cannot be deleted (card #801). */
export default function HotelInUseDialog(props: HotelInUseDialogProps) {
  const { references, onClose, onViewBookings } = props;
  const translate = useTranslations('trips.upgradeHotel.inUse');
  if (!references) {
    return null;
  }
  return (
    <StandardModal
      isOpen
      title={translate('title', { hotel: references.hotelName })}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="lg"
      titleAlign="left"
    >
      <p>{translate('intro')}</p>
      <ReferenceList references={references} />
      <Advice references={references} />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {references.bookingNumbers.length > 0 && (
          <button
            type="button"
            onClick={onViewBookings}
            className="rounded border border-yellow-400 bg-white px-4 py-2 text-yellow-600 hover:bg-yellow-50"
          >
            {translate('viewBookings')}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded bg-yellow-400 px-4 py-2 text-gray-900 hover:bg-yellow-500"
        >
          {translate('close')}
        </button>
      </div>
    </StandardModal>
  );
}
