// Card #703: one JSON file per namespace in every enabled language folder
// (src/lib/i18n/messages/<locale>/<namespace>.json). Add a namespace here and
// create the file in nl, en and ar in the same commit; the catalog test checks
// that every language has the same files, keys and placeholders.

export const MESSAGE_NAMESPACES = [
  'common',
  'auth',
  'profile',
  'navigation',
  'organization',
  'organizerUsers',
  'bookingNotes',
  'hajjSeasons',
  'email',
  'trips',
  'pilgrims',
  'options',
  'bookings',
  'hajj',
  'public',
] as const;

export type MessageNamespace = (typeof MESSAGE_NAMESPACES)[number];
