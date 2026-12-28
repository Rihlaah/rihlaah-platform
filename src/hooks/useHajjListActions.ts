'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { fetchAllRegistrations } from '@/lib/repositories/hajj-registration-list-client';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjListView } from '@/lib/services/hajj-dashboard/list-filters';
import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

// Card #764: the actions above the list. Each opens its dialog with the registrations it is about.

export interface HajjListAction {
  kind: HajjRequestStep | 'convert';
  rows: HajjRegistrationListRow[];
}

export function useHajjListActions(season: string) {
  const translate = useTranslations('hajj.dashboard.selection');
  const [action, setAction] = useState<HajjListAction | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Everyone of a view, over all its pages; null when that failed. */
  const loadView = async (view: HajjListView, search = '') => {
    setIsLoading(true);
    setError(null);
    const rows = await fetchAllRegistrations({ season, search, view }).catch(() => null);
    setIsLoading(false);
    if (!rows) {
      setError(translate('loadFailed'));
    }
    return rows;
  };

  const askEveryone = async (step: HajjRequestStep) => {
    const rows = await loadView(step === 'details' ? 'ask_details' : 'ask_package');
    if (rows) {
      setAction({ kind: step, rows });
    }
  };

  return { action, isLoading, error, loadView, askEveryone, start: setAction };
}

export type HajjListActions = ReturnType<typeof useHajjListActions>;
