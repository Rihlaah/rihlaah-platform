import { buildCreditChoice } from './amendment-credit-form';
import { isPaymentLinkUnpayable } from './amendment-payment-link';
import {
  activeOffer,
  activeUpgrades,
  baselineExtraQuantity,
  heldQuantity,
  isActiveUpgrade,
  mainBookerMustChange,
  quantityAfterChange,
  remainingPersons,
  type WizardContext,
} from './amendment-wizard-persons';
import { parseExtraKey, type PersonFields, type WizardState } from './amendment-wizard-state';

import type { AmendmentApplyRequest } from '@/lib/services/booking/amendment/amendment-apply-schema';
import type {
  AmendmentAdd,
  AmendmentCreditChoice,
  AmendmentExtrasChange,
  AmendmentRemove,
  AmendmentReplace,
  AmendmentRequest,
  AmendmentRoomChange,
} from '@/lib/services/booking/amendment/amendment-request.schema';

/**
 * Card #646: the `AmendmentRequest` body (report-645 §3) the wizard state
 * stands for. No prices: the server prices everything. Only what differs from
 * the booking is sent; extras quantities are the NEW totals (set semantics).
 */

type PreviewRequest = Omit<
  AmendmentRequest,
  'expected_total' | 'credit_choice' | 'send_payment_link'
>;

function personData(fields: PersonFields) {
  return {
    first_name: fields.first_name.trim(),
    last_name: fields.last_name.trim(),
    gender: fields.gender as 'male' | 'female',
    date_of_birth: fields.date_of_birth,
    email: fields.email.trim() || null,
  };
}

function buildAdd(state: WizardState): AmendmentAdd[] {
  return state.added.map((person) => ({
    client_ref: person.client_ref,
    ...personData(person),
    person_type_label: person.person_type_label,
  }));
}

function buildRemove(state: WizardState, context: WizardContext): AmendmentRemove[] {
  return context.base.persons
    .filter((person) => state.removed[person.booking_pilgrim_id])
    .map((person) => {
      const choice = state.removed[person.booking_pilgrim_id];
      const reassign = choice.extras === 'reassign' && Boolean(choice.reassign_to);
      return {
        booking_pilgrim_id: person.booking_pilgrim_id,
        extras: reassign ? 'reassign' : 'drop',
        reassign_to: reassign ? choice.reassign_to : null,
      };
    });
}

function buildReplace(state: WizardState, context: WizardContext): AmendmentReplace[] {
  return context.base.persons
    .filter((person) => state.replaced[person.booking_pilgrim_id])
    .map((person) => ({
      booking_pilgrim_id: person.booking_pilgrim_id,
      ...personData(state.replaced[person.booking_pilgrim_id]),
    }));
}

function existingRoomChanges(state: WizardState, context: WizardContext): AmendmentRoomChange[] {
  return context.base.persons
    .filter((person) => !state.removed[person.booking_pilgrim_id] && person.room_places > 0)
    .filter((person) => {
      const chosen = state.rooms[person.booking_pilgrim_id];
      return Boolean(chosen) && (Boolean(state.tripId) || chosen !== person.room_type_count_id);
    })
    .map((person) => ({
      booking_pilgrim_id: person.booking_pilgrim_id,
      room_type_count_id: state.rooms[person.booking_pilgrim_id],
    }));
}

function addedRoomChanges(state: WizardState, context: WizardContext): AmendmentRoomChange[] {
  return remainingPersons(state, context)
    .filter((person) => person.clientRef && person.roomPlaces > 0 && state.rooms[person.key])
    .map((person) => ({
      client_ref: person.key,
      room_type_count_id: state.rooms[person.key],
    }));
}

function ownerRef(ownerKey: string | null, state: WizardState) {
  if (!ownerKey) {
    return {};
  }
  const isAdded = state.added.some((person) => person.client_ref === ownerKey);
  return isAdded ? { client_ref: ownerKey } : { booking_pilgrim_id: ownerKey };
}

function isLiveOwner(ownerKey: string | null, state: WizardState, context: WizardContext) {
  if (!ownerKey) {
    return true;
  }
  if (state.added.some((person) => person.client_ref === ownerKey)) {
    return true;
  }
  const exists = context.base.persons.some((person) => person.booking_pilgrim_id === ownerKey);
  return exists && !state.removed[ownerKey];
}

