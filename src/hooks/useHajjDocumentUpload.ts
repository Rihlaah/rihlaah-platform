'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { withoutPhotoFailed, withPhotoFailed } from '@/lib/hajj-photo/unsent-photos';
import { trackHajjEvent } from '@/lib/services/hajj-analytics/hajj-tracker';
import {
  createHajjDraftRequest,
  type HajjApiFailure,
  type HajjApiResult,
  type HajjFailureFallback,
  isTechnicalUploadFailure,
  uploadHajjDocumentRequest,
} from '@/lib/services/hajj-registration-form/registration-api-client';
import {
  documentFieldOf,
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

// An error carries the sentence of the server or, without one, the name of the sentence the page
// writes itself in the language of the visitor (card #703).
export type DocumentUploadFallback = HajjFailureFallback | 'staleUpload';

export type DocumentUploadStatus =
  | { state: 'idle' }
  | { state: 'uploading' }
  | { state: 'error'; message: string; fallback?: DocumentUploadFallback };

// The notice of a photo that expired and was dropped; the form writes it in its own language.
export type DocumentUploadNotice = 'photosReset';

type FormUpdate = (change: (form: HajjRegistrationForm) => HajjRegistrationForm) => void;

interface UploadInput {
  kind: NusukPhotoKind;
  file: File;
}

interface UploadAttempt {
  result: HajjApiResult<{ path: string }>;
  draftId: string | null;
}

interface DraftSourceInput {
  apiBase: string;
  form: HajjRegistrationForm;
  update: FormUpdate;
  onPhotosReset: () => void;
}

/**
 * The draft the next upload goes to: the stored one while reusable, else a fresh one. Uploads that
 * start together (pasfoto and passport) share one draft creation; two drafts would put the photos
 * in different folders and the server refuses that registration.
 */
function useUploadDraft({ apiBase, form, update, onPhotosReset }: DraftSourceInput) {
  const formRef = useRef(form);
  const pendingDraft = useRef<Promise<HajjDraftRef | HajjApiFailure> | null>(null);
  useEffect(() => {
    formRef.current = form;
  }, [form]);

  const createDraft = useCallback(async (): Promise<HajjDraftRef | HajjApiFailure> => {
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

  const startNewDraft = useCallback((): Promise<HajjDraftRef | HajjApiFailure> => {
    pendingDraft.current ??= createDraft().finally(() => {
      pendingDraft.current = null;
    });
    return pendingDraft.current;
  }, [createDraft]);

  const currentDraft = useCallback(async () => {
    const draft = formRef.current.draft;
    return isDraftReusable(draft) && draft ? draft : startNewDraft();
  }, [startNewDraft]);

  const currentDraftId = useCallback(() => formRef.current.draft?.id ?? null, []);

  return { currentDraft, currentDraftId, startNewDraft };
}

type UploadDraftSource = ReturnType<typeof useUploadDraft>;

/** Sends one photo to the draft the form holds, replacing an expired or a stale draft. */
function useUploadAttempts(apiBase: string, drafts: UploadDraftSource) {
  const { currentDraft, currentDraftId, startNewDraft } = drafts;
  const uploadToDraft = useCallback(
    async (
      upload: UploadInput,
      nextDraft: () => Promise<HajjDraftRef | HajjApiFailure>,
    ): Promise<UploadAttempt> => {
      const draft = await nextDraft();
      if ('ok' in draft) {
        return { result: draft, draftId: null };
      }
      const result = await uploadHajjDocumentRequest({
        apiBase,
        draft,
        personKey: HAJJ_MAIN_BOOKER_PERSON_KEY,
        ...upload,
      });
      return { result, draftId: draft.id };
    },
    [apiBase],
  );

  const uploadToCurrentDraft = useCallback(
    async (upload: UploadInput): Promise<UploadAttempt> => {
      const attempt = await uploadToDraft(upload, currentDraft);
      const hasExpired = !attempt.result.ok && attempt.result.code === 'DRAFT_EXPIRED';
      if (!hasExpired) {
        return attempt;
      }
      // Another upload may already have replaced the expired draft: use that one, else a new one.
      const isStillHeld = attempt.draftId === currentDraftId();
      return uploadToDraft(upload, isStillHeld ? startNewDraft : currentDraft);
    },
    [currentDraft, currentDraftId, startNewDraft, uploadToDraft],
  );

  // An upload that ran while another one replaced the draft landed in the old draft folder: send
  // it once more, so both photos always sit in the draft the form sends.
  const uploadToFormDraft = useCallback(
    async (upload: UploadInput): Promise<UploadAttempt> => {
      const attempt = await uploadToCurrentDraft(upload);
      const isStale = attempt.result.ok && attempt.draftId !== currentDraftId();
      return isStale ? uploadToCurrentDraft(upload) : attempt;
    },
    [currentDraftId, uploadToCurrentDraft],
  );

  return uploadToFormDraft;
}

/** A photo that went to a draft the form no longer holds did not arrive either. */
function failureStatusOf(result: UploadAttempt['result']): DocumentUploadStatus {
  return result.ok
    ? { state: 'error', message: '', fallback: 'staleUpload' }
    : { state: 'error', message: result.message, fallback: result.fallback };
}

/**
 * Remembers what a failed upload means: after a technical failure the form may go out without the
 * photo (and the file is kept to try again); a refused picture is for the visitor to fix.
 */
function useFailedUploads(update: FormUpdate) {
  const [failedFiles, setFailedFiles] = useState<Partial<Record<NusukPhotoKind, File>>>({});

  const forget = useCallback((kind: NusukPhotoKind) => {
    setFailedFiles(({ [kind]: _done, ...rest }) => rest);
  }, []);

  const note = useCallback(
    ({ kind, file }: UploadInput, result: UploadAttempt['result']) => {
      const field = documentFieldOf(kind);
      if (!result.ok && !isTechnicalUploadFailure(result)) {
        forget(kind);
        update((form) => withoutPhotoFailed(form, field));
        return;
      }
      trackHajjEvent('submit_error', { target: `upload_${kind}` });
      setFailedFiles((current) => ({ ...current, [kind]: file }));
      update((form) => withPhotoFailed(form, field));
    },
    [forget, update],
  );

  return { failedFiles, note, forget };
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
  const [notice, setNotice] = useState<DocumentUploadNotice | null>(null);
  const onPhotosReset = useCallback(() => setNotice('photosReset'), []);
  const drafts = useUploadDraft({ ...input, onPhotosReset });
  const { currentDraftId } = drafts;
  const uploadToFormDraft = useUploadAttempts(apiBase, drafts);
  const { failedFiles, note, forget } = useFailedUploads(update);

  const setStatus = useCallback((kind: NusukPhotoKind, status: DocumentUploadStatus) => {
    setStatuses((current) => ({ ...current, [kind]: status }));
  }, []);

  const upload = useCallback(
    async (upload: UploadInput): Promise<boolean> => {
      setStatus(upload.kind, { state: 'uploading' });
      const { result, draftId } = await uploadToFormDraft(upload);
      if (!result.ok || draftId !== currentDraftId()) {
        note(upload, result);
        setStatus(upload.kind, failureStatusOf(result));
        return false;
      }
      const { path } = result;
      update((form) => withDocumentPath(form, upload.kind, path));
      setStatus(upload.kind, { state: 'idle' });
      forget(upload.kind);
      return true;
    },
    [currentDraftId, forget, note, setStatus, update, uploadToFormDraft],
  );

  return { upload, statuses, failedFiles, notice, dismissNotice: () => setNotice(null) };
}
