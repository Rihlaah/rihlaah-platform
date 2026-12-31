'use client';

import { useState } from 'react';

import { CH_ACTIONS } from '@/lib/utils/celebrity-package-styles';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FAILURE_BOX } from '@/lib/utils/hajj-package-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import { useNoPackage } from '../package/PackageCheckStep';
import CelebrityCard, { CelebrityColumn } from './CelebrityCard';
import CelebrityChoiceCard from './CelebrityChoiceCard';
import CelebrityReportForm from './CelebrityReportForm';

import type { PackageStepProps } from '../package/PackageOpen';

type Answering = 'rest' | 'form' | 'confirm';

interface ChoicesProps {
  answering: Answering;
  isNoPackage: boolean;
  onBought: () => void;
  onNone: () => void;
}

function Choices({ answering, isNoPackage, onBought, onNone }: ChoicesProps) {
  const copy = useHajjPackageCopy();
  const isNone = answering === 'confirm' || (answering === 'rest' && isNoPackage);
  return (
    <div
      role="group"
      aria-label={copy('choice.legend')}
      className="grid max-w-[793px] gap-4 md:grid-cols-2 md:gap-5"
    >
      <CelebrityChoiceCard
        label={copy('choice.bought')}
        hints={[copy('choice.boughtHint')]}
        isPressed={answering === 'form'}
        onPress={onBought}
      />
      <CelebrityChoiceCard
        label={copy('choice.none')}
        hints={[copy('choice.noneHint')]}
        isPressed={isNone}
        onPress={onNone}
      />
    </div>
  );
}

interface ConfirmProps {
  none: ReturnType<typeof useNoPackage>;
  onCancel: () => void;
}

function Confirm({ none, onCancel }: ConfirmProps) {
  const copy = useHajjPackageCopy();
  return (
    <CelebrityCard title={copy('confirm.title')} isNew>
      <p>{copy('confirm.body')}</p>
      <div className={CH_ACTIONS}>
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={none.isBusy}
          onClick={() => void none.report()}
        >
          {copy('confirm.yes')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={onCancel}>
          {copy('confirm.cancel')}
        </button>
      </div>
    </CelebrityCard>
  );
}

function Noted({ onAgain }: { onAgain: () => void }) {
  const copy = useHajjPackageCopy();
  return (
    <CelebrityCard title={copy('noPackage.title')} isDone>
      <p>{copy('noPackage.body')}</p>
      <div className={CH_ACTIONS}>
        <button type="button" className={SECONDARY_BUTTON} onClick={onAgain}>
          {copy('celebrity.noPackage.again')}
        </button>
      </div>
    </CelebrityCard>
  );
}

/** Step 1, "did you buy a package": yes or no, and nothing else. */
export default function CelebrityCheckStep(props: PackageStepProps) {
  const [answering, setAnswering] = useState<Answering>('rest');
  const none = useNoPackage(props, () => setAnswering('rest'));
  const isNoPackage = props.view.registration.status === 'no_package';
  const open = (next: Answering) => {
    none.forget();
    setAnswering(next);
  };
  return (
    <div className="flex flex-col gap-8">
      <Choices
        answering={answering}
        isNoPackage={isNoPackage}
        onBought={() => open('form')}
        onNone={() => open(isNoPackage ? 'rest' : 'confirm')}
      />
      <CelebrityColumn>
        {none.failure && (
          <p role="alert" className={FAILURE_BOX}>
            {none.failure}
          </p>
        )}
        {answering === 'confirm' && <Confirm none={none} onCancel={() => open('rest')} />}
        {answering === 'form' && (
          <CelebrityReportForm {...props} onReported={props.onView} onCancel={() => open('rest')} />
        )}
        {answering === 'rest' && isNoPackage && <Noted onAgain={() => open('form')} />}
      </CelebrityColumn>
    </div>
  );
}
