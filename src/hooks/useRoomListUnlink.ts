'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { setRoomUnlinkedAction } from '@/lib/actions/booking';

import type { Rechecked } from '@/hooks/useRoomListFlow';
import type { LinkTarget } from '@/lib/exports/room-list-linking';

/** Runs a change and then checks the accommodation again. */
export type RecheckAfter = (
  change: () => Promise<string | null>,
) => Promise<Rechecked<string | null>>;

interface StoreInput {
  targets: LinkTarget[];
  unlinked: boolean;
  failedMessage: string;
}

/** One call per booking; stops at the first refusal. Null when everything is stored. */
async function storeUnlinked({ targets, unlinked, failedMessage }: StoreInput) {
  try {
    for (const { bookingId, bookingPilgrimIds } of targets) {
      const result = await setRoomUnlinkedAction(bookingId, bookingPilgrimIds, unlinked);
      if (!result.ok) {
        return result.error;
      }
    }
    return null;
  } catch {
    return failedMessage;
  }
}

/** Card #867: unlinking a room from the export check; the same choice as on the booking page. */
export function useRoomListUnlink(recheck: RecheckAfter) {
  const translate = useTranslations('bookings.exports.roomList.together');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const change = async (targets: LinkTarget[], unlinked: boolean) => {
    setStatus('saving');
    setError(null);
    const failedMessage = translate('saveFailed');
    const { outcome, rechecked } = await recheck(() =>
      storeUnlinked({ targets, unlinked, failedMessage }),
    );
    const problem = outcome ?? (rechecked ? null : translate('recheckFailed'));
    setError(problem);
    setStatus(problem ? 'idle' : 'saved');
  };
  return { change, status, error };
}
