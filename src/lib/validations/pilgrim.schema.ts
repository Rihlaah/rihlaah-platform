import { z } from 'zod';

import { dateStringSchema, emailSchema, phoneSchema, uuidSchema } from './common.schema';
import {
  pilgrimBirthDateSchema,
  pilgrimFirstNameSchema,
  pilgrimLastNameSchema,
} from './pilgrim-form';

const MAX_MOBILE_LENGTH = 20;

export const updatePilgrimSchema = z
  .object({
    first_name: pilgrimFirstNameSchema.min(1, 'Voornaam is verplicht').optional(),
    last_name: pilgrimLastNameSchema.min(1, 'Achternaam is verplicht').optional(),
    date_of_birth: dateStringSchema.and(pilgrimBirthDateSchema).optional(),
    nationality: z.string().optional(),
    gender: z.enum(['male', 'female']).optional(),
    preferred_language: z.string().optional(),
    profile_photo_url: z.string().url().optional(),
    mobile: phoneSchema,
    address: z.string().optional(),
    postal_code: z.string().optional(),
    city: z.string().optional(),
    emergency_contact_relationship: z.string().optional(),
    emergency_contact_name: z.string().optional(),
    emergency_contact_mobile: phoneSchema,
    passport_number: z.string().optional(),
    passport_expiry_date: dateStringSchema.optional(),
    /** @deprecated Legacy per-pilgrim visa field; replaced by pilgrim_visas + trip_pilgrims.visa_status (card #294 removes it). */
    visa_status: z.enum(['Valid', 'Expired', 'Requested', 'To request']).optional(),
    /** @deprecated Legacy per-pilgrim visa field; replaced by pilgrim_visas + trip_pilgrims.visa_status (card #294 removes it). */
    visa_expiry_date: dateStringSchema.optional(),
    medical_conditions: z.string().optional(),
    wheelchair: z.boolean().optional(),
  })
  .passthrough();

export type UpdatePilgrimInput = z.infer<typeof updatePilgrimSchema>;

export const makeIndependentSchema = z.object({
  pilgrimId: uuidSchema,
  email: emailSchema,
  mobile: z
    .string()
    .trim()
    .min(1, 'Mobiel nummer is verplicht')
    .max(MAX_MOBILE_LENGTH, 'Mobiel nummer is te lang'),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Ongeldige landcode')
    .default('NL'),
});

export type MakeIndependentInput = z.infer<typeof makeIndependentSchema>;
