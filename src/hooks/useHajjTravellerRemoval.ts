'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';
import { hajjTravellerPath } from '@/hooks/useHajjTraveller';

import type { HajjRemovalReason } from '@/lib/services/hajj-conversion/conversion-types';

// Card #773: the removal itself. A refusal stays on the dialog; when the server asks for a reason,
// the dialog asks for it and calls again.

const REASON_REQUIRED = 'REASON_REQUIRED';

interface HajjTravellerRemovalInput {
  tripId: string;
  pilgrimId: string;
  onRemoved: () => unknown;
  onClose: () => void;
}

export function useHajjTravellerRemoval(input: HajjTravellerRemovalInput) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.removal');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reasonAsked, setReasonAsked] = useState(false);

  const remove = async (reason: HajjRemovalReason | null) => {
    setSending(true);
    setError(null);
    const path = hajjTravellerPath(input.tripId, input.pilgrimId);
    const sent = await sendHajjRequest(path, 'POST', { reason }).catch(() => null);
    if (!sent?.ok) {
      setReasonAsked((asked) => asked || sent?.code === REASON_REQUIRED);
      setError(sent?.message ?? translate('failed'));
      setSending(false);
      return;
    }
    await input.onRemoved();
    input.onClose();
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return { remove, sending, error, reasonAsked };
}
