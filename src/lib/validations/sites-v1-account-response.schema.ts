import { z } from 'zod';

// Card #819: what the account endpoints answer. Unknown keys are stripped, so nothing a function
// adds (an address, a login id, a client) can reach a website.

const appLinks = z.object({
  android_store_url: z.string().nullable(),
  ios_store_url: z.string().nullable(),
  link_scheme: z.string().nullable(),
});

export const siteAccountStatusSchema = z.object({
  status: z.enum(['accepted', 'valid', 'confirmed', 'undone']),
});

export const siteAccountDoneSchema = z.object({
  status: z.enum(['password_set', 'activated']),
  app: appLinks,
});

export const siteAccountActivationSchema = z.object({
  status: z.literal('valid'),
  display_name: z.string().nullable(),
  app_only: z.boolean(),
  app: appLinks,
});

export const siteAccountResendResultSchema = z.object({
  status: z.literal('sent'),
  expires_at: z.string().nullable(),
});
