'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type {
  HajjBulkConversionItem,
  HajjBulkConversionResponse,
} from '@/lib/services/hajj-conversion/conversion-types';

// Card #772: "Omzetten" for the picked registrations. A request converts what fits in its time, so
// the rest is sent again until nothing is left.

const PATH = '/api/organizer/hajj/registrations/convert';

export type HajjBulkConversionState =
  | { step: 'closed' }
  | { step: 'confirm'; ids: string[] }
  | { step: 'converting'; count: number; done: number }
  | { step: 'done'; results: HajjBulkConversionItem[]; error: string | null };

export function useHajjBulkConversion(onFinished: () => void) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.conversion');
  const [state, setState] = useState<HajjBulkConversionState>({ step: 'closed' });
  const sendBatch = (ids: string[]) =>
    sendHajjRequest<HajjBulkConversionResponse>(PATH, 'POST', { ids }).catch(() => null);

  const convertAll = async (ids: string[]) => {
    const results: HajjBulkConversionItem[] = [];
    let remaining = ids;
    while (remaining.length > 0) {
      setState({ step: 'converting', count: ids.length, done: results.length });
      const sent = await sendBatch(remaining);
      if (!sent?.ok) {
        const error = sent?.message ?? translate('bulkInterrupted', { count: remaining.length });
        return { results, error };
      }
      results.push(...sent.data.results);
      remaining = sent.data.remaining;
    }
    return { results, error: null };
  };

  const convert = async () => {
    if (state.step !== 'confirm') {
      return;
    }
    const outcome = await convertAll(state.ids);
    setState({ step: 'done', ...outcome });
    onFinished();
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return {
    state,
    ask: (ids: string[]) => setState({ step: 'confirm', ids }),
    convert,
    close: () => setState({ step: 'closed' }),
  };
}
