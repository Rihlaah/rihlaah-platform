/**
 * Card #646: state of the "Boeking wijzigen" wizard. The reducer is pure; the
 * request body is derived from this state by `buildAmendmentRequest`.
 * Persons are keyed by `booking_pilgrim_id` (existing) or `client_ref` (added).
 */

export const WIZARD_STEPS = ['trip', 'persons', 'rooms', 'extras', 'discount', 'overview'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export type AmendmentGender = 'male' | 'female' | '';

export interface PersonFields {
  first_name: string;
  last_name: string;
  gender: AmendmentGender;
  date_of_birth: string;
  email: string;
}

export interface AddedPerson extends PersonFields {
  client_ref: string;
  /** Person-type CONFIG NAME of the (current or new) trip. */
  person_type_label: string;
}

export interface RemovedPerson {
  extras: 'drop' | 'reassign';
  reassign_to: string | null;
}

export type DiscountAction = 'keep' | 'apply' | 'replace' | 'remove';
export type CreditType = 'full' | 'partial' | 'none' | 'keep';

export interface CreditForm {
  type: CreditType;
  online: string;
  cash: string;
}

export interface WizardState {
  step: WizardStep;
  /** Target trip; null = the booking stays on its trip. */
  tripId: string | null;
  added: AddedPerson[];
  removed: Record<string, RemovedPerson>;
  replaced: Record<string, PersonFields>;
  /** New main booker (person key); only used when the main booker leaves. */
  mainBooker: string | null;
  /** Chosen room type per person key. */
  rooms: Record<string, string>;
  /** Chosen quantity per `extraKey(ownerKey, code)`; hotel upgrades are in `upgrades`. */
  extras: Record<string, number>;
  /** Card #812: the hotel upgrades the organizer switched on or off, by extra code. */
  upgrades: Record<string, boolean>;
  discount: { action: DiscountAction; code: string };
  credit: CreditForm;
  sendPaymentLink: boolean;
  nextRef: number;
}

export type WizardAction =
  | { type: 'goTo'; step: WizardStep }
  | { type: 'selectTrip'; tripId: string | null }
  | { type: 'applyRoomSuggestions'; suggestions: RoomSuggestion[] }
  | { type: 'addPerson'; person: Omit<AddedPerson, 'client_ref'> }
  | { type: 'updateAdded'; clientRef: string; person: Omit<AddedPerson, 'client_ref'> }
  | { type: 'removeAdded'; clientRef: string }
  | { type: 'removePerson'; bookingPilgrimId: string }
  | { type: 'undoRemove'; bookingPilgrimId: string }
  | { type: 'replacePerson'; bookingPilgrimId: string; person: PersonFields }
  | { type: 'undoReplace'; bookingPilgrimId: string }
  | { type: 'setMainBooker'; key: string | null }
  | { type: 'setRemovedExtras'; bookingPilgrimId: string; choice: RemovedPerson }
  | { type: 'setRoom'; key: string; roomTypeCountId: string }
  | { type: 'setExtra'; ownerKey: string | null; code: string; quantity: number }
  | { type: 'setUpgrade'; code: string; on: boolean }
  | { type: 'setDiscount'; action: DiscountAction; code: string }
  | { type: 'setCredit'; credit: CreditForm }
  | { type: 'setSendPaymentLink'; value: boolean };

export interface RoomSuggestion {
  booking_pilgrim_id: string;
  room_type_count_id: string | null;
}

export const CLIENT_REF_PREFIX = 'nieuw-';

export function initialWizardState(): WizardState {
  return {
    step: 'trip',
    tripId: null,
    added: [],
    removed: {},
    replaced: {},
    mainBooker: null,
    rooms: {},
    extras: {},
    upgrades: {},
    discount: { action: 'keep', code: '' },
    credit: { type: 'full', online: '', cash: '' },
    sendPaymentLink: true,
    nextRef: 1,
  };
}

/** Key of an extras entry; `null` owner = booking level. */
export function extraKey(ownerKey: string | null, code: string): string {
  return `${ownerKey ?? ''}|${code}`;
}

export function parseExtraKey(key: string): { ownerKey: string | null; code: string } {
  const separator = key.indexOf('|');
  const owner = key.slice(0, separator);
  return { ownerKey: owner || null, code: key.slice(separator + 1) };
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

function withoutOwner(extras: Record<string, number>, ownerKey: string): Record<string, number> {
  return Object.fromEntries(
    Object.entries(extras).filter(([key]) => parseExtraKey(key).ownerKey !== ownerKey),
  );
}

function dropReassignTo(removed: Record<string, RemovedPerson>, target: string) {
  return Object.fromEntries(
    Object.entries(removed).map(([id, choice]) => [
      id,
      choice.reassign_to === target ? { extras: 'drop' as const, reassign_to: null } : choice,
    ]),
  );
}

function forgetPerson(state: WizardState, key: string): WizardState {
  return {
    ...state,
    rooms: withoutKey(state.rooms, key),
    extras: withoutOwner(state.extras, key),
    removed: dropReassignTo(state.removed, key),
    mainBooker: state.mainBooker === key ? null : state.mainBooker,
  };
}

function addPerson(state: WizardState, person: Omit<AddedPerson, 'client_ref'>): WizardState {
  const clientRef = `${CLIENT_REF_PREFIX}${state.nextRef}`;
  return {
    ...state,
    added: [...state.added, { ...person, client_ref: clientRef }],
    nextRef: state.nextRef + 1,
  };
}

function updateAdded(
  state: WizardState,
  action: Extract<WizardAction, { type: 'updateAdded' }>,
): WizardState {
  return {
    ...state,
    added: state.added.map((item) =>
      item.client_ref === action.clientRef
        ? { ...action.person, client_ref: item.client_ref }
        : item,
    ),
  };
}

function removeAdded(state: WizardState, clientRef: string): WizardState {
  const forgotten = forgetPerson(state, clientRef);
  return { ...forgotten, added: state.added.filter((item) => item.client_ref !== clientRef) };
}

function removePerson(state: WizardState, id: string): WizardState {
  const forgotten = forgetPerson(state, id);
  return {
    ...forgotten,
    removed: { ...forgotten.removed, [id]: { extras: 'drop', reassign_to: null } },
    replaced: withoutKey(state.replaced, id),
  };
}

function applyRoomSuggestions(state: WizardState, suggestions: RoomSuggestion[]): WizardState {
  const rooms = { ...state.rooms };
  for (const suggestion of suggestions) {
    if (suggestion.room_type_count_id && !rooms[suggestion.booking_pilgrim_id]) {
      rooms[suggestion.booking_pilgrim_id] = suggestion.room_type_count_id;
    }
  }
  return { ...state, rooms };
}

// Room ids belong to one trip, so a trip choice starts the room step over.
function selectTrip(state: WizardState, tripId: string | null): WizardState {
  return tripId === state.tripId ? state : { ...state, tripId, rooms: {} };
}

type Handler = (state: WizardState, action: WizardAction) => WizardState;
type ActionOf<T extends WizardAction['type']> = Extract<WizardAction, { type: T }>;

const HANDLERS: { [K in WizardAction['type']]: (s: WizardState, a: ActionOf<K>) => WizardState } = {
  goTo: (state, action) => ({ ...state, step: action.step }),
  selectTrip: (state, action) => selectTrip(state, action.tripId),
  applyRoomSuggestions: (state, action) => applyRoomSuggestions(state, action.suggestions),
  addPerson: (state, action) => addPerson(state, action.person),
  updateAdded,
  removeAdded: (state, action) => removeAdded(state, action.clientRef),
  removePerson: (state, action) => removePerson(state, action.bookingPilgrimId),
  undoRemove: (state, action) => ({
    ...state,
    removed: withoutKey(state.removed, action.bookingPilgrimId),
  }),
  replacePerson: (state, action) => ({
    ...state,
    replaced: { ...state.replaced, [action.bookingPilgrimId]: action.person },
  }),
  undoReplace: (state, action) => ({
    ...state,
    replaced: withoutKey(state.replaced, action.bookingPilgrimId),
    mainBooker: state.mainBooker === action.bookingPilgrimId ? null : state.mainBooker,
  }),
  setMainBooker: (state, action) => ({ ...state, mainBooker: action.key }),
  setRemovedExtras: (state, action) => ({
    ...state,
    removed: { ...state.removed, [action.bookingPilgrimId]: action.choice },
  }),
  setRoom: (state, action) => ({
    ...state,
    rooms: { ...state.rooms, [action.key]: action.roomTypeCountId },
  }),
  setExtra: (state, action) => ({
    ...state,
    extras: { ...state.extras, [extraKey(action.ownerKey, action.code)]: action.quantity },
  }),
  setUpgrade: (state, action) => ({
    ...state,
    upgrades: { ...state.upgrades, [action.code]: action.on },
  }),
  setDiscount: (state, action) => ({
    ...state,
    discount: { action: action.action, code: action.code },
  }),
  setCredit: (state, action) => ({ ...state, credit: action.credit }),
  setSendPaymentLink: (state, action) => ({ ...state, sendPaymentLink: action.value }),
};

export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  const handler = HANDLERS[action.type] as Handler;
  return handler(state, action);
}

const CHANGE_FIELDS = [
  'tripId',
  'added',
  'removed',
  'replaced',
  'mainBooker',
  'rooms',
  'extras',
  'upgrades',
  'discount',
] as const;

/**
 * The organizer changed something the request carries. The step, the credit
 * split (defaulted from the preview) and the payment-link box do not count.
 */
export function isWizardDirty(state: WizardState): boolean {
  const initial = initialWizardState();
  return CHANGE_FIELDS.some(
    (field) => JSON.stringify(state[field]) !== JSON.stringify(initial[field]),
  );
}
