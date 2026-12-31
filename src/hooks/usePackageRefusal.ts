'use client';

import type { PackageFailure } from '@/lib/services/hajj-package/page/package-api-client';

/** The page shows another step than the registration is at: it is read again. */
const MOVED_ON = [
  'REGISTRATION_CONVERTED',
  'PACKAGE_ALREADY_REPORTED',
  'PACKAGE_NOT_REPORTED',
  'PERSON_COUNT_MISMATCH',
];

/** A link that stopped working or a registration that moved on in the meantime ends the form. */
export function usePackageRefusal({ close, reload }: PackageRefusalActions) {
  return (failure: PackageFailure) => {
    if (failure.status === 404) {
      close();
      return true;
    }
    const hasMovedOn = MOVED_ON.includes(failure.code);
    if (hasMovedOn) {
      void reload();
    }
    return hasMovedOn;
  };
}

interface PackageRefusalActions {
  close: () => void;
  reload: () => unknown;
}
