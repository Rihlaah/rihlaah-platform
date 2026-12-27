'use client';

import HajjBulkConvert from '@/components/hajj/conversion/HajjBulkConvert';
import HajjRequestDialog from '@/components/hajj/package-request/HajjRequestDialog';

import type { HajjListActions } from '@/hooks/useHajjListActions';

/** Card #764: the dialog of the action that was started above the list. */
export default function HajjListDialog({
  actions,
  onFinished,
}: {
  actions: HajjListActions;
  onFinished: () => void;
}) {
  const { action, start } = actions;
  const close = () => start(null);
  if (!action) {
    return null;
  }
  if (action.kind === 'convert') {
    return <HajjBulkConvert rows={action.rows} onFinished={onFinished} onClose={close} />;
  }
  return (
    <HajjRequestDialog step={action.kind} rows={action.rows} onSent={onFinished} onClose={close} />
  );
}
