import { createTranslator } from 'next-intl';

import { DEFAULT_TIME_ZONE } from './format';
import authMessages from './messages/nl/auth.json';
import bookingsMessages from './messages/nl/bookings.json';
import commonMessages from './messages/nl/common.json';
import hajjMessages from './messages/nl/hajj.json';
import organizationMessages from './messages/nl/organization.json';
import pilgrimsMessages from './messages/nl/pilgrims.json';
import profileMessages from './messages/nl/profile.json';
import publicMessages from './messages/nl/public.json';
import tripsMessages from './messages/nl/trips.json';

import type { MessageTree } from './messages/load-messages';
import type { Translate } from './translate';

// Card #703: the Dutch text of a catalog key without React or a request. Plain
// helpers that must work outside rendering (message constants the proxy and
// the unit tests compare with, the Dutch default of a failure) read the nl
// catalog through this, so the Dutch copy has one source: the catalog.
// Anything shown to a user goes through the translator of the active language.

const DUTCH_MESSAGES: MessageTree = {
  auth: authMessages,
  bookings: bookingsMessages,
  common: commonMessages,
  hajj: hajjMessages,
  organization: organizationMessages,
  pilgrims: pilgrimsMessages,
  profile: profileMessages,
  public: publicMessages,
  trips: tripsMessages,
};

const DUTCH_INTL_TAG = 'nl-NL';

/**
 * A translator for the nl catalog; `namespace` can be a nested path such as
 * "auth.login". Without one the keys start at the file ("public.booking.hero").
 */
export function dutchText(namespace?: string): Translate {
  const translate = createTranslator({
    locale: DUTCH_INTL_TAG,
    messages: DUTCH_MESSAGES,
    namespace,
    timeZone: DEFAULT_TIME_ZONE,
  });
  return translate as unknown as Translate;
}
