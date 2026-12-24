'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { fullName, type WizardContext } from '@/lib/booking-amendment/amendment-wizard-persons';
import { upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import StandardModal from '@/components/modals/StandardModal';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { WizardButton } from './WizardControls';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { Dispatch } from 'react';

/** Card #804: the chosen trip does not offer the booked hotel upgrade, so it lapses. */

interface DialogProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

/** The held upgrades that the target trip does not offer. */
function droppedUpgrades({ state, context }: DialogProps) {
  const { base, target } = context;
  if (!state.tripId || !target) {
    return [];
  }
  const offered = new Set(target.extras.map((extra) => extra.code));
  const lapsing = upgradeOffersOf(base.extras).filter((extra) => !offered.has(extra.code));
  return lapsing.flatMap((extra) =>
    base.extras_held
      .filter((item) => item.extra_code === extra.code)
      .map((item) => ({ extra, item })),
  );
}

export default function UpgradeDroppedDialog(props: DialogProps) {
  const { context, dispatch } = props;
  const { translate, locale } = useAmendmentText();
  const dropped = droppedUpgrades(props);
  if (dropped.length === 0 || !context.target) {
    return null;
  }
  const trip = context.target.offer_trip.name;
  const nameOf = (id: string | null) => {
    const person = context.base.persons.find((item) => item.booking_pilgrim_id === id);
    return person ? fullName(person.first_name, person.last_name, context.unknownName) : '';
  };
  const otherTrip = () => dispatch({ type: 'selectTrip', tripId: null });
  return (
    <StandardModal
      isOpen
      title={translate('upgrade.droppedTitle')}
      onClose={otherTrip}
      showCloseButton={false}
      maxWidth="md"
    >
      <div data-testid="amendment-upgrade-dropped" className="space-y-3">
        {dropped.map(({ extra, item }) => (
          <p key={`${item.booking_pilgrim_id}-${extra.code}`} className="text-gray-800">
            {translate('upgrade.dropped', {
              trip,
              city: extra.upgrade.city,
              extra: item.name,
              person: nameOf(item.booking_pilgrim_id),
              amount: formatEuro(item.amount ?? 0, locale),
            })}
          </p>
        ))}
        <div className="flex flex-wrap justify-end gap-3">
          <WizardButton onClick={otherTrip}>{translate('upgrade.otherTrip')}</WizardButton>
          <WizardButton
            variant="primary"
            onClick={() => dispatch({ type: 'goTo', step: 'persons' })}
          >
            {translate('upgrade.continue')}
          </WizardButton>
        </div>
      </div>
    </StandardModal>
  );
}
