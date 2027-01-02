'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Calendar, ShieldX, UserX } from 'lucide-react';

import StandardModal from '@/components/modals/StandardModal';
import { useConvertGuideToCompanion } from '@/hooks/queries/useGuides';

import type { GuideTravel } from '@/lib/types';
import type { ReactNode } from 'react';

const ROOM_TYPES = ['1-persoons', '2-persoons', '3-persoons', '4-persoons'] as const;
const UPCOMING_STATUSES: ReadonlySet<string> = new Set(['planned', 'on_trip']);

interface MakeCompanionModalProps {
  guide: { id: string; first_name: string; last_name: string; gender?: string | null };
  travels: GuideTravel[];
  onClose: () => void;
  /** Gets the id of the new pilgrim. */
  onConverted: (pilgrimId: string) => void;
}

function Explanation({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-4">
      <span aria-hidden="true" className="shrink-0 rounded-lg bg-yellow-100 p-3 text-yellow-700">
        {icon}
      </span>
      <p data-ph-mask className="self-center">
        {children}
      </p>
    </li>
  );
}

interface ExplanationsProps {
  name: string;
  gender: string | null | undefined;
  hasTrips: boolean;
}

/** What changes: the role, the rights in the app and when the app opens again. */
function Explanations({ name, gender, hasTrips }: ExplanationsProps) {
  const translate = useTranslations('trips.guides.detail.companionModal');
  const pronoun = gender === 'male' || gender === 'female' ? gender : 'other';
  return (
    <ul className="space-y-5">
      <Explanation icon={<UserX className="h-6 w-6" />}>
        {translate('roleChange', { name })}
      </Explanation>
      <Explanation icon={<ShieldX className="h-6 w-6" />}>
        {translate('rights', { name, gender: pronoun })}
      </Explanation>
      <Explanation icon={<Calendar className="h-6 w-6" />}>
        {translate('access', { name, trip: hasTrips ? 'listed' : 'none' })}
      </Explanation>
    </ul>
  );
}

function UpcomingTrips({ trips }: { trips: GuideTravel[] }) {
  const translate = useTranslations('trips.guides.detail.companionModal');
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

/** Card #869: explains what changes when a guide becomes a Reismedewerker, and does it. */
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
    <StandardModal isOpen title={translate('title')} onClose={onClose} showCloseButton={false}>
      <form onSubmit={submit} className="space-y-4 text-gray-800">
        <Explanations name={name} gender={guide.gender} hasTrips={trips.length > 0} />
        {trips.length > 0 && (
          <>
            <UpcomingTrips trips={trips} />
            <RoomTypeField value={roomType} onChange={setRoomType} />
          </>
        )}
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
