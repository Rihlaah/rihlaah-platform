'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createHajjDraftRequest,
  type HajjApiFailure,
  uploadHajjDocumentRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  type HajjDraftRef,
  type HajjRegistrationForm,
  hasDocuments,
  isDraftReusable,
  withDocumentPath,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { HAJJ_MAIN_BOOKER_PERSON_KEY } from '@/lib/validations/hajj-registration.schema';

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

// Card #683: sends the main booker's finished Nusuk photo to the registration draft. The draft is
// created on the first upload and replaced when the server says it expired; a new draft starts
// empty, so the photo of the old one is dropped and the visitor is told to add it again.

export type DocumentUploadStatus =
  { state: 'idle' } | { state: 'uploading' } | { state: 'error'; message: string };

export const PHOTOS_RESET_NOTICE = 'Uw eerder toegevoegde foto was verlopen. Voeg hem opnieuw toe.';

type FormUpdate = (change: (form: HajjRegistrationForm) => HajjRegistrationForm) => void;

interface UploadInput {
  kind: NusukPhotoKind;
  file: File;
}

interface DraftSourceInput {
  apiBase: string;
  form: HajjRegistrationForm;
  update: FormUpdate;
  onPhotosReset: () => void;
}

/** The draft the next upload goes to: the stored one while reusable, else a fresh one. */
function useUploadDraft({ apiBase, form, update, onPhotosReset }: DraftSourceInput) {
  const formRef = useRef(form);
  useEffect(() => {
    formRef.current = form;
  }, [form]);

  const startNewDraft = useCallback(async (): Promise<HajjDraftRef | HajjApiFailure> => {
    const created = await createHajjDraftRequest(apiBase);
    if (!created.ok) {
      return created;
    }
    if (hasDocuments(formRef.current)) {
      onPhotosReset();
    }
    const next = { ...withoutDocuments(formRef.current), draft: created.draft };
    formRef.current = next;
    update(() => next);
    return created.draft;
  }, [apiBase, update, onPhotosReset]);

  const currentDraft = useCallback(async () => {
    const draft = formRef.current.draft;
    return isDraftReusable(draft) && draft ? draft : startNewDraft();
  }, [startNewDraft]);

  return { currentDraft, startNewDraft };
}

export function useHajjDocumentUpload(input: {
  apiBase: string;
  form: HajjRegistrationForm;
  update: FormUpdate;
}) {
  const { apiBase, update } = input;
  const [statuses, setStatuses] = useState<Partial<Record<NusukPhotoKind, DocumentUploadStatus>>>(
    {},
  );
  const [notice, setNotice] = useState<string | null>(null);
  const onPhotosReset = useCallback(() => setNotice(PHOTOS_RESET_NOTICE), []);
  const { currentDraft, startNewDraft } = useUploadDraft({ ...input, onPhotosReset });

  const setStatus = useCallback((kind: NusukPhotoKind, status: DocumentUploadStatus) => {
    setStatuses((current) => ({ ...current, [kind]: status }));
  }, []);

  const sendTo = useCallback(
    async (draft: HajjDraftRef | HajjApiFailure, upload: UploadInput) =>
      'ok' in draft
        ? draft
        : uploadHajjDocumentRequest({
            apiBase,
            draft,
            personKey: HAJJ_MAIN_BOOKER_PERSON_KEY,
            ...upload,
          }),
    [apiBase],
  );

  const upload = useCallback(
    async (upload: UploadInput): Promise<boolean> => {
      setStatus(upload.kind, { state: 'uploading' });
      let result = await sendTo(await currentDraft(), upload);
      if (!result.ok && result.code === 'DRAFT_EXPIRED') {
        result = await sendTo(await startNewDraft(), upload);
      }
      if (!result.ok) {
        setStatus(upload.kind, { state: 'error', message: result.message });
        return false;
      }
      const { path } = result;
      update((form) => withDocumentPath(form, upload.kind, path));
      setStatus(upload.kind, { state: 'idle' });
      return true;
    },
    [currentDraft, sendTo, setStatus, startNewDraft, update],
  );

  return { upload, statuses, notice, dismissNotice: () => setNotice(null) };
}
