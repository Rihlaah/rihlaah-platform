'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjStatusAction } from '@/lib/services/hajj-dashboard/registration-status';

// Card #770: one status action of the organiser. A refusal comes back as the server's sentence.

export function useHajjRegistrationStatus(registrationId: string) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.actions');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = async (action: HajjStatusAction, reason: string): Promise<boolean> => {
    setSending(true);
    setError(null);
    const path = `/api/organizer/hajj/registrations/${encodeURIComponent(registrationId)}/status`;
    const result = await sendHajjRequest(path, 'POST', { action, reason }).catch(() => null);
    if (result?.ok) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
    } else {
      setError(result?.message ?? translate('failed'));
    }
    setSending(false);
    return Boolean(result?.ok);
  };

  return { apply, sending, error, clearError: () => setError(null) };
}
