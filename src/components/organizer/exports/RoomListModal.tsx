'use client';

import { useMemo } from 'react';

import { type ExportAccommodation, sortAccommodationsForExport } from '@/lib/exports/export-rows';
import StandardModal from '@/components/modals/StandardModal';
import { useExportText } from '@/hooks/useExportText';
import { type RoomListFlow, useRoomListFlow } from '@/hooks/useRoomListFlow';

import RoomListChooseStep from './RoomListChooseStep';
import RoomListReviewStep from './RoomListReviewStep';

interface RoomListModalProps {
  tripId: string;
  accommodations: ExportAccommodation[];
  isOpen: boolean;
  onClose: () => void;
}

function FlowStep({
  flow,
  accommodations,
}: {
  flow: RoomListFlow;
  accommodations: ExportAccommodation[];
}) {
  if (flow.phase === 'choose') {
    return (
      <RoomListChooseStep
        accommodations={accommodations}
        selectedIds={flow.selectedIds}
        onToggle={flow.toggleAccommodation}
        onContinue={flow.runCheck}
      />
    );
  }
  return <RoomListReviewStep flow={flow} accommodations={accommodations} />;
}

export default function RoomListModal({
  tripId,
  accommodations,
  isOpen,
  onClose,
}: RoomListModalProps) {
  const { translate } = useExportText();
  const sorted = useMemo(() => sortAccommodationsForExport(accommodations), [accommodations]);
  const flow = useRoomListFlow({ tripId, accommodations: sorted });
  const showClose = flow.phase === 'choose' || flow.phase === 'done';

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('roomList.title')}
      onClose={onClose}
      showCloseButton={showClose}
      maxWidth="2xl"
    >
      <FlowStep flow={flow} accommodations={sorted} />
    </StandardModal>
  );
}
