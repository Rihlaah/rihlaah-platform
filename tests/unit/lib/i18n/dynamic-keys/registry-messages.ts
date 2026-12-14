import { knownMessagesOf } from './domains';
import { type Lookup, lookup } from './registry';

import type { KnownMessageGroup } from './domains';

// Card #703: the code that keeps a Dutch message and shows the catalog text for the messages it
// knows (`knownMessages(namespace, keys)` in src/lib/i18n/known-messages.ts). The keys of each
// group come straight from the `knownMessages(...)` call, so the group and its check cannot drift.

const ROOM_EDIT =
  'src/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/room-edit-errors.ts';
const CATEGORY = 'src/lib/booking-settings/category-messages.ts';

function group(file: string, index = 0): KnownMessageGroup {
  return knownMessagesOf(file)[index];
}

function ofGroup(file: string, call: string, index = 0): Lookup {
  const { namespace, keys } = group(file, index);
  return lookup(file, call, keys, namespace);
}

export const MESSAGE_LOOKUPS: Lookup[] = [
  ofGroup(ROOM_EDIT, 'translate(message)'),
  ofGroup('src/lib/services/trip/trip-refusals.ts', 'translate(message)'),
  ofGroup('src/lib/services/trip/trip-api-messages.ts', 'translate(message)'),
  ofGroup('src/lib/services/guide/guide-messages.ts', 'translate(message)'),
  ofGroup('src/lib/passport-photo/passport-photo-messages.ts', 'translate(message)'),
  ofGroup('src/lib/i18n/pilgrim-messages.ts', 'translate(message)'),
  ofGroup(CATEGORY, 'translate(message)', 0),
  ofGroup(CATEGORY, 'translate(fromCategories)', 1),
  ofGroup(CATEGORY, 'translate(fromBackend)', 2),
];
