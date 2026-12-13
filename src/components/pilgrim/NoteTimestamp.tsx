import { formatDateNumericDutch } from '@/lib/utils/date-utils';

/** "05-12-2026, 01:30": when a pilgrim note was written. */
export default function NoteTimestamp({ createdAt }: { createdAt: string }) {
  return (
    <>
      {formatDateNumericDutch(createdAt)},{' '}
      {new Date(createdAt).toLocaleTimeString('nl-NL', {
        hour: '2-digit',
        minute: '2-digit',
      })}
    </>
  );
}
