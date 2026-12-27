'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import {
  activeOffer,
  baselineExtraQuantity,
  effectiveExtraQuantity,
  extraMaxPerPerson,
  fullName,
  remainingPersons,
  type WizardContext,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { MAX_EXTRA_QUANTITY } from '@/lib/booking-amendment/extras-matrix';
import { upgradeOffersOf } from '@/lib/booking-amendment/upgrade-rules';
import ExtrasMatrix from '@/components/organizer/booking-amendment-extras/ExtrasMatrix';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import UpgradeNotes from './UpgradeNotes';
import UpgradeSwitches from './UpgradeSwitches';
import { FieldLabel, TextInput } from './WizardControls';

import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentOptionPerson } from '@/lib/services/booking/amendment/amendment-options';
import type { ExtraOffer } from '@/lib/services/booking/amendment/amendment-types';
import type { Dispatch } from 'react';

interface StepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

function QuantityField(
  props: StepProps & { ownerKey: string | null; extra: ExtraOffer; label: string },
) {
  const { state, context, dispatch, ownerKey, extra } = props;
  const id = `amendment-extra-${ownerKey ?? 'booking'}-${extra.code}`;
  const value = effectiveExtraQuantity(state, context.base, { ownerKey, code: extra.code });
  // The pool holds at most one per person for an extra with a maximum of 1.
  const max =
    extraMaxPerPerson(state, context, extra.code) === 1
      ? remainingPersons(state, context).length
      : MAX_EXTRA_QUANTITY;
  const change = (text: string) => {
    const quantity = Math.min(Math.max(Math.trunc(Number(text) || 0), 0), max);
    dispatch({ type: 'setExtra', ownerKey, code: extra.code, quantity });
  };
  return (
    <div>
      <FieldLabel htmlFor={id}>{props.label}</FieldLabel>
      <TextInput
        id={id}
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </div>
  );
}

function BookingExtraCheckbox({
  state,
  context,
  dispatch,
  extra,
}: StepProps & { extra: ExtraOffer }) {
  const { translate, locale } = useAmendmentText();
  const owner = { ownerKey: null, code: extra.code };
  const checked = effectiveExtraQuantity(state, context.base, owner) > 0;
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) =>
          dispatch({
            type: 'setExtra',
            ownerKey: null,
            code: extra.code,
            quantity: event.target.checked ? 1 : 0,
          })
        }
      />
      {translate('extrasStep.perBookingPrice', {
        name: extra.name,
        price: formatEuro(extra.unit_price, locale),
      })}
    </label>
  );
}

/** What a removed person's extras are; the upgrade lapses with the person, so it is not listed. */
function heldSummary(context: WizardContext, id: string): string {
  const upgrades = new Set(upgradeOffersOf(context.base.extras).map((offer) => offer.code));
  return context.base.extras_held
    .filter(
      (item) =>
        item.booking_pilgrim_id === id && item.quantity > 0 && !upgrades.has(item.extra_code),
    )
    .map((item) => `${item.quantity}× ${item.name}`)
    .join(', ');
}

