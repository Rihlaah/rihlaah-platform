'use client';

import { CH_NUMBER } from '@/lib/utils/celebrity-package-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

/** The registration number as one modest line. */
export default function CelebrityNumber({ number }: { number: string }) {
  const copy = useHajjPackageCopy();
  return number ? <p className={CH_NUMBER}>{copy('registrationNumber', { number })}</p> : null;
}
