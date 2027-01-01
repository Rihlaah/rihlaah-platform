import { z } from 'zod';

import { spokenLanguageListSchema } from '@/lib/spoken-languages/schema';

import { emailSchema, uuidSchema } from './common.schema';

// Card #587: bodies of the two server calls that add a person with a login
// (organizer, pilgrim). Unknown keys are dropped, so a browser can never set
// auth_user_id, organization_id or role through them.

const MAX_TEXT_LENGTH = 200;
const MAX_LONG_TEXT_LENGTH = 2000;

const text = z.string().max(MAX_TEXT_LENGTH);
const optionalText = text.optional();

export const addOrganizerSchema = z.object({
  organization_id: uuidSchema,
  first_name: text,
  last_name: text,
  email: emailSchema,
  mobile: z.string().max(MAX_TEXT_LENGTH).default(''),
  status: z.enum(['active', 'inactive', 'pending']).default('active'),
});

export type AddOrganizerInput = z.infer<typeof addOrganizerSchema>;

export const newPilgrimSchema = z.object({
  first_name: text,
  last_name: text,
  date_of_birth: text,
  nationality: text,
  gender: text,
  preferred_language: text,
  profile_photo_url: optionalText,
  email: emailSchema,
  mobile: text,
  country_code: text,
  address: text,
  postal_code: text,
  city: text,
  emergency_contact_relationship: text,
  emergency_contact_name: text,
  emergency_contact_mobile: text,
  passport_number: text,
  passport_expiry_date: text,
  medical_conditions: z.string().max(MAX_LONG_TEXT_LENGTH).optional(),
  wheelchair: z.boolean().default(false),
  registration_date: text,
  preferred_contact_method: optionalText,
  document_verification_status: z.enum(['Complete', 'Incomplete']),
  app_version: optionalText,
  /** Card #735: spoken languages, first = main; the backend mirrors it into preferred_language. */
  spoken_languages: spokenLanguageListSchema.optional(),
});

export type NewPilgrimInput = z.infer<typeof newPilgrimSchema>;

export const addPilgrimSchema = z.object({
  organization_id: uuidSchema,
  /** Card #869: the person works for the organization ("Medewerkers"). */
  is_staff: z.boolean().default(false),
  pilgrim: newPilgrimSchema,
});

export type AddPilgrimInput = z.infer<typeof addPilgrimSchema>;

// Card #817: the mobile organizer section. No role field on purpose: the routes
// fix it, and a new row is always active.
const requiredText = text.trim().min(1);

export const addMobileOrganizerSchema = z.object({
  organization_id: uuidSchema,
  first_name: requiredText,
  last_name: requiredText,
  email: emailSchema,
  /** The organizer saw that the person's account in the company is not active. */
  confirm_shared_access: z.boolean().default(false),
});

export type AddMobileOrganizerInput = z.infer<typeof addMobileOrganizerSchema>;

export const mobileOrganizerStatusSchema = z.object({
  organization_id: uuidSchema,
  status: z.enum(['active', 'inactive']),
  /** The organizer saw that the status also counts for the person's other roles. */
  confirm_shared_access: z.boolean().default(false),
});

export type MobileOrganizerStatusInput = z.infer<typeof mobileOrganizerStatusSchema>;

/** Card #869: a guide becomes a travel companion. The room type is for the upcoming trips. */
export const guideToCompanionSchema = z.object({
  room_type: z.enum(['1-persoons', '2-persoons', '3-persoons', '4-persoons']).nullable(),
});
