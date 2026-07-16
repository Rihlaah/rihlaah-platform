import { z } from 'zod';

import { dutchNameSchema, dutchStatusSchema, emailSchema } from './common.schema';

export const updateUserSchema = z.object({
  first_name: dutchNameSchema.optional(),
  last_name: dutchNameSchema.optional(),
  status: dutchStatusSchema.optional(),
  email: emailSchema.optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const bookingNoteSchema = z.object({
  note_text: z.string().min(1, 'Notitietekst is verplicht'),
  attachments: z.array(z.string().url()).optional(),
});

export type BookingNoteInput = z.infer<typeof bookingNoteSchema>;

// Mirrors OrganizationFormData (src/lib/types/organization.ts). Secondary
// address/contact/billing fields stay permissive strings to preserve the
// current form's behavior of submitting empty optional values.
export const organizationFormDataSchema = z.object({
  company_name: z.string().min(1, 'Bedrijfsnaam is verplicht'),
  address: z.string(),
  email: emailSchema,
  postal_code: z.string(),
  phone: z.string(),
  city: z.string().min(1, 'Stad is verplicht'),
  mobile: z.string(),
  status: z.string(),
  contactFirstName: z.string(),
  contactLastName: z.string(),
  contactMobile: z.string(),
  contactEmail: z.string(),
  iban: z.string(),
  vatNumber: z.string(),
  billingEmail: z.string(),
  cocNumber: z.string(),
  subscription_plan: z.string(),
});

export type OrganizationFormDataInput = z.infer<typeof organizationFormDataSchema>;

// Mirrors OrganizerFormData. mobile/status stay permissive strings because the
// form allows an empty mobile and an unset status.
export const organizerFormDataSchema = z.object({
  first_name: z.string().min(1, 'Voornaam is verplicht'),
  last_name: z.string().min(1, 'Achternaam is verplicht'),
  email: emailSchema,
  mobile: z.string(),
  status: z.string(),
});

export type OrganizerFormDataInput = z.infer<typeof organizerFormDataSchema>;

export const createOrganizationWithOrganizersSchema = z.object({
  organization: organizationFormDataSchema,
  organizers: z.array(organizerFormDataSchema),
});

export type CreateOrganizationWithOrganizersInput = z.infer<
  typeof createOrganizationWithOrganizersSchema
>;
