import { describe, expect, it } from 'vitest';

import {
  describeMollieConnectReason,
  MOLLIE_CONNECT_FALLBACK_MESSAGE,
} from '@/lib/utils/mollie-connect-error-copy';

describe('describeMollieConnectReason', () => {
  it.each([
    ['denied', 'Je hebt de koppeling in Mollie geweigerd.'],
    ['state', 'De koppeling is verlopen of ongeldig. Probeer het opnieuw.'],
    ['exchange', 'Mollie gaf geen toegang. Probeer het opnieuw.'],
    [
      'no_profile',
      'Je Mollie-account heeft nog geen website-profiel. Dat heb je nodig om betalingen te ontvangen. Open het Mollie-dashboard en ga naar Instellingen > Website-profielen. Maak daar een profiel aan (een geldige website-URL is genoeg). Klik daarna opnieuw op "Koppel bestaand Mollie-account".',
    ],
    ['user', 'Log in met hetzelfde account waarmee je de koppeling startte.'],
  ])('maps %s to its Dutch sentence', (reason, sentence) => {
    expect(describeMollieConnectReason(reason)).toBe(sentence);
  });

  it.each(['code', 'profile', 'processor', 'internal', '', null, 'constructor', '__proto__'])(
    'falls back for %s',
    (reason) => {
      expect(describeMollieConnectReason(reason)).toBe(MOLLIE_CONNECT_FALLBACK_MESSAGE);
    },
  );
});
