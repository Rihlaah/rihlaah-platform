'use client';

import { CH_ACTIONS } from '@/lib/utils/celebrity-package-styles';
import { PRIMARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import CelebrityCard from './CelebrityCard';
import CelebrityNumber from './CelebrityNumber';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

interface SummaryHeadProps {
  view: HajjPackageOpenView;
  complete: number;
  total: number;
  /** The visitor just saved: the message takes the focus. */
  isNew: boolean;
  onEdit: () => void;
}

function useCompleteLine({ complete, total }: SummaryHeadProps): string {
  const copy = useHajjPackageCopy();
  if (complete === total) {
    return copy(total === 1 ? 'celebrity.summary.selfComplete' : 'celebrity.summary.allComplete');
  }
  return total === 1
    ? copy('celebrity.summary.selfIncomplete')
    : copy('celebrity.summary.someComplete', { complete, total });
}

/** What happened with the details, and how many travellers are complete. */
export default function CelebritySummaryHead(props: SummaryHeadProps) {
  const copy = useHajjPackageCopy();
  const completeLine = useCompleteLine(props);
  const { view } = props;
  const isSubmitted = Boolean(view.registration.details_submitted_at);
  return (
    <CelebrityCard
      level="h1"
      title={copy(isSubmitted ? 'celebrity.summary.submitted' : 'celebrity.summary.kept')}
      isDone
      isNew={props.isNew}
    >
      <CelebrityNumber number={view.registration.registration_number} />
      <p>{completeLine}</p>
      <p>{copy('celebrity.summary.changeHint')}</p>
      <div className={CH_ACTIONS}>
        <button type="button" className={PRIMARY_BUTTON} onClick={props.onEdit}>
          {copy(isSubmitted ? 'celebrity.summary.change' : 'celebrity.summary.finish')}
        </button>
      </div>
    </CelebrityCard>
  );
}
