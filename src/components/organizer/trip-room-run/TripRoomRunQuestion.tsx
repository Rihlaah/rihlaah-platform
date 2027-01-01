import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { BedDouble } from 'lucide-react';

import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import { hasAssignedPilgrims, type TripRoomRun } from '@/hooks/useTripRoomRun';

import RunModeChoice from './RunModeChoice';

import type {
  TripRunHotel,
  TripRunKeptPilgrim,
  TripRunOverview,
} from '@/lib/services/room-assignment/trip-run-types';
import type { RoomAssignmentRunMode } from '@/lib/services/room-assignment/types';

function HotelList({ label, hotels }: { label: string; hotels: TripRunHotel[] }) {
  const labelId = useId();
  if (hotels.length === 0) {
    return null;
  }
  return (
    <div>
      <p id={labelId}>{label}</p>
      <ul aria-labelledby={labelId} className="list-disc ps-5">
        {hotels.map((hotel) => (
          <li key={hotel.accommodationId}>
            <bdi>{hotel.hotelName}</bdi>
          </li>
        ))}
      </ul>
    </div>
  );
}

function KeptList({ kept }: { kept: TripRunKeptPilgrim[] }) {
  const translate = useTranslations('trips.rooms.tripRun');
  return (
    <div>
      <p>{translate('kept', { count: kept.length })}</p>
      <ul className="list-disc space-y-1 ps-5">
        {kept.map(({ pilgrimId, name, bookedHotelName, hotelName, roomNumber }) => {
          const values = { name, booked: bookedHotelName, hotel: hotelName };
          return (
            <li key={`${pilgrimId}:${hotelName}`} data-ph-mask>
              {roomNumber
                ? translate('keptRoom', { ...values, room: roomNumber })
                : translate('keptHotel', values)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface QuestionFooterProps {
  isRunning: boolean;
  canStart: boolean;
  onCancel: () => void;
  onStart: () => void;
}

function QuestionFooter({ isRunning, canStart, onCancel, onStart }: QuestionFooterProps) {
  const translate = useTranslations('trips.rooms.tripRun');
  const translateCommon = useTranslations('common');
  return (
    <>
      <button type="button" className={DIALOG_CANCEL} onClick={onCancel} disabled={isRunning}>
        {translateCommon('actions.cancel')}
      </button>
      <button
        type="button"
        className={DIALOG_CONFIRM}
        onClick={onStart}
        disabled={isRunning || !canStart}
      >
        {isRunning ? translateCommon('status.busy') : translate('start')}
      </button>
    </>
  );
}

interface TripRoomRunQuestionProps {
  run: TripRoomRun;
  overview: TripRunOverview;
  isRunning: boolean;
}

/** Which hotels the run assigns; the mode is only asked when somebody already has a room. */
export default function TripRoomRunQuestion(props: TripRoomRunQuestionProps) {
  const { run, overview, isRunning } = props;
  const translate = useTranslations('trips.rooms.tripRun');
  const translateModals = useTranslations('trips.rooms.modals');
  const asksMode = hasAssignedPilgrims(overview);
  const [mode, setMode] = useState<RoomAssignmentRunMode>(asksMode ? 'unplaced_only' : 'rebuild');
  const assigned = overview.hotels.filter((hotel) => hotel.hasAvailability);
  const skipped = overview.hotels.filter((hotel) => !hotel.hasAvailability);
  return (
    <HajjDialog
      icon={BedDouble}
      title={asksMode ? translate('title') : translateModals('startTitle')}
      onClose={run.close}
      isBusy={isRunning}
      footer={
        <QuestionFooter
          isRunning={isRunning}
          canStart={assigned.length > 0}
          onCancel={run.close}
          onStart={() => void run.execute(overview, mode)}
        />
      }
    >
      <HotelList label={translate('hotels')} hotels={assigned} />
      <HotelList label={translate('skipped')} hotels={skipped} />
      {asksMode && <RunModeChoice selected={mode} disabled={isRunning} onSelect={setMode} />}
      {mode === 'rebuild' && overview.kept.length > 0 && <KeptList kept={overview.kept} />}
    </HajjDialog>
  );
}
