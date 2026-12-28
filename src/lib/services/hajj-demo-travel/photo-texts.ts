// What the Demo Travel Hajj page says about a photo that could not be uploaded.

import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';

type MissingKey = NonNullable<ReturnType<typeof missingPhotosKey>>;

const NOT_YOUR_FAULT =
  'Dat ligt niet aan jou. Je kunt je aanmelding nu al versturen, zonder deze foto. De foto kun je later aan ons geven.';

export const PHOTO_NOT_SENT: Record<NusukPhotoKind, string> = {
  pasfoto: `Het versturen van je pasfoto is niet gelukt. ${NOT_YOUR_FAULT}`,
  passport: `Het versturen van de foto van je paspoort is niet gelukt. ${NOT_YOUR_FAULT}`,
};

export const PHOTO_CHOOSE_AGAIN = 'Wil je het nog eens proberen? Kies dan je foto opnieuw.';

export const PHOTO_STILL_MISSING: Record<MissingKey, string> = {
  pasfoto:
    'Let op: je pasfoto is nog niet bij ons. Je aanmelding is wel binnen. De foto kun je later aan ons geven.',
  passport:
    'Let op: de foto van je paspoort is nog niet bij ons. Je aanmelding is wel binnen. De foto kun je later aan ons geven.',
  both: 'Let op: je pasfoto en de foto van je paspoort zijn nog niet bij ons. Je aanmelding is wel binnen. De foto’s kun je later aan ons geven.',
};

export const PHOTO_NOT_SENT_SUMMARY: Record<MissingKey, string> = {
  pasfoto: 'Pasfoto niet verstuurd',
  passport: 'Paspoortkopie niet verstuurd',
  both: 'Foto’s niet verstuurd',
};
