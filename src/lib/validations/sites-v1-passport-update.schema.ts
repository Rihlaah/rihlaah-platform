import { z } from 'zod';

import { hasPassportCopySize, hasPassportCopyType } from './passport-copy-file';

// Card #838: the passport-update bodies of the site API. Strict, like every other site body.

const MAX_TOKEN_LENGTH = 200;
const MAX_PASSPORT_NUMBER_LENGTH = 50;

const tokenSchema = z.string().trim().min(1).max(MAX_TOKEN_LENGTH);

export const sitePassportOpenSchema = z.object({ token: tokenSchema }).strict();

export const sitePassportSubmitSchema = z
  .object({
    token: tokenSchema,
    passport_number: z.string().trim().min(1).max(MAX_PASSPORT_NUMBER_LENGTH),
    passport_expiry_date: z.iso.date(),
    file: z
      .instanceof(File)
      .refine(hasPassportCopySize, 'The file must not be empty and at most 10 MB')
      .refine(hasPassportCopyType, 'The file must be a PDF, JPEG, PNG or WebP'),
  })
  .strict();

export type SitePassportSubmission = z.output<typeof sitePassportSubmitSchema>;
