import { AUTH_EXEMPTIONS, AUTH_LOOKUPS } from './registry-auth';
import { COMPONENT_EXEMPTIONS, COMPONENT_LOOKUPS } from './registry-components';
import { DASHBOARD_EXEMPTIONS, DASHBOARD_LOOKUPS } from './registry-dashboard';
import { HAJJ_EXEMPTIONS, HAJJ_LOOKUPS } from './registry-hajj';
import { LIB_EXEMPTIONS, LIB_LOOKUPS } from './registry-lib';
import { MESSAGE_LOOKUPS } from './registry-messages';
import { PUBLIC_EXEMPTIONS, PUBLIC_LOOKUPS } from './registry-public';
import { TRIP_DEFAULTS_LOOKUPS } from './registry-trip-defaults';

import type { Exemption, Lookup } from './registry';

// Card #703: every registry of dynamic translator calls, by area.

export const ALL_LOOKUPS: Lookup[] = [
  ...AUTH_LOOKUPS,
  ...DASHBOARD_LOOKUPS,
  ...TRIP_DEFAULTS_LOOKUPS,
  ...MESSAGE_LOOKUPS,
  ...LIB_LOOKUPS,
  ...COMPONENT_LOOKUPS,
  ...PUBLIC_LOOKUPS,
  ...HAJJ_LOOKUPS,
];
export const ALL_EXEMPTIONS: Exemption[] = [
  ...AUTH_EXEMPTIONS,
  ...DASHBOARD_EXEMPTIONS,
  ...LIB_EXEMPTIONS,
  ...COMPONENT_EXEMPTIONS,
  ...PUBLIC_EXEMPTIONS,
  ...HAJJ_EXEMPTIONS,
];

/** Wrappers that take a Dutch MESSAGE, not a key; known-message-keys.test.ts covers their lists. */
export const WRAPPER_CALLEES = new Set<string>([
  'translateBookingMessage',
  'translateBookingSettingsMessage',
  'translateExtrasMessage',
  'translateHelperMessage',
  'translateNusukMessage',
  'translatePassportPhotoMessage',
  'translatePilgrimMessage',
  'translateRoomEditError',
]);
