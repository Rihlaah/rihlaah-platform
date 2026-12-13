'use client';

import { useCallback, useEffect, useState } from 'react';

import { getTwoFactorStatus, type TwoFactorStatus } from '@/lib/services/auth/flows/mfa-client';

/** Card #691: whether the signed-in user has 2FA on (`null` while unknown). */
export function useTwoFactorStatus() {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);

  const refresh = useCallback(async () => {
    setStatus(await getTwoFactorStatus());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { status, refresh };
}
