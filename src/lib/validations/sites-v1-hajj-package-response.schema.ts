import { z } from 'zod';

// Card #768: what /api/sites/v1/hajj/package/* answers. siteJson parses with these, so a field
// that is not listed here never reaches a client site.

const text = z.string().nullable();
const count = z.number().int();

const season = z.object({
  slug: z.string(),
  label: z.string(),
  expected_start_date: text,
  max_persons: count,
});

const organization = z.object({ name: z.string(), email: text, phone: text });

const registration = z.object({
  registration_number: z.string(),
  status: z.enum(['new', 'package_bought', 'no_package']),
  step: z.enum(['package_check', 'choice', 'details']),
  package_id: text,
  room_type: text,
  nusuk_reference: text,
  has_nusuk_confirmation: z.boolean(),
  contact: z.object({ first_name: text, last_name: text, email: text, phone: text }),
  address: z.object({
    street: text,
    house_number: text,
    postal_code: text,
    city: text,
    country_code: text,
  }),
  emergency: z.object({ name: text, phone: text, relationship: text }),
  max_persons: count,
  reported_person_count: count.nullable(),
  package_reported_at: text,
  details_requested_at: text,
  details_submitted_at: text,
  submitted_at: text,
  customer_updated_at: text,
});

const person = z.object({
  id: z.string(),
  sort_order: count,
  outside_count: z.boolean(),
  is_main_applicant: z.boolean(),
  person_type: z.enum(['adult', 'child', 'baby']),
  relationship: text,
  first_name: text,
  last_name: text,
  gender: text,
  date_of_birth: text,
  nationality: text,
  email: text,
  phone: text,
  nusuk_account_email: text,
  passport_number: text,
  passport_expiry_date: text,
  room_type: text,
  has_passport_copy: z.boolean(),
  has_photo: z.boolean(),
  passport_valid: z.boolean().nullable(),
});

const packageOption = z.object({
  id: z.string(),
  name: z.string(),
  nusuk_package_name: text,
  category: text,
  room_types: z.array(z.string()),
  sort_order: count,
  is_active: z.boolean(),
});

const missingItem = z.object({
  code: z.string(),
  person_id: z.string().optional(),
  field: z.string().optional(),
  sort_order: count.optional(),
});

const openPackage = z.object({
  state: z.literal('open'),
  season,
  organization,
  registration,
  persons: z.array(person),
  packages: z.array(packageOption),
  missing: z.array(missingItem),
});

const convertedPackage = z.object({
  state: z.literal('converted'),
  season,
  organization,
  registration_number: z.string(),
  trip: z.object({ name: z.string(), start_date: text, end_date: text }).nullable(),
});

export const sitePackageResponseSchema = z.discriminatedUnion('state', [
  openPackage,
  convertedPackage,
]);

export const sitePackageUploadResponseSchema = z.object({ path: z.string() });