function RemovedExtrasChoice(props: StepProps & { person: AmendmentOptionPerson }) {
  const { state, context, dispatch, person } = props;
  const { translate } = useAmendmentText();
  const id = person.booking_pilgrim_id;
  const choice = state.removed[id];
  const selected = choice?.extras === 'reassign' ? choice.reassign_to : 'drop';
  const set = (value: string) =>
    dispatch({
      type: 'setRemovedExtras',
      bookingPilgrimId: id,
      choice:
        value === 'drop'
          ? { extras: 'drop', reassign_to: null }
          : { extras: 'reassign', reassign_to: value },
    });
  const name = fullName(person.first_name, person.last_name);
  return (
    <fieldset
      className="rounded-lg border border-yellow-300 bg-yellow-50 p-4"
      data-testid={`amendment-removed-extras-${id}`}
    >
      <legend className="px-1 font-medium text-gray-900" data-ph-mask>
        {translate('extrasStep.removedLegend', { name, summary: heldSummary(context, id) })}
      </legend>
      {[
        { key: 'drop', label: translate('extrasStep.drop') },
        ...remainingPersons(state, context).map((other) => ({
          key: other.key,
          label: translate('extrasStep.linkTo', { name: other.name }),
        })),
      ].map((option) => (
        <label key={option.key} className="flex items-center gap-2 py-1">
          <input
            type="radio"
            name={`amendment-removed-extras-${id}`}
            checked={selected === option.key}
            onChange={() => set(option.key)}
          />
          {/* Only the "keep with nobody" choice names no person. */}
          <span data-ph-mask={option.key !== 'drop' || undefined}>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

function PersonExtras(props: StepProps & { extras: ExtraOffer[] }) {
  const { state, context, dispatch } = props;
  const persons = remainingPersons(state, context);
  if (persons.length === 0 || props.extras.length === 0) {
    return null;
  }
  return (
    <ExtrasMatrix
      persons={persons}
      extras={props.extras.map((extra) => ({
        ...extra,
        maxPerPerson: extraMaxPerPerson(state, context, extra.code),
      }))}
      quantityOf={(ownerKey, code) =>
        effectiveExtraQuantity(state, context.base, { ownerKey, code })
      }
      onChange={(ownerKey, code, quantity) =>
        dispatch({ type: 'setExtra', ownerKey, code, quantity })
      }
    />
  );
}

function BookingExtras(props: StepProps & { perPerson: ExtraOffer[]; perBooking: ExtraOffer[] }) {
  const { translate } = useAmendmentText();
  const pool = props.perPerson.filter(
    (extra) =>
      baselineExtraQuantity(props.state, props.context.base, { ownerKey: null, code: extra.code }) >
      0,
  );
  if (props.perBooking.length === 0 && pool.length === 0) {
    return null;
  }
  return (
    <div className="space-y-2 border-t border-gray-100 pt-4">
      <h4 className="font-medium text-gray-900">{translate('extrasStep.perBooking')}</h4>
      {props.perBooking.map((extra) => (
        <BookingExtraCheckbox key={extra.code} {...props} extra={extra} />
      ))}
      {pool.map((extra) => (
        <QuantityField
          key={extra.code}
          {...props}
          ownerKey={null}
          extra={extra}
          label={translate('extrasStep.notAssigned', { extra: extra.name })}
        />
      ))}
    </div>
  );
}

/**
 * Card #646 step 3 — Extra's: per-person quantities, booking-level extras, extras of removed persons.
 * Card #812: a hotel upgrade is one checkbox for the whole booking, not a quantity per person.
 */
export default function ExtrasStep(props: StepProps) {
  const { translate } = useAmendmentText();
  const extras = activeOffer(props.state, props.context).extras;
  const perBooking = extras.filter((extra) => extra.price_type === 'per_booking');
  const perPerson = extras.filter((extra) => extra.price_type !== 'per_booking' && !extra.upgrade);
  const removedWithExtras = props.context.base.persons.filter(
    (person) =>
      props.state.removed[person.booking_pilgrim_id] &&
      heldSummary(props.context, person.booking_pilgrim_id),
  );
  return (
    <div className="space-y-4" data-testid="amendment-step-extras">
      {removedWithExtras.map((person) => (
        <RemovedExtrasChoice key={person.booking_pilgrim_id} {...props} person={person} />
      ))}
      <PersonExtras {...props} extras={perPerson} />
      <UpgradeSwitches {...props} />
      <UpgradeNotes state={props.state} context={props.context} extras={extras} />
      <BookingExtras {...props} perPerson={perPerson} perBooking={perBooking} />
      {extras.length === 0 && (
        <p className="text-sm text-gray-600">{translate('extrasStep.none')}</p>
      )}
    </div>
  );
}
