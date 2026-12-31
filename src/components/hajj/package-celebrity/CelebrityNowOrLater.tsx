'use client';

import { useState } from 'react';

import { CH_ACTIONS, CH_MUTED_BOX } from '@/lib/utils/celebrity-package-styles';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import CelebrityCard, { CelebrityColumn } from './CelebrityCard';
import CelebrityReported from './CelebrityReported';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

interface NowOrLaterProps {
  view: HajjPackageOpenView;
  isNew: boolean;
  onNow: () => void;
}

function Later({ onNow }: { onNow: () => void }) {
  const copy = useHajjPackageCopy();
  return (
    <CelebrityCard key="later" title={copy('nowOrLater.laterTitle')} isNew>
      <p role="status">{copy('nowOrLater.laterBody')}</p>
      <p>{copy('nowOrLater.laterHint')}</p>
      <div className={CH_ACTIONS}>
        <button type="button" className={SECONDARY_BUTTON} onClick={onNow}>
          {copy('nowOrLater.afterAll')}
        </button>
      </div>
    </CelebrityCard>
  );
}

/** The package is known. "Later" is only a message: the link keeps asking. */
export default function CelebrityNowOrLater({ view, isNew, onNow }: NowOrLaterProps) {
  const copy = useHajjPackageCopy();
  const [isLater, setIsLater] = useState(false);
  if (isLater) {
    return (
      <CelebrityColumn>
        <Later onNow={onNow} />
      </CelebrityColumn>
    );
  }
  return (
    <CelebrityColumn>
      <CelebrityCard title={copy('nowOrLater.title')} isDone isNew={isNew}>
        <div className={CH_MUTED_BOX}>
          <CelebrityReported view={view} />
        </div>
        <p>{copy('nowOrLater.question')}</p>
        <div className={CH_ACTIONS}>
          <button type="button" className={PRIMARY_BUTTON} onClick={onNow}>
            {copy('nowOrLater.now')}
          </button>
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setIsLater(true)}>
            {copy('nowOrLater.later')}
          </button>
        </div>
      </CelebrityCard>
    </CelebrityColumn>
  );
}
