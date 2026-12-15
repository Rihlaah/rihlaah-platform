import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { guideAssignmentName } from '@/lib/helpers/room-guides';

import GuideBadge from './GuideBadge';

import type { GroupGuide, RoomGuideAssignment } from '@/lib/types';

interface RoomGuideRowsProps {
  guideAssignments: RoomGuideAssignment[];
  saving: boolean;
  onRemoveGuide: (assignmentId: string) => void;
  /** Fallback names for a guide whose embed came back empty. */
  tripGuides?: GroupGuide[];
}

/** The guides in the selected room, one row each, like the pilgrims (card #680). */
export default function RoomGuideRows({
  guideAssignments,
  saving,
  onRemoveGuide,
  tripGuides = [],
}: RoomGuideRowsProps) {
  const translate = useTranslations('trips.rooms.edit.guides');
  return (
    <>
      {guideAssignments.map((guideAssignment) => {
        const name = guideAssignmentName(guideAssignment, tripGuides, translate('unknownName'));
        return (
          <div
            key={guideAssignment.id}
            className="flex items-center justify-between rounded-lg bg-gray-50 p-3 transition-all duration-200 hover:bg-gray-100"
          >
            <span className="text-gray-800">
              {name}
              <GuideBadge />
            </span>
            <button
              type="button"
              onClick={() => onRemoveGuide(guideAssignment.id)}
              disabled={saving}
              aria-label={translate('removeLabel', { name })}
              title={translate('removeTitle')}
              className="rounded p-1 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
            >
              <Image src="/icons/Trash_icon.png" alt="" width={20} height={20} />
            </button>
          </div>
        );
      })}
    </>
  );
}
