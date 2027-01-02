import { useTranslations } from 'next-intl';

import { guideAssignmentName } from '@/lib/helpers/room-guides';
import { roomOrganizerNames } from '@/lib/helpers/room-organizers';
import { formatList } from '@/lib/i18n/format';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { RoomAvailability } from '@/lib/types';

interface DeleteRoomDialogProps {
  room: RoomAvailability;
  onConfirm: () => void;
  onCancel: () => void;
}

function useOccupantNames(room: RoomAvailability): string[] {
  const translate = useTranslations('trips.rooms.edit.guides');
  const translateStaff = useTranslations('trips.rooms.edit.staff');
  const pilgrims = (room.assignments ?? []).map(({ pilgrim }) =>
    `${pilgrim?.first_name ?? ''} ${pilgrim?.last_name ?? ''}`.trim(),
  );
  const guides = (room.guide_assignments ?? []).map((guide) =>
    guideAssignmentName(guide, [], translate('unknownName')),
  );
  return [...pilgrims, ...guides, ...roomOrganizerNames(room, translateStaff('unknownName'))];
}

/** Asks before a room goes, and names who loses it. */
export default function DeleteRoomDialog({ room, onConfirm, onCancel }: DeleteRoomDialogProps) {
  const translate = useTranslations('trips.rooms.edit.deleteModal');
  const commonActions = useTranslations('common.actions');
  const locale = useAppLocale();
  const names = useOccupantNames(room);
  const question = translate('message', { number: room.room_number });
  const occupants = translate('occupants', {
    names: formatList(names, locale),
    count: names.length,
  });
  return (
    <ConfirmationModal
      isOpen
      title={translate('title')}
      message={names.length > 0 ? `${question} ${occupants}` : question}
      confirmButtonText={commonActions('delete')}
      cancelButtonText={commonActions('cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
