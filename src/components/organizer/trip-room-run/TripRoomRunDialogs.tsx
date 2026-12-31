import { useTranslations } from 'next-intl';

import { TriangleAlert } from 'lucide-react';

import HajjDialog, { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import TripRoomRunQuestion from './TripRoomRunQuestion';
import TripRoomRunResult from './TripRoomRunResult';

import type { TripRoomRun } from '@/hooks/useTripRoomRun';

function RunError({ messages, onClose }: { messages: string[]; onClose: () => void }) {
  const translateErrors = useTranslations('trips.rooms.errors');
  const commonActions = useTranslations('common.actions');
  return (
    <HajjDialog
      icon={TriangleAlert}
      tone="amber"
      title={translateErrors('autoError')}
      onClose={onClose}
      footer={
        <button type="button" className={DIALOG_CONFIRM} onClick={onClose}>
          {commonActions('close')}
        </button>
      }
    >
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </HajjDialog>
  );
}

/** Card #866: the question, the result and the failure of a run; the same on both pages. */
export default function TripRoomRunDialogs({ run }: { run: TripRoomRun }) {
  const { step } = run;
  switch (step.kind) {
    case 'question':
      return <TripRoomRunQuestion run={run} overview={step.overview} isRunning={step.isRunning} />;
    case 'result':
      return <TripRoomRunResult outcome={step.outcome} onClose={run.close} />;
    case 'error':
      return <RunError messages={step.messages} onClose={run.close} />;
    default:
      return null;
  }
}
