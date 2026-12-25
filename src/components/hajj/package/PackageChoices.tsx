'use client';

import {
  CHOICE_CARD,
  PANEL_CARD,
  PRIMARY_BUTTON,
  ROW_TEXT,
  ROW_TITLE,
  SECONDARY_BUTTON,
} from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

export type PackageChoice = 'bought' | 'none' | null;

interface PackageChoicesProps {
  chosen: PackageChoice;
  organization: string;
  onBought: () => void;
  onNone: () => void;
}

const SELECTED = 'ring-2 ring-[var(--hajj-accent)]';

/** The two answers, always on top of an open registration. */
export default function PackageChoices(props: PackageChoicesProps) {
  const copy = useHajjPackageCopy();
  const values = { organization: props.organization };
  const choices = [
    { key: 'bought' as const, hint: 'choice.boughtHint', onClick: props.onBought },
    { key: 'none' as const, hint: 'choice.noneHint', onClick: props.onNone },
  ];
  return (
    <fieldset className="grid gap-4 md:grid-cols-2">
      <legend className="sr-only">{copy('choice.legend')}</legend>
      {choices.map((choice) => (
        <button
          key={choice.key}
          type="button"
          aria-pressed={props.chosen === choice.key}
          onClick={choice.onClick}
          className={`${CHOICE_CARD} flex flex-col gap-2 p-6 text-start ${props.chosen === choice.key ? SELECTED : ''}`}
        >
          <span className={ROW_TITLE}>{copy(`choice.${choice.key}`, values)}</span>
          <span className={ROW_TEXT}>{copy(choice.hint, values)}</span>
        </button>
      ))}
    </fieldset>
  );
}

interface NoPackageConfirmProps {
  organization: string;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function NoPackageConfirm(props: NoPackageConfirmProps) {
  const copy = useHajjPackageCopy();
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby="hajj-package-confirm">
      <h2 id="hajj-package-confirm" className={CARD_TITLE_SECTION}>
        {copy('confirm.title')}
      </h2>
      <p>{copy('confirm.body', { organization: props.organization })}</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={props.isBusy}
          onClick={props.onConfirm}
        >
          {copy('confirm.yes')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={props.onCancel}>
          {copy('confirm.cancel')}
        </button>
      </div>
    </section>
  );
}
