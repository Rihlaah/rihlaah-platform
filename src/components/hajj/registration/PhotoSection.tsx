'use client';

import { unsentPhotosOf } from '@/lib/hajj-photo/unsent-photos';
import {
  documentFieldOf,
  hasDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { hajjFieldId } from '@/lib/utils/hajj-registration-ui';
import { type PhotoBlockController, usePhotoBlock } from '@/hooks/hajj-photo/usePhotoBlock';

import UnsavedPhotoDialog from './UnsavedPhotoDialog';

import type { HajjRegistrationController } from '@/hooks/useHajjRegistration';
import type { HajjRegistrationFormState } from '@/hooks/useHajjRegistrationForm';

// Card #861: the state of the photo block of the registration form and the question about a chosen
// photo that was not saved.

const PHOTO_FIELDS = ['photo_path', 'passport_path'];

/** The photo block (card #861), and the question about a chosen photo that was not saved. */
export function usePhotoSection(
  controller: HajjRegistrationController,
  state: HajjRegistrationFormState,
) {
  const { form, errors, uploads, submission } = controller;
  const isExpired = submission.error?.kind === 'photos_expired';
  const block = usePhotoBlock({
    isRestored: state.isRestored,
    hasRestoredPhoto: hasDocuments(form) || unsentPhotosOf(form).length > 0,
    needsAttention:
      PHOTO_FIELDS.some((field) => errors[field]) ||
      state.photosExpired ||
      !!uploads.notice ||
      isExpired,
    attempt: controller.failedAttempts,
  });
  const openFor = (path: string) => {
    if (PHOTO_FIELDS.includes(path)) {
      block.open();
    }
  };
  return { block, openFor };
}

export function UnsavedQuestion({
  controller,
  block,
}: {
  controller: HajjRegistrationController;
  block: PhotoBlockController;
}) {
  const { unsaved } = controller;
  const kind = unsaved.askedFor;
  if (!kind) {
    return null;
  }
  const back = () => {
    block.open();
    unsaved.close();
    document.getElementById(hajjFieldId(documentFieldOf(kind)))?.focus();
  };
  const send = () => {
    unsaved.close();
    void controller.submit(true);
  };
  return <UnsavedPhotoDialog onBack={back} onSend={send} />;
}
