import { z } from 'zod';

// Card #838: what the passport-update endpoints of the site API answer. `open` holds a first name
// and the company's name on purpose: whoever has the link learns nothing else about the traveller.

export const sitePassportOpenResponseSchema = z.object({
  status: z.literal('valid'),
  first_name: z.string().nullable(),
  company_name: z.string().nullable(),
});

export const sitePassportSubmitResponseSchema = z.object({ status: z.literal('updated') });

/** The extra fields of 422 PASSPORT_STILL_INSUFFICIENT. */
export const sitePassportInsufficientSchema = z.object({
  trips: z.array(z.object({ name: z.string(), required_until: z.string() })),
  new_link_sent: z.boolean(),
});
