'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { uploadHajjRegistrationDocument } from '@/lib/repositories/hajj-dashboard-client';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683, "Document toevoegen": sends one prepared file of the main booker. After every attempt the
// dashboard is refreshed: on success it shows the file, on "already there" the file someone else
// added meanwhile.

export type AddDocumentStatus =
  { state: 'idle' } | { state: 'uploading' } | { state: 'error'; message: string };

const IDLE: AddDocumentStatus = { state: 'idle' };

async function sendDocument(registrationId: string, kind: HajjDocumentKind, file: File) {
  try {
    return await uploadHajjRegistrationDocument(registrationId, kind, file);
  } catch {
    return { ok: false as const, message: null };
  }
}

export function useHajjAddDocument(registrationId: string, kind: HajjDocumentKind) {
  const queryClient = useQueryClient();
  const generalFailure = useTranslations('hajj.dashboard.documents')('addFailed');
  const [status, setStatus] = useState<AddDocumentStatus>(IDLE);

  const add = useCallback(
    async (file: File): Promise<boolean> => {
      setStatus({ state: 'uploading' });
      const result = await sendDocument(registrationId, kind, file);
      void queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
      setStatus(result.ok ? IDLE : { state: 'error', message: result.message ?? generalFailure });
      return result.ok;
    },
    [queryClient, registrationId, kind, generalFailure],
  );

  const reset = useCallback(() => setStatus(IDLE), []);

  return { status, add, reset };
}
