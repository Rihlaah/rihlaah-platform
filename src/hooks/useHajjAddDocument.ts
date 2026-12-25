'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { uploadHajjRegistrationDocument } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683/#770, "Document toevoegen": sends one file of a registration. After every attempt the
// dashboard is refreshed, so it shows what is stored now.

export type AddDocumentStatus =
  { state: 'idle' } | { state: 'uploading' } | { state: 'error'; message: string };

const IDLE: AddDocumentStatus = { state: 'idle' };

/** Which file of which registration; without a person it is the main applicant's. */
export interface AddDocumentSlot {
  registrationId: string;
  kind: HajjDocumentKind;
  personId?: string;
}

async function sendDocument({ registrationId, kind, personId }: AddDocumentSlot, file: File) {
  try {
    return await uploadHajjRegistrationDocument(registrationId, { kind, personId }, file);
  } catch {
    return { ok: false as const, message: null };
  }
}

export function useHajjAddDocument(
  registrationId: string,
  kind: HajjDocumentKind,
  personId?: string,
) {
  const queryClient = useQueryClient();
  const generalFailure = useTranslations('hajj.dashboard.documents')('addFailed');
  const [status, setStatus] = useState<AddDocumentStatus>(IDLE);

  const add = useCallback(
    async (file: File): Promise<boolean> => {
      setStatus({ state: 'uploading' });
      const result = await sendDocument({ registrationId, kind, personId }, file);
      void queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
      setStatus(result.ok ? IDLE : { state: 'error', message: result.message ?? generalFailure });
      return result.ok;
    },
    [queryClient, registrationId, kind, personId, generalFailure],
  );

  const reset = useCallback(() => setStatus(IDLE), []);

  return { status, add, reset };
}
