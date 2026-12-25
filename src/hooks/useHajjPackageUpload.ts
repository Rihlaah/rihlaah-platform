'use client';

import { useState } from 'react';

import {
  type PackageFailure,
  uploadPackageFile,
} from '@/lib/services/hajj-package/page/package-api-client';
import { useHajjPackageCopy, useHajjPackageSentence } from '@/hooks/useHajjPackageCopy';

import type { HajjPackageUploadKind } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: the files of the package page are sent as soon as they are chosen; "save" then refers
// to them. Each place on the page (a "slot") has its own progress and error.

export type PackageUploadStatus = { state: 'uploading' } | { state: 'error'; message: string };

interface UploadInput {
  orgSlug: string;
  token: string;
  /** True when the failure ends the form (the link stopped working, or converted meanwhile). */
  onRefused: (failure: PackageFailure) => boolean;
}

interface PackageFile {
  personKey: string;
  kind: HajjPackageUploadKind;
  file: File;
}

export function useHajjPackageUpload({ orgSlug, token, onRefused }: UploadInput) {
  const copy = useHajjPackageCopy();
  const sentence = useHajjPackageSentence();
  const [statuses, setStatuses] = useState<Record<string, PackageUploadStatus | undefined>>({});
  const mark = (slot: string, status: PackageUploadStatus | undefined) =>
    setStatuses((current) => ({ ...current, [slot]: status }));
  const fail = (slot: string, message: string) => mark(slot, { state: 'error', message });

  /** The reference of the stored file, or null when it was not taken. */
  const send = async (slot: string, upload: PackageFile): Promise<string | null> => {
    mark(slot, { state: 'uploading' });
    const reply = await uploadPackageFile(orgSlug, { token, ...upload });
    if (reply.ok) {
      mark(slot, undefined);
      return reply.data.path;
    }
    fail(slot, sentence(reply.message) || copy('uploadFailed'));
    onRefused(reply);
    return null;
  };

  return {
    send,
    fail,
    statusOf: (slot: string) => statuses[slot],
    isUploading: Object.values(statuses).some((status) => status?.state === 'uploading'),
  };
}

export type PackageUploads = ReturnType<typeof useHajjPackageUpload>;
