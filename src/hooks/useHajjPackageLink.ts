'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Cards #769 and #830: asks one customer for the package or the details.

export type HajjPackageLinkState =
  { state: 'idle' | 'sending' | 'sent' } | { state: 'failed'; message: string };

export function useHajjPackageLink(registrationId: string, step: HajjRequestStep) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const [status, setStatus] = useState<HajjPackageLinkState>({ state: 'idle' });

  const send = async () => {
    setStatus({ state: 'sending' });
    const id = encodeURIComponent(registrationId);
    const path = `/api/organizer/hajj/registrations/${id}/package-link`;
    const result = await sendHajjRequest(path, 'POST', { step }).catch(() => null);
    if (!result?.ok) {
      setStatus({ state: 'failed', message: result?.message ?? translate('failed') });
      return;
    }
    setStatus({ state: 'sent' });
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  return { status, send };
}
