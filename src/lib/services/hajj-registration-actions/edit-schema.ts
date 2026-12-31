import { z } from 'zod';

import { HAJJ_ROOM_TYPES } from '@/lib/validations/hajj-package.schema';

// Card #770: the organiser's edit of a registration. The browser sends the form as typed (empty text
// for "not filled in"); the server turns blanks into "no value". Which room types and packages fit
// is decided by the database.

const TEXT_MAX = 200;
const PERSONS_MAX = 50;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const PASSPORT_PATTERN = /^[A-Z0-9]{5,20}$/;

const text = z.string().trim().max(TEXT_MAX);
export const requiredText = text.min(1);
const orNull = (value: string) => value || null;
const optional = text.transform(orNull);

const email = z.union([z.literal(''), z.email()]);

function matching(pattern: RegExp) {
  return z.union([z.literal(''), z.string().regex(pattern)]).transform(orNull);
}

const country = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => value === '' || COUNTRY_PATTERN.test(value))
  .transform(orNull);

/** Stored as Nusuk shows it: upper case, without spaces. */
export const passportNumber = z
  .string()
  .transform((value) => value.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(PASSPORT_PATTERN));

const blank = z
  .string()
  .regex(/^\s*$/)
  .transform(() => null);

const roomType = z
  .union([z.literal(''), z.enum(HAJJ_ROOM_TYPES)])
  .transform((value) => value || null);

/** The database knows the maximum of the season; blank or absent keeps the stored number. */
const personCount = z
  .string()
  .regex(/^\d{0,2}$/)
  .default('')
  .transform((value) => (value ? Number(value) : null));

const personSchema = z.object({
  id: z.uuid().nullable(),
  isMainApplicant: z.boolean(),
  personType: z.enum(['adult', 'child']),
  relationship: z.enum(['', 'self', 'partner', 'child', 'parent', 'sibling', 'other']),
  firstName: optional,
  lastName: optional,
  gender: z.union([z.literal(''), z.enum(['male', 'female'])]).transform((value) => value || null),
  dateOfBirth: matching(DATE_PATTERN),
  nationality: country,
  email: z.string().trim().pipe(email).transform(orNull),
  phone: optional,
  nusukAccountEmail: z.string().trim().pipe(email).transform(orNull),
  passportNumber: z.union([blank, passportNumber]),
  passportExpiryDate: matching(DATE_PATTERN),
  roomType,
});

type Person = z.infer<typeof personSchema>;

/** Exactly one main applicant, and first: the database keeps that row apart from the companions. */
function hasOneMainApplicantFirst(persons: Person[]): boolean {
  return persons.every((person, index) => person.isMainApplicant === (index === 0));
}

const MAIN_APPLICANT_FIELDS = ['firstName', 'lastName', 'gender'] as const;

/**
 * Card #764: only a companion may still be unknown. Card #860: the passport number may follow later;
 * the database refuses to empty a stored one.
 */
function requireMainApplicant(persons: Person[], context: z.RefinementCtx): void {
  for (const field of MAIN_APPLICANT_FIELDS) {
    if (!persons[0]?.[field]) {
      context.addIssue({ code: 'custom', path: [0, field] });
    }
  }
}

export const registrationEditSchema = z.object({
  /** `customer_updated_at` of the registration the form was filled from. */
  customerUpdatedAt: z.string().max(TEXT_MAX).nullable(),
  contact: z.object({
    firstName: requiredText,
    lastName: requiredText,
    email: z.string().trim().pipe(z.email()),
    phone: requiredText,
  }),
  address: z.object({
    street: optional,
    houseNumber: optional,
    postalCode: optional,
    city: optional,
    countryCode: country,
  }),
  emergency: z.object({ name: optional, phone: optional, relationship: optional }),
  packageId: z.union([z.literal(''), z.uuid()]).transform(orNull),
  reportedPersonCount: personCount,
  roomType,
  nusukReference: optional,
  persons: z
    .array(personSchema)
    .min(1)
    .max(PERSONS_MAX)
    .refine(hasOneMainApplicantFirst)
    .superRefine(requireMainApplicant),
});

export type RegistrationEdit = z.output<typeof registrationEditSchema>;
