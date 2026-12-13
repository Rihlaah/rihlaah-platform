'use client';

import LocalDateTime from '@/components/time-zone/LocalDateTime';

/**
 * When a pilgrim note was written: date and time together in the viewer's
 * zone, with a GMT badge. The date used to be the Amsterdam day and the time
 * the browser time, which could print a day that did not match the time.
 */
export default function NoteTimestamp({ createdAt }: { createdAt: string }) {
  return <LocalDateTime value={createdAt} />;
}
