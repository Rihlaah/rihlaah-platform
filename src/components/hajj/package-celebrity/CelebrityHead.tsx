'use client';

import { CH_BADGE, CH_TITLE } from '@/lib/utils/celebrity-package-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import CelebrityNumber from './CelebrityNumber';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

/** The season badge, the title and what is asked. */
export default function CelebrityHead({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const isCheck = view.registration.step === 'package_check';
  return (
    <header className="max-w-[760px]">
      <span className={CH_BADGE}>{view.season.label}</span>
      <h1 className={CH_TITLE}>{copy('title')}</h1>
      <CelebrityNumber number={view.registration.registration_number} />
      <p className="mt-5">{copy(isCheck ? 'intro' : 'celebrity.introDetails')}</p>
    </header>
  );
}
