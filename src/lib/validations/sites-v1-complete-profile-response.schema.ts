import { z } from 'zod';

// What the complete-profile endpoints answer. Document addresses never leave the platform: a site
// only learns whether a document is there.

const text = z.string();
const nullableText = z.string().nullable();
const count = z.number().int();

const choiceSchema = z.object({ value: text, label: text });

const contactFields = {
  first_name: text,
  last_name: text,
  phone: nullableText,
  country_code: nullableText,
  address: nullableText,
  postal_code: nullableText,
  city: nullableText,
  emergency_contact_name: nullableText,
  emergency_contact_mobile: nullableText,
  emergency_contact_relationship: nullableText,
};

const personSchema = z.object({
  id: text,
  is_main_booker: z.boolean(),
  person_type: text,
  needs_room: z.boolean(),
  ...contactFields,
  email: nullableText,
  birthdate: nullableText,
  gender: nullableText,
  nationality: nullableText,
  passport_number: nullableText,
  passport_expiry_date: nullableText,
  has_passport_document: z.boolean(),
  has_passport_photo: z.boolean(),
  medical_conditions: z.array(text),
  wheelchair: z.boolean().nullable(),
  asks_spoken_languages: z.boolean(),
  spoken_languages: z.array(text),
  room: nullableText,
});

export const siteCompletionViewSchema = z.object({
  booking: z.object({
    number: text,
    version: count.nullable(),
    trip: z.object({ name: nullableText, start_date: nullableText, end_date: nullableText }),
  }),
  main_booker: z.object(contactFields).nullable(),
  persons: z.array(personSchema),
  rooms: z.array(z.object({ name: text, places: count })),
  extras: z.array(
    z.object({
      code: text,
      name: text,
      quantity: count,
      needs_assignment: z.boolean(),
      assignments: z.array(z.object({ person_id: text, quantity: count })),
    }),
  ),
  options: z.object({
    nationalities: z.array(choiceSchema),
    medical_conditions: z.array(choiceSchema),
    emergency_relationships: z.array(choiceSchema),
    spoken_languages: z.array(choiceSchema),
    countries: z.array(z.object({ code: text, name: text, dial_code: text, flag: text })),
  }),
});

export const siteCompletionDraftResponseSchema = z.object({ status: z.literal('saved') });
export const siteCompletionUploadResponseSchema = z.object({ status: z.literal('stored') });
export const siteCompletionSubmitResponseSchema = z.object({
  status: z.literal('completed'),
  booking_number: text,
});

export type SiteCompletionView = z.input<typeof siteCompletionViewSchema>;
