'use client';

import { useState } from 'react';

import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import FocusedCard from './FocusedCard';

/**
 * Card #830: the package is known, the details were not asked for yet. "Later" is only a message:
 * the link keeps showing this question until the details are started.
 */
export default function NowOrLater({ isNew, onNow }: { isNew: boolean; onNow: () => void }) {
  const copy = useHajjPackageCopy();
  const [isLater, setIsLater] = useState(false);
  if (isLater) {
    return (
      <FocusedCard key="later" id="hajj-package-later" title={copy('nowOrLater.laterTitle')} isNew>
        <p role="status">{copy('nowOrLater.laterBody')}</p>
        <p>{copy('nowOrLater.laterHint')}</p>
        <button type="button" className={`${SECONDARY_BUTTON} self-start`} onClick={onNow}>
          {copy('nowOrLater.afterAll')}
        </button>
      </FocusedCard>
    );
  }
  return (
    <FocusedCard
      key="question"
      id="hajj-package-now"
      title={copy('nowOrLater.title')}
      isNew={isNew}
    >
      <p>{copy('nowOrLater.question')}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className={PRIMARY_BUTTON} onClick={onNow}>
          {copy('nowOrLater.now')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => setIsLater(true)}>
          {copy('nowOrLater.later')}
        </button>
      </div>
    </FocusedCard>
  );
}
