'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { fetchHajjDashboard, sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';
import type { HajjBulkResult } from '@/lib/services/hajj-package-request/send-bulk';

// Cards #769 and #830: asks every customer a step applies to. First the count, then, after the confirmation, one batch
// after the other until the server has no next one.

const PACKAGE_LINKS_PATH = '/api/organizer/hajj/registrations/package-links';

export interface HajjBulkState {
  step: 'counting' | 'confirm' | 'sending' | 'done';
  count: number;
  results: HajjBulkResult['results'];
  error: string | null;
}

const COUNTING: HajjBulkState = { step: 'counting', count: 0, results: [], error: null };

export function useHajjBulkPackageRequest(seasonSlug: string, step: HajjRequestStep) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const [state, setState] = useState(COUNTING);
  const update = (change: Partial<HajjBulkState>) =>
    setState((current) => ({ ...current, ...change }));

  const count = async () => {
    setState(COUNTING);
    const url = `${PACKAGE_LINKS_PATH}?season=${encodeURIComponent(seasonSlug)}&step=${step}`;
    const found = await fetchHajjDashboard<{ count: number }>(url).catch(() => null);
    update(
      found
        ? { step: 'confirm', count: found.count }
        : { step: 'done', error: translate('failed') },
    );
  };

  /** Sends one batch and gives the start of the next; null when there is none or it failed. */
  const sendBatch = async (after: string | null): Promise<string | null> => {
    const body = { season: seasonSlug, step, after };
    const result = await sendHajjRequest<HajjBulkResult>(PACKAGE_LINKS_PATH, 'POST', body).catch(
      () => null,
    );
    if (!result?.ok) {
      update({ error: result?.message ?? translate('interrupted') });
      return null;
    }
    setState((current) => ({ ...current, results: [...current.results, ...result.data.results] }));
    return result.data.next;
  };

  const send = async () => {
    update({ step: 'sending' });
    let after = await sendBatch(null);
    while (after) {
      after = await sendBatch(after);
    }
    update({ step: 'done' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return { state, count, send };
}
