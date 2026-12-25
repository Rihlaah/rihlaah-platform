'use client';

import { createContext, useContext, useState } from 'react';

import { packageFieldMessages, packageSaveSchema } from '@/lib/services/hajj-package/package-body';
import {
  type PackageFailure,
  savePackage,
} from '@/lib/services/hajj-package/page/package-api-client';
import { travellerEmailProblems } from '@/lib/services/hajj-package/page/package-email';
import {
  type PackageForm,
  packageFormOf,
  packageSaveBody,
  setNoEmail,
  writeField,
} from '@/lib/services/hajj-package/page/package-form';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { useHajjPackageUpload } from '@/hooks/useHajjPackageUpload';

import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';
import type { PackageCopy } from '@/lib/services/hajj-package/page/package-missing';

// Card #768: the state of the package form. It checks with the schema of the route before sending;
// incomplete data is fine, only what "save" cannot do without is refused.

const SCHEMA_PREFIX = 'package.';

export interface PackageFormInput {
  view: HajjPackageOpenView;
  orgSlug: string;
  token: string;
  onSaved: (view: HajjPackageView) => void;
  onRefused: (failure: PackageFailure) => boolean;
}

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

/** The addresses the main applicant signs in or is written to with. */
function mainAddresses({ registration, persons }: HajjPackageOpenView) {
  return [registration.contact.email, persons.find((person) => person.is_main_applicant)?.email];
}

/** The errors of the route's schema, and of the address rule that only this form has. */
function formErrors(input: PackageFormInput, form: PackageForm, copy: PackageCopy) {
  const schema = packageSaveSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
  const checked = schema.safeParse(packageSaveBody(form, input.token));
  const errors = checked.success ? {} : packageFieldMessages(checked.error);
  const problems = travellerEmailProblems(form, mainAddresses(input.view));
  for (const [path, problem] of Object.entries(problems)) {
    errors[path] ??= copy(`validation.${problem}`);
  }
  return errors;
}

function useSubmit(input: PackageFormInput, form: PackageForm) {
  const copy = useHajjPackageCopy();
  const state = useSubmitState();
  const submit = async () => {
    const errors = formErrors(input, form, copy);
    state.report(errors);
    if (Object.keys(errors).length) {
      return;
    }
    state.setIsSaving(true);
    const reply = await savePackage(input.orgSlug, packageSaveBody(form, input.token));
    state.setIsSaving(false);
    if (reply.ok) {
      input.onSaved(reply.data);
    } else if (!input.onRefused(reply)) {
      const message = reply.fields ? null : reply.message || copy('saveFailed');
      state.report(reply.fields ?? {}, message);
    }
  };
  return { ...state, submit };
}

export function useHajjPackageForm(input: PackageFormInput) {
  const [form, setForm] = useState(() => packageFormOf(input.view));
  const uploads = useHajjPackageUpload(input);
  const submitting = useSubmit(input, form);
  return {
    view: input.view,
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
