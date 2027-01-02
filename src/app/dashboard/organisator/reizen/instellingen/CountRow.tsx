'use client';

import SettingRow from './SettingRow';
import Stepper from './Stepper';

interface CountRowProps {
  label: string;
  /** Names the buttons when the label says more than the setting. */
  shortLabel?: string;
  hint?: string;
  value: number;
  disabled: boolean;
  onStep: (direction: 1 | -1) => void;
}

export default function CountRow(props: CountRowProps) {
  const { label, shortLabel, hint, value, disabled, onStep } = props;
  return (
    <SettingRow label={label} hint={hint}>
      <Stepper label={shortLabel ?? label} disabled={disabled} onStep={onStep}>
        <output aria-label={label}>{value}</output>
      </Stepper>
    </SettingRow>
  );
}
