import { z } from 'zod';

import { COUNTRY_CODES } from '@/lib/constants/country-codes';
import { NATIONALITIES } from '@/lib/constants/nationalities';
import { EMERGENCY_RELATION_OPTIONS } from '@/lib/i18n/option-labels';
import { SPOKEN_LANGUAGE_CODES } from '@/lib/spoken-languages';

import { uuidSchema } from './common.schema';

// The complete-profile bodies of the site API. Strict, like every other site body: an unknown key
// is refused. A draft may leave any field empty; a submission has to be complete. The stored
// values of the choice fields are the ones `open` lists in `options`.

const MAX_TOKEN_LENGTH = 200;
const MAX_TEXT_LENGTH = 200;
const MAX_PHONE_LENGTH = 40;
const MAX_PERSONS = 100;
const MAX_EXTRAS = 50;
const MAX_MEDICAL_CONDITIONS = 50;
const MAX_QUANTITY = 999;

const completionTokenSchema = z.string().trim().min(1).max(MAX_TOKEN_LENGTH);

const requiredText = z.string().trim().min(1).max(MAX_TEXT_LENGTH);
const phone = z.string().trim().min(1).max(MAX_PHONE_LENGTH);
const gender = z.enum(['male', 'female']);
const nationality = z.enum(NATIONALITIES as [string, ...string[]]);
const relation = z.enum(Object.keys(EMERGENCY_RELATION_OPTIONS.slugs) as [string, ...string[]]);
const countryCode = z.enum(COUNTRY_CODES.map(({ code }) => code) as [string, ...string[]]);

const isDistinct = (values: string[]) => new Set(values).size === values.length;
const spokenLanguages = z
  .array(z.enum(SPOKEN_LANGUAGE_CODES))
  .max(SPOKEN_LANGUAGE_CODES.length)
  .refine(isDistinct, 'Languages must be distinct');
// Free text, unlike the other choices: a condition that was stored earlier in other words has to
// survive a round trip through the form.
const medicalConditions = z
  .array(requiredText)
  .max(MAX_MEDICAL_CONDITIONS)
  .refine(isDistinct, 'Conditions must be distinct');

/** An empty text of a form field is "not filled in". */
const draft = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    schema.nullable().default(null),
  );

const draftPersonSchema = z
  .object({
    id: uuidSchema,
    first_name: draft(requiredText),
    last_name: draft(requiredText),
    birthdate: draft(z.iso.date()),
    gender: draft(gender),
    nationality: draft(nationality),
    email: draft(z.email().max(MAX_TEXT_LENGTH)),
    phone: draft(phone),
    country_code: draft(countryCode),
    address: draft(requiredText),
    postal_code: draft(requiredText),
    city: draft(requiredText),
    passport_number: draft(requiredText),
    passport_expiry_date: draft(z.iso.date()),
    emergency_contact_name: draft(requiredText),
    emergency_contact_mobile: draft(phone),
    emergency_contact_relationship: draft(relation),
    medical_conditions: medicalConditions.nullable().default(null),
    wheelchair: z.boolean().nullable().default(null),
    spoken_languages: spokenLanguages.nullable().default(null),
  })
  .strict();

const submittedPersonSchema = z
  .object({
    id: uuidSchema,
    first_name: requiredText,
    last_name: requiredText,
    birthdate: z.iso.date(),
    gender,
    nationality,
    /** Left out for a person who shares the main booker's contact details. */
    email: draft(z.email().max(MAX_TEXT_LENGTH)),
    use_main_booker_contact: z.boolean().default(false),
    phone,
    country_code: countryCode,
    address: requiredText,
    postal_code: requiredText,
    city: requiredText,
    passport_number: requiredText,
    passport_expiry_date: z.iso.date(),
    emergency_contact_name: requiredText,
    emergency_contact_mobile: phone,
    emergency_contact_relationship: relation,
    medical_conditions: medicalConditions.default([]),
    wheelchair: z.boolean(),
    /** At least one, except for a baby: checked against the booking. */
    spoken_languages: spokenLanguages.default([]),
    room: draft(requiredText),
  })
  .strict();

const extrasSchema = z
  .array(
    z
      .object({
        code: requiredText,
        assignments: z
          .array(
            z
              .object({
                person_id: uuidSchema,
                quantity: z.number().int().positive().max(MAX_QUANTITY),
              })
              .strict(),
          )
          .max(MAX_PERSONS),
      })
      .strict(),
  )
  .max(MAX_EXTRAS);

export const siteCompletionOpenSchema = z.object({ token: completionTokenSchema }).strict();

export const siteCompletionDraftSchema = z
  .object({
    token: completionTokenSchema,
    persons: z.array(draftPersonSchema).min(1).max(MAX_PERSONS),
  })
  .strict();

export const siteCompletionSubmitSchema = z
  .object({
    token: completionTokenSchema,
    /** `booking.version` of `open`: a booking that changed in the meantime is refused. */
    version: z.number().int().nullable(),
    persons: z.array(submittedPersonSchema).min(1).max(MAX_PERSONS),
    extras: extrasSchema.default([]),
  })
  .strict();

export const siteCompletionUploadSchema = z
  .object({
    token: completionTokenSchema,
    person_id: uuidSchema,
    kind: z.enum(['passport', 'photo']),
    file: z.instanceof(File),
  })
  .strict();

export type SiteCompletionDraft = z.output<typeof siteCompletionDraftSchema>;
export type SiteCompletionSubmission = z.output<typeof siteCompletionSubmitSchema>;
export type SiteSubmittedPerson = z.output<typeof submittedPersonSchema>;
export type SiteDraftPerson = z.output<typeof draftPersonSchema>;
export type SiteCompletionUpload = z.output<typeof siteCompletionUploadSchema>;
