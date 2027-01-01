'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import StandardModal from '@/components/modals/StandardModal';
import { useConvertGuideToCompanion } from '@/hooks/queries/useGuides';

import type { GuideTravel } from '@/lib/types';

const ROOM_TYPES = ['1-persoons', '2-persoons', '3-persoons', '4-persoons'] as const;
const UPCOMING_STATUSES: ReadonlySet<string> = new Set(['planned', 'on_trip']);

interface MakeCompanionModalProps {
  guide: { id: string; first_name: string; last_name: string };
  travels: GuideTravel[];
  onClose: () => void;
  /** Gets the id of the new pilgrim. */
  onConverted: (pilgrimId: string) => void;
}

function UpcomingTrips({ trips, name }: { trips: GuideTravel[]; name: string }) {
  const translate = useTranslations('trips.guides.detail.companionModal');
  if (trips.length === 0) {
    return <p data-ph-mask>{translate('noTrips', { name })}</p>;
  }
  return (
    <div>
      <p>{translate('trips')}</p>
      <ul className="list-disc ps-6">
        {trips.map((trip) => (
          <li key={trip.id}>{trip.travel_name}</li>
        ))}
      </ul>
    </div>
  );
}

function RoomTypeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const translate = useTranslations('trips.guides.detail.companionModal');
  return (
    <div>
      <label htmlFor="companion-room-type" className="mb-1 block text-sm font-medium text-gray-700">
        {translate('roomType')}
      </label>
      <select
        id="companion-room-type"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <option value="">{translate('roomTypePlaceholder')}</option>
        {ROOM_TYPES.map((roomType) => (
          <option key={roomType} value={roomType}>
            {roomType}
          </option>
        ))}
      </select>
    </div>
  );
}

function ModalButtons({ isPending, onCancel }: { isPending: boolean; onCancel: () => void }) {
  const translate = useTranslations('trips.guides.detail.companionModal');
  const common = useTranslations('common');
  return (
    <div className="flex flex-wrap justify-center gap-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={isPending}
        className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-6 py-3 font-medium text-yellow-600 transition-colors hover:bg-yellow-50 disabled:opacity-50"
      >
        {common('actions.cancel')}
      </button>
      <button
        type="submit"
        disabled={isPending}
        className="min-w-[140px] rounded-lg bg-yellow-400 px-6 py-3 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? common('status.busy') : translate('confirm')}
      </button>
    </div>
  );
}

/** Card #869: explains what changes when a guide becomes a travel companion, and does it. */
export default function MakeCompanionModal({
  guide,
  travels,
  onClose,
  onConverted,
}: MakeCompanionModalProps) {
  const translate = useTranslations('trips.guides.detail.companionModal');
  const [roomType, setRoomType] = useState('');
  const conversion = useConvertGuideToCompanion();
  const name = `${guide.first_name} ${guide.last_name}`;
  const trips = travels.filter((travel) => UPCOMING_STATUSES.has(travel.travel_status));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    conversion.mutate(
      { guideId: guide.id, roomType: trips.length > 0 ? roomType : null },
      { onSuccess: onConverted },
    );
  };

  return (
    <StandardModal
      isOpen
      title={translate('title', { name })}
      onClose={onClose}
      showCloseButton={false}
    >
      <form onSubmit={submit} className="space-y-4 text-gray-800">
        <p data-ph-mask>{translate('intro', { name })}</p>
        <UpcomingTrips trips={trips} name={name} />
        {trips.length > 0 && <RoomTypeField value={roomType} onChange={setRoomType} />}
        <p data-ph-mask>{translate('access', { name })}</p>
        {conversion.isError && (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-700">
            {conversion.error.message || translate('failed')}
          </p>
        )}
        <ModalButtons isPending={conversion.isPending} onCancel={onClose} />
      </form>
    </StandardModal>
  );
}
