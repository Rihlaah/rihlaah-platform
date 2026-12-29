import { z } from 'zod';

// Card #763: the two public Hajj forms that ask only for an e-mail address.

const EMAIL_MAX_LENGTH = 254;
// The open step, then the finished steps: 4.1-2-3 (see device-link.ts).
const PROGRESS_PATTERN = /^\d{1,2}\.(?:\d{1,2}(?:-\d{1,2}){0,30})?$/;

const email = z.string().trim().toLowerCase().max(EMAIL_MAX_LENGTH).email();

export const hajjPriceUpdatesSchema = z.object({ email });
export const hajjProgressLinkSchema = z.object({
  email,
  progress: z.string().regex(PROGRESS_PATTERN),
});
