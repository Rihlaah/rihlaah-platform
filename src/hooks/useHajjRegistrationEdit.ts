'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { type HajjWriteResult, sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';
import {
  type HajjEditValues,
  toEditValues,
} from '@/lib/services/hajj-registration-actions/edit-values';
import { refusedFields } from '@/lib/services/hajj-registration-actions/refused-fields';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #770: the organiser's draft of a registration and its one save. Without a change the form
// shows what is stored; after a save it shows what was stored.

export type HajjEditOutcome =
  | { state: 'idle' | 'saving' | 'saved' }
  | { state: 'failed'; code: string | null; message: string; fields: string[] };

/** What to show for a save that did not go through; `result` is null without an answer. */
function failureOf(
  result: HajjWriteResult<unknown> | null,
  forms: { sent: HajjEditValues; saved: HajjEditValues },
  fallback: string,
): HajjEditOutcome {
  const refusal = result && !result.ok ? result : null;
  const code = refusal?.code ?? null;
  return {
    state: 'failed',
    code,
    message: refusal?.message ?? fallback,
    // A refusal the server cannot place is placed by what was changed.
    fields: refusal?.fields.length ? refusal.fields : refusedFields(code, forms),
  };
}

export function useHajjRegistrationEdit(registration: HajjRegistrationDetail) {
  const queryClient = useQueryClient();
  const translate = useTranslations('hajj.dashboard.edit');
  const saved = useMemo(() => toEditValues(registration), [registration]);
  const [draft, setDraft] = useState<HajjEditValues | null>(null);
  const [outcome, setOutcome] = useState<HajjEditOutcome>({ state: 'idle' });
  const values = draft ?? saved;

  const change = (next: HajjEditValues) => {
    setDraft(next);
    setOutcome((current) => (current.state === 'saved' ? { state: 'idle' } : current));
  };

  const readAgain = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
    setDraft(null);
  };

  const save = async () => {
    setOutcome({ state: 'saving' });
    const path = `/api/organizer/hajj/registrations/${encodeURIComponent(registration.id)}`;
    const result = await sendHajjRequest(path, 'PATCH', values).catch(() => null);
    if (!result?.ok) {
      setOutcome(failureOf(result, { sent: values, saved }, translate('saveFailed')));
      return;
    }
    await readAgain();
    setOutcome({ state: 'saved' });
  };

  /** Drops the draft and shows the registration as it is stored now. */
  const reload = async () => {
    await readAgain();
    setOutcome({ state: 'idle' });
  };

  return { values, change, save, reload, outcome };
}
