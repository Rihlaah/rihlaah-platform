'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';

import type { AddedHajjRegistration } from '@/lib/services/hajj-registration-actions/manual-add-service';

// Card #770: "Registratie toevoegen". A refusal keeps the form; success gives the new registration.

export function useHajjAddRegistration(seasonSlug: string) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.add');
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; fields: string[] } | null>(null);
  const [added, setAdded] = useState<AddedHajjRegistration | null>(null);

  const add = async (values: object) => {
    setSending(true);
    setRefusal(null);
    const body = { season: seasonSlug, ...values };
    const result = await sendHajjRequest<AddedHajjRegistration>(
      '/api/organizer/hajj/registrations',
      'POST',
      body,
    ).catch(() => null);
    if (result?.ok) {
      setAdded(result.data);
      await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
    } else {
      setRefusal({
        message: result?.message ?? translate('failed'),
        fields: result?.fields ?? [],
      });
    }
    setSending(false);
  };

  const reset = () => {
    setRefusal(null);
    setAdded(null);
  };

  return { add, reset, sending, refusal, added };
}
