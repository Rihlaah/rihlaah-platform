'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { fetchHajjDashboard, sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type {
  HajjConversionPreview,
  HajjConversionResult,
} from '@/lib/services/hajj-conversion/conversion-types';

// Card #772: "Omzetten naar reis". First the check screen, then the conversion and its result.

export type HajjConversionState =
  | { step: 'closed' }
  | { step: 'checking' }
  | { step: 'failed' }
  | { step: 'check'; preview: HajjConversionPreview; converting: boolean; error: string | null }
  | { step: 'done'; result: HajjConversionResult };

export function useHajjConversion(registrationId: string) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.conversion');
  const [state, setState] = useState<HajjConversionState>({ step: 'closed' });
  const path = `/api/organizer/hajj/registrations/${registrationId}/conversion`;
  const loadPreview = () => fetchHajjDashboard<HajjConversionPreview>(path).catch(() => null);

  const open = async () => {
    setState({ step: 'checking' });
    const preview = await loadPreview();
    const next: HajjConversionState = preview
      ? { step: 'check', preview, converting: false, error: null }
      : { step: 'failed' };
    // Closed while it was loading: it stays closed.
    setState((current) => (current.step === 'checking' ? next : current));
  };

  /** After a refusal the check is read again, so the screen shows what is missing now. */
  const showRefusal = async (preview: HajjConversionPreview, error: string) => {
    const latest = (await loadPreview()) ?? preview;
    setState({ step: 'check', preview: latest, converting: false, error });
  };

  const convert = async () => {
    if (state.step !== 'check') {
      return;
    }
    const { preview } = state;
    setState({ ...state, converting: true, error: null });
    const sent = await sendHajjRequest<HajjConversionResult>(path, 'POST').catch(() => null);
    if (sent?.ok) {
      setState({ step: 'done', result: sent.data });
    } else {
      await showRefusal(preview, sent?.message ?? translate('failed'));
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return { state, open, convert, close: () => setState({ step: 'closed' }) };
}
