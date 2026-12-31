import { z } from 'zod';

import { HAJJ_ROOM_TYPES } from './hajj-package.schema';
import { hajjPackageTokenSchema } from './hajj-package-requests.schema';
import { HAJJ_GENDERS, HAJJ_MAX_COMPANIONS } from './hajj-registration.schema';

import type { Translate } from '@/lib/i18n/translate';

// Card #768: the body of "save" on the personal Hajj package page, shared by the form, the public
// route and the site API. Strict: an unknown key is refused. An absent key keeps the stored value,
// null or blank clears it (documents are never cleared). The database checks what depends on the
// registration: the package, its room types, the season maximum and unique passport numbers.
// Card #830: this is step 2. A body with `package_id` is the old save of both steps at once, still
// sent by a client site that is not updated yet.

/** A customer adds adults and children only. */
export const HAJJ_CUSTOMER_PERSON_TYPES = ['adult', 'child'] as const;
export const HAJJ_RELATIONSHIPS = [
  'self',
  'partner',
  'child',
  'parent',
  'sibling',
  'other',
] as const;

const NAME_MAX = 100;
const SHORT_MAX = 30;
const TEXT_MAX = 200;
const EMAIL_MAX = 254;
const PATH_MAX = 300;
const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{5,19}$/;
const PASSPORT_PATTERN = /^[A-Z0-9]{5,20}$/;
const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_LENGTH = 10;

/** True for blank, or an existing calendar day written as YYYY-MM-DD. */
function isBlankOrDate(value: string): boolean {
  if (value === '') {
    return true;
  }
  const parsed = DATE_PATTERN.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  return (
    parsed !== null &&
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, ISO_DATE_LENGTH) === value
  );
}

interface Messages {
  technical: string;
  tooLong: string;
  translate: Translate;
}

function text({ technical, tooLong }: Messages, max: number) {
  return z.string({ message: technical }).trim().max(max, tooLong).nullable().optional();
}

function blankOr(messages: Messages, pattern: RegExp, message: string) {
  return z
    .string({ message: messages.technical })
    .trim()
    .refine((value) => value === '' || pattern.test(value), message)
    .nullable()
    .optional();
}

function countryCode(messages: Messages) {
  const message = messages.translate('countryInvalid');
  return z
    .string({ message: messages.technical })
    .trim()
    .toUpperCase()
    .refine((value) => value === '' || COUNTRY_PATTERN.test(value), message)
    .nullable()
    .optional();
}

function date(messages: Messages) {
  const message = messages.translate('dateInvalid');
  return z
    .string({ message: messages.technical })
    .refine(isBlankOrDate, message)
    .nullable()
    .optional();
}

function email(messages: Messages) {
  const message = messages.translate('emailInvalid');
  return z
    .string({ message: messages.technical })
    .trim()
    .toLowerCase()
    .max(EMAIL_MAX, message)
    .refine((value) => value === '' || z.email().safeParse(value).success, message)
    .nullable()
    .optional();
}

/** The fields the main applicant and a traveller share. */
function personShape(messages: Messages) {
  return {
    date_of_birth: date(messages),
    nationality: countryCode(messages),
    passport_expiry_date: date(messages),
    nusuk_account_email: email(messages),
    room_type: z.enum(HAJJ_ROOM_TYPES, { message: messages.technical }).nullable().optional(),
    passport_path: text(messages, PATH_MAX),
    photo_path: text(messages, PATH_MAX),
  };
}

function requiredName(messages: Messages, message: string) {
  return z.string({ message }).trim().min(1, message).max(NAME_MAX, messages.tooLong);
}

/** A passport number without spaces. */
function passportNumber(messages: Messages) {
  const passport = messages.translate('passportInvalid');
  return z
    .string({ message: passport })
    .transform((value) => value.replace(/\s/g, '').toUpperCase())
    .pipe(z.string().regex(PASSPORT_PATTERN, passport));
}

/** What everyone who travels must have before the details are handed in. */
function requiredIdentity(messages: Messages) {
  const { translate } = messages;
  return {
    first_name: requiredName(messages, translate('firstNameRequired')),
    last_name: requiredName(messages, translate('lastNameRequired')),
    gender: z.enum(HAJJ_GENDERS, { message: translate('genderInvalid') }),
    passport_number: passportNumber(messages),
  };
}

/** Kept for later: blank, or a passport number. */
function openPassportNumber(messages: Messages) {
  const blank = z.literal('').transform(() => null);
  return z
    .union([blank, passportNumber(messages)], {
      message: messages.translate('passportInvalid'),
    })
    .nullable()
    .optional();
}

