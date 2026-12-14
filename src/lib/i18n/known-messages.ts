import { dutchText } from './dutch-text';

import type { Translate } from './translate';

// Card #703: some plain code keeps a Dutch message that tests or callers
// compare with (a validation message, a refusal, an error held in state). The
// Dutch text comes from the nl catalog, and the screen shows the message in the
// reader's language through `translate`. A text that is not one of the known
// messages (for example a raw technical error) is returned unchanged.

export interface KnownMessages<Key extends string> {
  /** The Dutch text of every known message, by catalog key. */
  dutch: Record<Key, string>;
  /** The message in the language of `translate`, or the message itself when unknown. */
  translate: (message: string, translate: Translate) => string;
}

export function knownMessages<Key extends string>(
  namespace: string,
  keys: readonly Key[],
): KnownMessages<Key> {
  const dutchTranslate = dutchText(namespace);
  const dutch = Object.fromEntries(keys.map((key) => [key, dutchTranslate(key)])) as Record<
    Key,
    string
  >;
  return {
    dutch,
    translate: (message, translate) => {
      const key = keys.find((candidate) => dutch[candidate] === message);
      return key ? translate(key) : message;
    },
  };
}
