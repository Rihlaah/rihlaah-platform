import { z } from 'zod';

import { isRealCalendarDate, isTodayOrEarlier } from '@/lib/utils/calendar-date';

// Card #683: the public Hajj pre-registration (contract §3, phase 1). Field shapes only; the rules
// that depend on the season or on several persons live in hajj-registration-rules.ts. Shared by the
// wizard (per-step checks) and the public route (the whole payload).

export const HAJJ_PERSON_TYPES = ['adult', 'child', 'baby'] as const;
export const HAJJ_RELATIONSHIPS = [
  'self',
  'partner',
  'child',
  'parent',
  'sibling',
  'other',
] as const;
export const HAJJ_GENDERS = ['male', 'female'] as const;
export const HAJJ_REMARKS_MAX_LENGTH = 2000;
export const HAJJ_MAX_PERSON_KEY = 49;

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const SHORT_TEXT_MAX_LENGTH = 20;
const RELATIONSHIP_TEXT_MAX_LENGTH = 50;
const PATH_MAX_LENGTH = 300;
const HONEYPOT_MAX_LENGTH = 500;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{5,19}$/;
const PASSPORT_NUMBER_PATTERN = /^[A-Za-z0-9]{5,20}$/;
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const DRAFT_TOKEN_PATTERN = /^[0-9a-f]{48}$/;

export const HAJJ_EMAIL_MESSAGE = 'Vul een geldig e-mailadres in.';
export const HAJJ_PHONE_MESSAGE = 'Vul een geldig telefoonnummer in, bijvoorbeeld 0612345678.';

function requiredText(missingMessage: string, maxLength = NAME_MAX_LENGTH) {
  return z.string().trim().min(1, missingMessage).max(maxLength, 'Deze tekst is te lang.');
}

const requiredEmail = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Vul het e-mailadres in.')
  .max(EMAIL_MAX_LENGTH, HAJJ_EMAIL_MESSAGE)
  .email(HAJJ_EMAIL_MESSAGE);

const requiredPhone = z
  .string()
  .trim()
  .min(1, 'Vul het telefoonnummer in.')
  .regex(PHONE_PATTERN, HAJJ_PHONE_MESSAGE);

const calendarDate = (message: string) =>
  z.string().regex(DATE_PATTERN, message).refine(isRealCalendarDate, message);

const countryCode = (message: string) => z.string().regex(COUNTRY_CODE_PATTERN, message);

const optionalText = (maxLength: number) => z.string().trim().max(maxLength).nullable().optional();

const documentPath = z.string().max(PATH_MAX_LENGTH).nullable().optional();

export const hajjContactSchema = z.object({
  first_name: requiredText('Vul de voornaam in.'),
  last_name: requiredText('Vul de achternaam in.'),
  email: requiredEmail,
  phone: requiredPhone,
});

export const hajjAddressSchema = z.object({
  street: requiredText('Vul de straat in.'),
  house_number: requiredText('Vul het huisnummer in.', SHORT_TEXT_MAX_LENGTH),
  postal_code: requiredText('Vul de postcode in.', SHORT_TEXT_MAX_LENGTH),
  city: requiredText('Vul de plaats in.'),
  country_code: countryCode('Kies het land.'),
});

export const hajjEmergencySchema = z.object({
  name: requiredText('Vul de naam van uw noodcontact in.'),
  phone: requiredPhone,
  relationship: requiredText(
    'Vul in wie dit voor u is, bijvoorbeeld broer.',
    RELATIONSHIP_TEXT_MAX_LENGTH,
  ),
});

export const hajjPersonSchema = z.object({
  person_key: z.number().int().min(0).max(HAJJ_MAX_PERSON_KEY),
  person_type: z.enum(HAJJ_PERSON_TYPES),
  relationship: z.enum(HAJJ_RELATIONSHIPS, { message: 'Kies de relatie tot de hoofdaanmelder.' }),
  is_main_applicant: z.boolean(),
  first_name: requiredText('Vul de voornaam in zoals in het paspoort.'),
  last_name: requiredText('Vul de achternaam in zoals in het paspoort.'),
  gender: z.enum(HAJJ_GENDERS, { message: 'Kies man of vrouw.' }),
  date_of_birth: calendarDate('Vul een geldige geboortedatum in.').refine(
    isTodayOrEarlier,
    'De geboortedatum ligt in de toekomst.',
  ),
  nationality: countryCode('Kies de nationaliteit.'),
  email: optionalText(EMAIL_MAX_LENGTH),
  phone: optionalText(SHORT_TEXT_MAX_LENGTH),
  nusuk_account_email: optionalText(EMAIL_MAX_LENGTH),
  passport_number: z
    .string()
    .transform((value) => value.replace(/\s/g, '').toUpperCase())
    .pipe(
      z.string().regex(PASSPORT_NUMBER_PATTERN, 'Vul het paspoortnummer in (letters en cijfers).'),
    ),
  passport_expiry_date: calendarDate('Vul een geldige vervaldatum van het paspoort in.'),
  passport_path: documentPath,
  photo_path: documentPath,
});

export const hajjRegistrationSchema = z.object({
  contact: hajjContactSchema,
  address: hajjAddressSchema,
  emergency: hajjEmergencySchema,
  persons: z
    .array(hajjPersonSchema)
    .min(1, 'Meld minimaal één persoon aan.')
    .max(HAJJ_MAX_PERSON_KEY + 1),
  remarks: z
    .string()
    .trim()
    .max(
      HAJJ_REMARKS_MAX_LENGTH,
      `Uw opmerking mag hooguit ${HAJJ_REMARKS_MAX_LENGTH} tekens zijn.`,
    )
    .optional(),
  consent: z.literal(true, { message: 'Geef toestemming om uw aanmelding te versturen.' }),
  draft_id: z.string().uuid().nullable().optional(),
  draft_token: z.string().regex(DRAFT_TOKEN_PATTERN).nullable().optional(),
  website: z.string().max(HONEYPOT_MAX_LENGTH).optional(),
});

export type HajjPersonType = (typeof HAJJ_PERSON_TYPES)[number];
export type HajjRelationship = (typeof HAJJ_RELATIONSHIPS)[number];
export type HajjPersonInput = z.infer<typeof hajjPersonSchema>;
export type HajjRegistrationInput = z.infer<typeof hajjRegistrationSchema>;