/** Kept for later: the same fields, each of them may still be open. */
function openIdentity(messages: Messages) {
  const blank = z.literal('').transform(() => null);
  return {
    first_name: text(messages, NAME_MAX),
    last_name: text(messages, NAME_MAX),
    gender: z
      .union([z.enum(HAJJ_GENDERS), blank], { message: messages.translate('genderInvalid') })
      .nullable()
      .optional(),
    passport_number: openPassportNumber(messages),
  };
}

function companionSchema<Identity extends z.ZodRawShape>(messages: Messages, identity: Identity) {
  const { technical, translate } = messages;
  return z
    .object({
      ...identity,
      id: z.string({ message: technical }).uuid(technical).optional(),
      person_type: z.enum(HAJJ_CUSTOMER_PERSON_TYPES, { message: technical }),
      relationship: z.enum(HAJJ_RELATIONSHIPS, { message: technical }).nullable().optional(),
      email: email(messages),
      phone: blankOr(messages, PHONE_PATTERN, translate('phoneInvalid')),
      ...personShape(messages),
    })
    .strict();
}

function addressSchema(messages: Messages) {
  return z
    .object({
      street: text(messages, TEXT_MAX),
      house_number: text(messages, SHORT_MAX),
      postal_code: text(messages, SHORT_MAX),
      city: text(messages, NAME_MAX),
      country_code: countryCode(messages),
    })
    .strict();
}

function emergencySchema(messages: Messages) {
  return z
    .object({
      name: text(messages, TEXT_MAX),
      phone: blankOr(messages, PHONE_PATTERN, messages.translate('phoneInvalid')),
      relationship: text(messages, NAME_MAX),
    })
    .strict();
}

function companionList<Companion extends z.ZodType>(messages: Messages, companion: Companion) {
  return z
    .array(companion, { message: messages.technical })
    .max(HAJJ_MAX_COMPANIONS, messages.translate('companionMaximum'));
}

/**
 * Card #860: `passport` is the rule for the main applicant's number. It may be absent: a client site
 * that does not send it yet leaves the stored one as it is.
 */
function detailsShape<Passport extends z.ZodType>(messages: Messages, passport: Passport) {
  return {
    token: hajjPackageTokenSchema,
    room_type: z.enum(HAJJ_ROOM_TYPES, { message: messages.technical }).nullable().optional(),
    nusuk_reference: text(messages, NAME_MAX),
    nusuk_confirmation_path: text(messages, PATH_MAX),
    main_applicant: z
      .object({ ...personShape(messages), passport_number: passport })
      .strict()
      .optional(),
    address: addressSchema(messages).optional(),
    emergency: emergencySchema(messages).optional(),
  };
}

/**
 * `submit: false` keeps what is there without handing it in; the travellers may then be incomplete
 * (card #764). `translate` reads `hajj.public.package.validation`.
 */
export function createHajjPackageSaveSchema(translate: Translate) {
  const technical = translate('technical');
  const messages = { technical, tooLong: translate('tooLong'), translate };
  const packageRequired = translate('packageRequired');
  const complete = companionSchema(messages, requiredIdentity(messages));
  const open = companionSchema(messages, openIdentity(messages));
  return z.discriminatedUnion(
    'submit',
    [
      z
        .object({
          ...detailsShape(messages, passportNumber(messages).optional()),
          submit: z.literal(true).optional(),
          package_id: z.string({ message: packageRequired }).uuid(packageRequired).optional(),
          companions: companionList(messages, complete),
        })
        .strict(),
      z
        .object({
          ...detailsShape(messages, openPassportNumber(messages)),
          submit: z.literal(false),
          companions: companionList(messages, open),
        })
        .strict(),
    ],
    { message: technical },
  );
}

/** Card #830: step 1, answered with yes. `translate` reads `hajj.public.package.validation`. */
export function createHajjPackageReportSchema(translate: Translate) {
  const packageRequired = translate('packageRequired');
  const countInvalid = translate('personCountInvalid');
  return z
    .object(
      {
        token: hajjPackageTokenSchema,
        package_id: z.string({ message: packageRequired }).uuid(packageRequired),
        person_count: z
          .number({ message: countInvalid })
          .int(countInvalid)
          .min(1, countInvalid)
          .max(HAJJ_MAX_COMPANIONS + 1, countInvalid),
      },
      { message: translate('technical') },
    )
    .strict();
}

export type HajjPackageReport = z.output<ReturnType<typeof createHajjPackageReportSchema>>;

type HajjPackageSaveSchema = ReturnType<typeof createHajjPackageSaveSchema>;
/** What a caller sends. */
export type HajjPackageSaveBody = z.input<HajjPackageSaveSchema>;
/** The checked body, token included. */
export type HajjPackageSave = z.output<HajjPackageSaveSchema>;
