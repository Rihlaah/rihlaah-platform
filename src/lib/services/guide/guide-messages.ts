import { dutchText } from '@/lib/i18n/dutch-text';
import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the answers of the guide services. The Dutch texts come from the
// nl catalog (trips.guides.serverMessages); the server action answers them in
// the language of the request through localizeGuideMessage.

const guideMessages = knownMessages('trips.guides.serverMessages', [
  'accountFailed',
  'notAuthorized',
  'profileNotFound',
  'onlyOrganizers',
  'ownOrganization',
  'unexpected',
  'added',
  'addedWithoutAccountPages',
  'appDisabled',
]);

export const GUIDE_MESSAGES = guideMessages.dutch;

const PROFILE_ERROR_STEPS = [
  'checkUser',
  'updateRoles',
  'createUser',
  'checkGuide',
  'updateGuide',
  'createGuide',
] as const;
const DUTCH_PROFILE_ERRORS = dutchText('trips.guides.profileErrors');

// "Fout bij aanmaken begeleider: <detail>": the detail is a raw technical message and stays as it is.
function localizeProfileError(message: string, translate: Translate): string | null {
  for (const step of PROFILE_ERROR_STEPS) {
    const prefix = DUTCH_PROFILE_ERRORS(step, { detail: '' });
    if (message.startsWith(prefix)) {
      return translate(step, { detail: message.slice(prefix.length) });
    }
  }
  return null;
}

export interface GuideMessageTranslators {
  /** Namespace trips.guides.serverMessages */
  messages: Translate;
  /** Namespace trips.guides.profileErrors */
  profileErrors: Translate;
}

/** A guide-service message in the language of the translators. */
export function localizeGuideMessage(
  message: string,
  translators: GuideMessageTranslators,
): string {
  return (
    localizeProfileError(message, translators.profileErrors) ??
    guideMessages.translate(message, translators.messages)
  );
}
