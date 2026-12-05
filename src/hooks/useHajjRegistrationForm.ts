'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createEmptyForm,
  type HajjRegistrationForm,
  isDraftReusable,
  parseStoredForm,
  withoutDocuments,
} from '@/lib/services/hajj-registration-form/registration-form-state';

// Card #683: the wizard's state, autosaved in localStorage (typed data and upload paths only; the
// files themselves are never kept in the browser storage). An expired draft drops its photos.

export interface HajjRegistrationFormState {
  form: HajjRegistrationForm;
  update: (change: (form: HajjRegistrationForm) => HajjRegistrationForm) => void;
  isRestored: boolean;
  photosExpired: boolean;
  clear: () => void;
  /** After a successful submit: forget the stored data and stop autosaving. */
  discard: () => void;
}

function readStored(storageKey: string): HajjRegistrationForm | null {
  try {
    return parseStoredForm(window.localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

function writeStored(storageKey: string, form: HajjRegistrationForm | null): void {
  try {
    if (form) {
      window.localStorage.setItem(storageKey, JSON.stringify(form));
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // Private mode or a full storage: the wizard still works, it just does not survive a reload.
  }
}

function hasDocuments(form: HajjRegistrationForm): boolean {
  return form.persons.some((person) => person.passport_path || person.photo_path);
}

export function useHajjRegistrationForm(storageKey: string): HajjRegistrationFormState {
  const [form, setForm] = useState<HajjRegistrationForm>(createEmptyForm);
  const [isRestored, setIsRestored] = useState(false);
  const [photosExpired, setPhotosExpired] = useState(false);
  const autosave = useRef(true);

  useEffect(() => {
    const stored = readStored(storageKey);
    if (stored && hasDocuments(stored) && !isDraftReusable(stored.draft)) {
      setPhotosExpired(true);
      setForm(withoutDocuments(stored));
    } else if (stored) {
      setForm(stored);
    }
    setIsRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (isRestored && autosave.current) {
      writeStored(storageKey, form);
    }
  }, [form, isRestored, storageKey]);

  const update = useCallback(
    (change: (current: HajjRegistrationForm) => HajjRegistrationForm) => setForm(change),
    [],
  );

  const clear = useCallback(() => {
    writeStored(storageKey, null);
    setPhotosExpired(false);
    setForm(createEmptyForm());
  }, [storageKey]);

  const discard = useCallback(() => {
    autosave.current = false;
    writeStored(storageKey, null);
  }, [storageKey]);

  return { form, update, isRestored, photosExpired, clear, discard };
}
