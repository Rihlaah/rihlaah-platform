// Whose photo the tool makes: the reader's own, or that of a co-traveller. The texts that speak to
// the reader ("uw paspoort") then speak about that person ("het paspoort van deze reiziger").

export type PhotoSubject = 'self' | 'traveller';

/** Keys below `hajj.public`: the reader's own text, and the text about a co-traveller. */
const TRAVELLER_KEY: Readonly<Record<string, string>> = {
  'photo.choose.help.pasfoto': 'photo.traveller.help.pasfoto',
  'photo.choose.help.passport': 'photo.traveller.help.passport',
  'photo.choose.guidance.pasfoto.1': 'photo.traveller.guidance.pasfoto.1',
  'photo.choose.guidance.pasfoto.2': 'photo.traveller.guidance.pasfoto.2',
  'photo.choose.guidance.pasfoto.3': 'photo.traveller.guidance.pasfoto.3',
  'photo.choose.guidance.passport.1': 'photo.traveller.guidance.passport.1',
  'photo.choose.guidance.passport.2': 'photo.traveller.guidance.passport.2',
  'photo.choose.cameraSelfie': 'photo.choose.cameraPassport',
  'photo.crop.pasfotoTitle': 'photo.traveller.crop.pasfotoTitle',
  'photo.crop.passportAlt': 'photo.traveller.crop.passportAlt',
  'photo.crop.previewLabel': 'photo.traveller.crop.previewLabel',
  'photo.crop.previewCaption': 'photo.traveller.crop.previewCaption',
  'photo.review.altPasfoto': 'photo.traveller.review.altPasfoto',
  'photo.review.altPassport': 'photo.traveller.review.altPassport',
  'nusuk.messages.pdf': 'photo.traveller.messages.pdf',
  'nusuk.messages.backgroundWarning': 'photo.traveller.messages.backgroundWarning',
};

export const TRAVELLER_PHOTO_KEYS: readonly string[] = Object.keys(TRAVELLER_KEY);

export function photoCopyKeyFor(subject: PhotoSubject, key: string): string {
  return subject === 'traveller' ? (TRAVELLER_KEY[key] ?? key) : key;
}
