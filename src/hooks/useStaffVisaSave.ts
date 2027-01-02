'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { visaErrorText } from '@/lib/visa/visa-error-text';
import { useSavePilgrimVisa } from '@/hooks/queries/usePilgrimVisas';

interface StaffVisa {
  number: string;
  expiryDate: string;
}

export interface VisaSaveFailure {
  pilgrimId: string;
  reason: string;
}

/**
 * Card #869: the optional visa of a new Reismedewerker, saved after the person exists as the
 * visa record of the pilgrim page. A visa without expiry date gets the server's default.
 */
export function useStaffVisaSave() {
  const translate = useTranslations('pilgrims.visas');
  const saveVisa = useSavePilgrimVisa();
  const [failure, setFailure] = useState<VisaSaveFailure | null>(null);

  /** False when there was a visa to save and it was not saved. */
  const save = async (pilgrimId: string, visa: StaffVisa): Promise<boolean> => {
    const visaNumber = visa.number.trim() || null;
    const expiryDate = visa.expiryDate || null;
    if (!visaNumber && !expiryDate) {
      return true;
    }
    const record = { pilgrimId, visaNumber, expiryDate, documentId: null, visaId: null };
    try {
      await saveVisa.mutateAsync(record);
      return true;
    } catch (error: unknown) {
      setFailure({ pilgrimId, reason: visaErrorText(error, translate, 'saveFailed') });
      return false;
    }
  };

  return { save, failure };
}
