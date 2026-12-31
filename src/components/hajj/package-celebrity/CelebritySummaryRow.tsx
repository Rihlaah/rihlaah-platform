'use client';

import { personName } from '@/lib/services/hajj-package/page/package-missing';
import {
  type FactContext,
  personFacts,
} from '@/lib/services/hajj-package/page/package-summary-facts';
import { CH_LINK } from '@/lib/utils/celebrity-package-styles';
import { CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_PERSON } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';

import CelebrityFacts from './CelebrityFacts';

import type { HajjPackagePerson } from '@/lib/services/hajj-package/package-types';

interface SummaryRowProps {
  context: FactContext;
  /** 0 is the applicant. */
  number: number;
  person?: HajjPackagePerson;
  missing: string[];
  onEdit: () => void;
}

function titleOf({ context, number, person }: SummaryRowProps): string {
  const name = person ? personName(person, '') : '';
  if (number === 0) {
    return context.copy('celebrity.summary.self', { name });
  }
  return name || context.copy('travellers.name', { number });
}

/** One person of the summary: complete or not, and what was given. */
export default function CelebritySummaryRow(props: SummaryRowProps) {
  const { context, person, missing, onEdit } = props;
  const { copy } = context;
  const isComplete = missing.length === 0;
  const edge = isComplete ? 'border-r-[var(--hajj-accent)]' : 'border-r-[var(--hajj-surface-deep)]';
  return (
    <li className={`${CARD} flex flex-col gap-3 border-r-[13px] p-5 md:px-9 ${edge}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={CARD_TITLE_PERSON}>{titleOf(props)}</h3>
        <span className="text-[15px] font-medium text-[var(--hajj-ink)]">
          {isComplete
            ? `✓ ${copy('celebrity.summary.complete')}`
            : copy('celebrity.summary.incomplete')}
        </span>
      </div>
      {!isComplete && (
        <p className="text-sm">
          {copy('celebrity.summary.stillNeeded', { items: missing.join(', ') })}
        </p>
      )}
      {person?.passport_valid === false && (
        <p className={FIELD_WARNING}>{copy('passportWarning')}</p>
      )}
      {person && <CelebrityFacts facts={personFacts(context, person)} />}
      <button type="button" className={CH_LINK} onClick={onEdit}>
        {copy('celebrity.summary.change')}
      </button>
    </li>
  );
}
