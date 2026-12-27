'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';
import {
  type HajjBulkRequestLine,
  type HajjBulkRequestResult,
  MAX_BULK_REQUESTS,
} from '@/lib/services/hajj-package-request/bulk-request';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Card #764: asks the picked customers. A request handles what fits in its time; the rest is sent
// after it. After a failure nothing is sent again by itself, so nobody gets the same mail twice.

const PACKAGE_LINKS_PATH = '/api/organizer/hajj/registrations/package-links';

export type HajjBulkRequestState =
  | { phase: 'confirm' }
  | { phase: 'sending'; count: number; done: number }
  | { phase: 'done'; results: HajjBulkRequestLine[]; error: string | null };

interface BulkRequest {
  step: HajjRequestStep;
  ids: string[];
  includeAsked: boolean;
}

export function useHajjBulkRequest(onSent: () => void) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const [state, setState] = useState<HajjBulkRequestState>({ phase: 'confirm' });

  const sendAll = async ({ step, ids, includeAsked }: BulkRequest) => {
    const results: HajjBulkRequestLine[] = [];
    let waiting = ids;
    while (waiting.length > 0) {
      setState({ phase: 'sending', count: ids.length, done: results.length });
      const registrationIds = waiting.slice(0, MAX_BULK_REQUESTS);
      const body = { step, registrationIds, includeAsked };
      const sent = await sendHajjRequest<HajjBulkRequestResult>(
        PACKAGE_LINKS_PATH,
        'POST',
        body,
      ).catch(() => null);
      if (!sent?.ok) {
        return { results, error: sent?.message ?? translate('interrupted') };
      }
      results.push(...sent.data.results);
      waiting = [...sent.data.remaining, ...waiting.slice(MAX_BULK_REQUESTS)];
    }
    return { results, error: null };
  };

  const send = async (request: BulkRequest) => {
    const outcome = await sendAll(request);
    setState({ phase: 'done', ...outcome });
    onSent();
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return { state, send };
}
