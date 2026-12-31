'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import {
  useDeleteHajjPackage,
  useSaveHajjPackage,
  useSetHajjPackageActive,
} from '@/hooks/queries/useHajjPackages';

import type { HajjFieldErrors } from '@/components/hajj/seasons/HajjFormField';
import type {
  HajjPackage,
  HajjPackageFormValues,
} from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: what the buttons of the packages screen do, and what they show when it fails.

/** The value of `editing` while a new package is being typed. */
export const NEW_PACKAGE = 'new';

// A message the server wrote follows the request language already; a missing one is the reader's.
export function useFailureMessage() {
  const translate = useTranslations('hajjSeasons.packages');
  return (failure: unknown): string =>
    failure instanceof HajjSeasonApiError && !failure.usesGenericMessage
      ? failure.message
      : translate('genericError');
}

export function fieldErrorsOf(failure: unknown): HajjFieldErrors {
  return failure instanceof HajjSeasonApiError ? failure.fields : {};
}

function usePackageEditor(seasonId: string) {
  const save = useSaveHajjPackage(seasonId);
  const messageOf = useFailureMessage();
  const [editing, setEditing] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<HajjFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  function open(target: string | null) {
    setFieldErrors({});
    setFormError(null);
    setEditing(target);
  }

  async function saveValues(values: HajjPackageFormValues) {
    setFieldErrors({});
    setFormError(null);
    try {
      await save.mutateAsync({ packageId: editing === NEW_PACKAGE ? null : editing, values });
      open(null);
    } catch (failure: unknown) {
      const fields = fieldErrorsOf(failure);
      setFieldErrors(fields);
      // A message that already shows at its field is not repeated at the top of the form.
      setFormError(Object.keys(fields).length > 0 ? null : messageOf(failure));
    }
  }

  return {
    editing,
    open,
    close: () => open(null),
    save: saveValues,
    fieldErrors,
    formError,
    isSaving: save.isPending,
  };
}

function usePackageDeletion(seasonId: string) {
  const remove = useDeleteHajjPackage(seasonId);
  const messageOf = useFailureMessage();
  const [pendingDelete, setPendingDelete] = useState<HajjPackage | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function ask(item: HajjPackage | null) {
    setDeleteError(null);
    setPendingDelete(item);
  }

  async function confirmDelete() {
    if (!pendingDelete) {
      return;
    }
    setDeleteError(null);
    try {
      await remove.mutateAsync(pendingDelete.id);
      ask(null);
    } catch (failure: unknown) {
      setDeleteError(messageOf(failure));
    }
  }

  return {
    pendingDelete,
    askDelete: ask,
    cancelDelete: () => ask(null),
    confirmDelete,
    deleteError,
    isDeleting: remove.isPending,
  };
}

export function useHajjPackageActions(seasonId: string) {
  const editor = usePackageEditor(seasonId);
  const deletion = usePackageDeletion(seasonId);
  const setActive = useSetHajjPackageActive(seasonId);
  const messageOf = useFailureMessage();
  const [actionError, setActionError] = useState<string | null>(null);

  async function changeActive(item: HajjPackage) {
    setActionError(null);
    try {
      await setActive.mutateAsync({ packageId: item.id, isActive: !item.isActive });
    } catch (failure: unknown) {
      setActionError(messageOf(failure));
    }
  }

  return {
    ...editor,
    ...deletion,
    changeActive,
    actionError,
    isChangingActive: setActive.isPending,
  };
}

export type HajjPackageActions = ReturnType<typeof useHajjPackageActions>;
