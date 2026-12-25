'use client';

import { createContext, useContext, useState } from 'react';

import { packageFieldMessages, packageSaveSchema } from '@/lib/services/hajj-package/package-body';
import {
  type PackageFailure,
  savePackage,
} from '@/lib/services/hajj-package/page/package-api-client';
import {
  type PackageForm,
  packageFormOf,
  packageSaveBody,
  writeField,
} from '@/lib/services/hajj-package/page/package-form';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { useHajjPackageUpload } from '@/hooks/useHajjPackageUpload';

import type {
  HajjPackageOpenView,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';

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
  return { errors, failure, attempt, isSaving, setIsSaving, report };
}

function useSubmit(input: PackageFormInput, form: PackageForm) {
  const copy = useHajjPackageCopy();
  const state = useSubmitState();
  const submit = async () => {
    const body = packageSaveBody(form, input.token);
    const schema = packageSaveSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
    const checked = schema.safeParse(body);
    if (!checked.success) {
      state.report(packageFieldMessages(checked.error));
      return;
    }
    state.report({});
    state.setIsSaving(true);
    const reply = await savePackage(input.orgSlug, body);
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
    set: (path: string, value: string) => setForm((current) => writeField(current, path, value)),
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
