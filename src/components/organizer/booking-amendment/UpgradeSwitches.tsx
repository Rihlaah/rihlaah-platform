'use client';

import {
  activeUpgrades,
  remainingPersons,
  upgradeIsOn,
  upgradeTotal,
  type WizardContext,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { otherUpgradesOfSameStay } from '@/lib/booking-amendment/upgrade-rules';
import { canSelectUpgrade } from '@/lib/booking-extras/extra-limits';
import UpgradeCheckbox from '@/components/organizer/booking-amendment-extras/UpgradeCheckbox';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { Dispatch } from 'react';

/** Card #812: one checkbox per hotel upgrade; it is for the whole booking, never per person. */

interface SwitchesProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

/** Switching one on switches the other upgrade hotels of the same stay off. */
function switchUpgrade(props: SwitchesProps, code: string, on: boolean) {
  const { state, context, dispatch } = props;
  dispatch({ type: 'setUpgrade', code, on });
  if (on) {
    for (const other of otherUpgradesOfSameStay(activeUpgrades(state, context), code)) {
      dispatch({ type: 'setUpgrade', code: other, on: false });
    }
  }
}

export default function UpgradeSwitches(props: SwitchesProps) {
  const { state, context } = props;
  const { translate } = useAmendmentText();
  const upgrades = activeUpgrades(state, context);
  if (upgrades.length === 0) {
    return null;
  }
  const persons = remainingPersons(state, context);
  const withBed = persons.filter((person) => person.roomPlaces > 0).length;
  return (
    <div className="space-y-2 border-t border-gray-100 pt-4" data-testid="amendment-upgrades">
      <h4 className="font-medium text-gray-900">{translate('extrasStep.upgradeTitle')}</h4>
      {upgrades.map((extra) => (
        <UpgradeCheckbox
          key={extra.code}
          extra={extra}
          checked={upgradeIsOn(state, context, extra.code)}
          disabled={!canSelectUpgrade({ all: persons.length, withBed })}
          summary={upgradeTotal(state, context, extra)}
          onChange={(on) => switchUpgrade(props, extra.code, on)}
        />
      ))}
    </div>
  );
}