function buildExtraQuantityChanges(
  state: WizardState,
  context: WizardContext,
): AmendmentExtrasChange[] {
  const offered = new Set(activeOffer(state, context).extras.map((extra) => extra.code));
  return Object.entries(state.extras)
    .map(([key, quantity]) => ({ ...parseExtraKey(key), quantity }))
    .filter((entry) => offered.has(entry.code) && !isActiveUpgrade(state, context, entry.code))
    .filter((entry) => isLiveOwner(entry.ownerKey, state, context))
    .filter((entry) => entry.quantity !== baselineExtraQuantity(state, context.base, entry))
    .map((entry) => ({
      ...ownerRef(entry.ownerKey, state),
      extra_code: entry.code,
      quantity: entry.quantity,
    }));
}

/**
 * Card #812: a hotel upgrade is sent per person, derived from the persons as they are after
 * the change. Only what differs from the booking is sent: a person who holds it keeps their
 * price, and the upgrade of a removed person lapses on the server.
 */
function buildUpgradeChanges(state: WizardState, context: WizardContext): AmendmentExtrasChange[] {
  const owners = [null, ...remainingPersons(state, context).map((person) => person.key)];
  return activeUpgrades(state, context).flatMap((offer) =>
    owners
      .map((ownerKey) => ({ ownerKey, code: offer.code }))
      .map((owner) => ({ ...owner, quantity: quantityAfterChange(state, context, owner) }))
      .filter((owner) => owner.quantity !== heldQuantity(context.base, owner.ownerKey, owner.code))
      .map((owner) => ({
        ...ownerRef(owner.ownerKey, state),
        extra_code: owner.code,
        quantity: owner.quantity,
      })),
  );
}

function buildExtrasChanges(state: WizardState, context: WizardContext): AmendmentExtrasChange[] {
  return [...buildExtraQuantityChanges(state, context), ...buildUpgradeChanges(state, context)];
}

function buildDiscount(state: WizardState): AmendmentRequest['discount'] {
  const { action, code } = state.discount;
  const needsCode = action === 'apply' || action === 'replace';
  return { action, code: needsCode ? code.trim() : null };
}

function buildMainBooker(state: WizardState, context: WizardContext): string | null {
  return mainBookerMustChange(state, context.base) ? state.mainBooker : null;
}

/** The body of the preview request (and the base of the apply request). */
export function buildAmendmentRequest(state: WizardState, context: WizardContext): PreviewRequest {
  return {
    expected_version: context.version,
    trip_change: state.tripId ? { to_trip_id: state.tripId } : null,
    add: buildAdd(state),
    remove: buildRemove(state, context),
    replace: buildReplace(state, context),
    main_booker: buildMainBooker(state, context),
    room_changes: [...existingRoomChanges(state, context), ...addedRoomChanges(state, context)],
    extras_changes: buildExtrasChanges(state, context),
    discount: buildDiscount(state),
  };
}

export type { PreviewRequest as AmendmentPreviewRequest };

/** The apply body; the wizard always sends a credit choice. */
export type WizardApplyRequest = AmendmentApplyRequest & { credit_choice: AmendmentCreditChoice };

export interface PreviewMoney {
  expected_total: number;
  balance_after: number;
  credit_after: number;
}

/**
 * The apply body: the request plus the total the overview showed, the credit
 * choice (B19) and whether to send a payment link (only when money is open and
 * the link can be paid).
 * Null while the credit amounts are not valid.
 */
export function buildApplyRequest(input: {
  state: WizardState;
  context: WizardContext;
  preview: PreviewMoney;
}): WizardApplyRequest | null {
  const { state, context, preview } = input;
  const creditChoice = buildCreditChoice(state.credit, preview.credit_after);
  if (!creditChoice) {
    return null;
  }
  return {
    ...buildAmendmentRequest(state, context),
    expected_total: preview.expected_total,
    credit_choice: creditChoice,
    send_payment_link:
      preview.balance_after > 0 && state.sendPaymentLink && !isPaymentLinkUnpayable(state, context),
  };
}
