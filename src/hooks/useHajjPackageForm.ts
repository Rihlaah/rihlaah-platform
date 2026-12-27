'use client';

import { createContext, useContext, useEffect, useState } from 'react';

import {
  type PackageFailure,
  savePackage,
} from '@/lib/services/hajj-package/page/package-api-client';
import {
  type PackageForm,
  packageFormOf,
  packageSaveBody,
  setNoEmail,
  writeField,
} from '@/lib/services/hajj-package/page/package-form';
import { packageFormErrors } from '@/lib/services/hajj-package/page/package-form-errors';
import { hajjFieldId } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { useHajjPackageUpload } from '@/hooks/useHajjPackageUpload';

import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';

// Card #768: the state of the package form. It checks with the schema of the route before sending;
// incomplete data is fine, only what "save" cannot do without is refused.

export interface PackageFormInput {
  view: HajjPackageOpenView;
  orgSlug: string;
  token: string;
  /** `submit` is false when the details were kept for later. */
  onSaved: (view: HajjPackageView, submit: boolean) => void;
  onRefused: (failure: PackageFailure) => boolean;
}

/** Card #764: the sentence names the traveller, so it is shown at their card, not as a list. */
const DUPLICATE = 'DUPLICATE';

function useSubmitState() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const report = (next: Record<string, string>, message: string | null = null) => {
    setErrors(next);
    setFailure(message);
    setAttempt((current) => current + 1);
  };
  /** A changed field is judged again at the next save. */
  const forget = (paths: string[]) =>
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([path]) => !paths.includes(path))),
    );
  return { errors, failure, attempt, isSaving, setIsSaving, report, forget };
}

/** The errors a change of this field makes stale: the type of traveller decides about e-mail. */
function staleErrors(path: string): string[] {
  return path.endsWith('.person_type') ? [path, path.replace(/person_type$/, 'email')] : [path];
}

/** Card #764: the refused passport number comes into view, ready to be changed. */
function useRefusedField({ errors, failure, attempt }: ReturnType<typeof useSubmitState>) {
  const path = failure ? Object.keys(errors)[0] : undefined;
  useEffect(() => {
    const field = path ? document.getElementById(hajjFieldId(path)) : null;
    field?.scrollIntoView({ block: 'center' });
    field?.focus({ preventScroll: true });
    // Only after a refused save, not when another field changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
}

function useSubmit(input: PackageFormInput, form: PackageForm) {
  const copy = useHajjPackageCopy();
  const state = useSubmitState();
  useRefusedField(state);
  const save = async (submit: boolean) => {
    const errors = packageFormErrors({ ...input, form, copy, submit });
    state.report(errors);
    if (Object.keys(errors).length) {
      return;
    }
    state.setIsSaving(true);
    const reply = await savePackage(input.orgSlug, packageSaveBody(form, input.token, submit));
    state.setIsSaving(false);
    if (reply.ok) {
      input.onSaved(reply.data, submit);
    } else if (!input.onRefused(reply)) {
      const isListed = reply.fields && reply.code !== DUPLICATE;
      state.report(reply.fields ?? {}, isListed ? null : reply.message || copy('saveFailed'));
    }
  };
  return { ...state, save };
}

export function useHajjPackageForm(input: PackageFormInput) {
  const [form, setForm] = useState(() => packageFormOf(input.view));
  const uploads = useHajjPackageUpload(input);
  const submitting = useSubmit(input, form);
  return {
    view: input.view,
    token: input.token,
    form,
    uploads,
    ...submitting,
    change: (next: (current: PackageForm) => PackageForm) => setForm(next),
    set: (path: string, value: string) => {
      setForm((current) => writeField(current, path, value));
      submitting.forget(staleErrors(path));
    },
    chooseNoEmail: (index: number, isChosen: boolean) => {
      setForm((current) => setNoEmail(current, index, isChosen));
      submitting.forget([`companions.${index}.email`]);
    },
  };
}

export type PackageFormApi = ReturnType<typeof useHajjPackageForm>;

export const PackageFormContext = createContext<PackageFormApi | null>(null);

export function usePackageForm(): PackageFormApi {
  const api = useContext(PackageFormContext);
  if (!api) {
    throw new Error('the package form is used outside its provider');
  }
  return api;
}
