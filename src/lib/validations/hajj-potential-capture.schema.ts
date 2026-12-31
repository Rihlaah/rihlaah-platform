import { z } from 'zod';

import { HAJJ_CONTENT_LIMITS } from './hajj-season-content.schema';

// Card #860: what the public Hajj form holds before it is sent. The names are those of the
// registration (hajj-registration.schema.ts), but nothing is required and a half-typed value is
// fine. One bad field never loses the rest: a long text is cut, a value of the wrong type is
// dropped, an unknown name is ignored.

const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 254;
const PHONE_MAX_LENGTH = 40;
const PASSPORT_NUMBER_MAX_LENGTH = 40;
const RELATION_MAX_LENGTH = 60;
const COUNTRY_CODE_LENGTH = 2;
const ISO_DATE_LENGTH = 10;
const CUSTOM_ANSWER_MAX_LENGTH = 500;
const PATH_MAX_LENGTH = 300;
const MAX_COMPANIONS = 49;
const CUSTOM_QUESTION_ID = /^[a-z0-9_]{1,40}$/;
const TOKEN_PATTERN = /^[0-9a-f]{48}$/;
// Control characters and half emoji: a jsonb column refuses them, and nobody types them.
const UNSTORABLE = /[\p{Cc}\p{Cs}]/gu;

/** Cut per character, so an emoji at the end is never cut in half. */
function storableText(value: string, maximum: number): string {
  const characters = Array.from(value.replace(UNSTORABLE, '').trim());
  return characters.slice(0, maximum).join('');
}

function text(maximum: number) {
  return z
    .string()
    .transform((value) => storableText(value, maximum) || undefined)
    .optional()
    .catch(undefined);
}

function choice<const Values extends readonly [string, ...string[]]>(values: Values) {
  return z.enum(values).optional().catch(undefined);
}

const tick = z.boolean().optional().catch(undefined);

function storableAnswer(answer: unknown): string | boolean | undefined {
  if (typeof answer === 'string') {
    return storableText(answer, CUSTOM_ANSWER_MAX_LENGTH) || undefined;
  }
  return typeof answer === 'boolean' ? answer : undefined;
}

function storableAnswers(answers: Record<string, unknown>) {
  const given = Object.entries(answers)
    .filter(([id]) => CUSTOM_QUESTION_ID.test(id))
    .map(([id, answer]) => [id, storableAnswer(answer)] as const)
    .filter((entry): entry is [string, string | boolean] => entry[1] !== undefined)
    .slice(0, HAJJ_CONTENT_LIMITS.questions);
  return given.length > 0 ? Object.fromEntries(given) : undefined;
}

function withoutBlanks<Fields extends object>(fields: Fields): Partial<Fields> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as Partial<Fields>;
}

export const hajjPotentialFieldsSchema = z
  .object({
    first_name: text(NAME_MAX_LENGTH),
    last_name: text(NAME_MAX_LENGTH),
    gender: choice(['male', 'female']),
    email: text(EMAIL_MAX_LENGTH),
    phone: text(PHONE_MAX_LENGTH),
    passport_number: text(PASSPORT_NUMBER_MAX_LENGTH),
    companion_count: z.number().int().min(0).max(MAX_COMPANIONS).optional().catch(undefined),
    consent: tick,
    registered_for: choice(['self', 'other']),
    contact_relation: text(RELATION_MAX_LENGTH),
    contact_first_name: text(NAME_MAX_LENGTH),
    contact_last_name: text(NAME_MAX_LENGTH),
    nusuk_status: choice(['no', 'yes', 'busy']),
    wheelchair: choice(['no', 'far', 'always']),
    nationality: text(COUNTRY_CODE_LENGTH),
    passport_expiry_date: text(ISO_DATE_LENGTH),
    call_me: tick,
    news_mail: tick,
    news_wa: tick,
    custom_answers: z
      .record(z.string(), z.unknown())
      .transform(storableAnswers)
      .optional()
      .catch(undefined),
  })
  .transform(withoutBlanks);

const token = z.string().regex(TOKEN_PATTERN);
const documentPath = z.string().min(1).max(PATH_MAX_LENGTH).optional().catch(undefined);

const eraseSchema = z.object({ token, erase: z.literal(true) });

const saveSchema = z.object({
  token,
  revision: z.number().int().min(0),
  fields: hajjPotentialFieldsSchema,
  draft_id: z.string().uuid().optional().catch(undefined),
  draft_token: token.optional().catch(undefined),
  photo_path: documentPath,
  passport_path: documentPath,
});

/** The body of POST …/potentials: save the whole form, or erase the entry. */
export const hajjPotentialRequestSchema = z.union([eraseSchema, saveSchema]);

/** The entry a registration came from (`potential_token`), or null when the body names none. */
export function potentialTokenOf(body: unknown): string | null {
  const value = (body as { potential_token?: unknown } | null)?.potential_token;
  return typeof value === 'string' && TOKEN_PATTERN.test(value) ? value : null;
}

export type HajjPotentialFields = z.infer<typeof hajjPotentialFieldsSchema>;
export type HajjPotentialSave = z.infer<typeof saveSchema>;
