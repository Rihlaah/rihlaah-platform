import { translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { duplicatePassportTexts } from '@/lib/services/hajj/duplicate-passport';

import type { HajjPackageRefusal } from './package-outcome';
import type { Translate } from '@/lib/i18n/translate';

export interface HajjRefusalText {
  message: string;
  /** The sentence at the wrong field. */
  fieldMessage: string;
}

/** Card #764: what a refusal says, the same for both route families. Reads `hajj.public`. */
export function packageRefusalText(
  refusal: HajjPackageRefusal,
  translate: Translate,
): HajjRefusalText {
  const { nusukMessage, passport, reason } = refusal;
  if (passport) {
    const nameOf = (sortOrder: number) =>
      passport.names?.[sortOrder] || translate('package.travellers.name', { number: sortOrder });
    return duplicatePassportTexts(passport, nameOf, translate);
  }
  const message = nusukMessage
    ? translateNusukMessage(nusukMessage, translate)
    : translate(`package.api.${reason}`);
  return { message, fieldMessage: message };
}
