import { z } from 'zod';

import { dutchText } from '@/lib/i18n/dutch-text';

import type { Translate } from '@/lib/i18n/translate';

// Card #683 (round 2): the short public Hajj pre-registration. Only the main booker, plus the
// number of co-travellers; their details come with a later profile step. Field shapes only; the
// rules that depend on the season live in hajj-registration-rules.ts. Shared by the form in guide
// step 1 and the public route. Every message is in the language of the visitor (card #703: the
// schema is built per request or per screen from a `hajj.public.validation` translator), also
// for a wrong type; `hajjRegistrationSchema` is the Dutch one.

export const HAJJ_GENDERS = ['male', 'female'] as const;
// The main booker is person 0 of a registration and of its draft folder.
export const HAJJ_MAIN_BOOKER_PERSON_KEY = 0;
// A season allows at most 50 persons (hajj_seasons.max_persons check); its own maximum narrows this.
export const HAJJ_MAX_COMPANIONS = 49;

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const PATH_MAX_LENGTH = 300;
const HONEYPOT_MAX_LENGTH = 500;
const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{5,19}$/;
const PASSPORT_NUMBER_PATTERN = /^[A-Za-z0-9]{5,20}$/;
const DRAFT_TOKEN_PATTERN = /^[0-9a-f]{48}$/;

function requiredText(message: string, tooLongMessage: string) {
  return z.string({ message }).trim().min(1, message).max(NAME_MAX_LENGTH, tooLongMessage);
}

function emailSchema(translate: Translate) {
  const invalid = translate('emailInvalid');
  return z
    .string({ message: translate('emailRequired') })
    .trim()
    .toLowerCase()
    .min(1, translate('emailRequired'))
    .max(EMAIL_MAX_LENGTH, invalid)
    .email(invalid);
}

function phoneSchema(translate: Translate) {
  return z
    .string({ message: translate('phoneRequired') })
    .trim()
    .min(1, translate('phoneRequired'))
    .regex(PHONE_PATTERN, translate('phoneInvalid'));
}

// Stored as Nusuk shows it: upper case, without spaces.
function passportNumberSchema(translate: Translate) {
  const invalid = translate('passportInvalid');
  return z
    .string({ message: invalid })
    .transform((value) => value.replace(/\s/g, '').toUpperCase())
    .pipe(z.string().regex(PASSPORT_NUMBER_PATTERN, invalid));
}

function companionCountSchema(translate: Translate) {
  const invalid = translate('companionInvalid');
  return z
    .number({ message: invalid })
    .int(invalid)
    .min(0, invalid)
    .max(HAJJ_MAX_COMPANIONS, translate('companionMaximum', { maximum: HAJJ_MAX_COMPANIONS }));
}

/** `translate` reads `hajj.public.validation`. */
export function createHajjRegistrationSchema(translate: Translate) {
  const technical = translate('technical');
  const documentPath = z
    .string({ message: technical })
    .max(PATH_MAX_LENGTH, technical)
    .nullable()
    .optional();
  return z.object(
    {
      first_name: requiredText(translate('firstNameRequired'), translate('tooLong')),
      last_name: requiredText(translate('lastNameRequired'), translate('tooLong')),
      gender: z.enum(HAJJ_GENDERS, { message: translate('genderInvalid') }),
      email: emailSchema(translate),
      phone: phoneSchema(translate),
      passport_number: passportNumberSchema(translate),
      companion_count: companionCountSchema(translate),
      passport_path: documentPath,
      photo_path: documentPath,
      consent: z.literal(true, { message: translate('consentRequired') }),
      draft_id: z.string({ message: technical }).uuid(technical).nullable().optional(),
      draft_token: z
        .string({ message: technical })
        .regex(DRAFT_TOKEN_PATTERN, technical)
        .nullable()
        .optional(),
      website: z.string({ message: technical }).max(HONEYPOT_MAX_LENGTH).optional(),
    },
    { message: technical },
  );
}

export const hajjRegistrationSchema = createHajjRegistrationSchema(
  dutchText('hajj.public.validation'),
);

export type HajjGender = (typeof HAJJ_GENDERS)[number];
export type HajjRegistrationInput = z.infer<typeof hajjRegistrationSchema>;
