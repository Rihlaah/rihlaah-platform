import { z } from 'zod';

// Card #756: the site-only inputs of the Hajj endpoints. The bodies themselves are the public
// routes' bodies, validated by the same Hajj schemas.

const MAX_URL_LENGTH = 2048;

/** GET /hajj/seasons/{slug}?base_url=… — at most this one parameter. */
export const siteHajjSeasonQuerySchema = z
  .object({ base_url: z.string().min(1).max(MAX_URL_LENGTH).optional() })
  .strict();

/** The `base_url` a registration body may carry next to the public registration fields. */
export const siteHajjBaseUrlSchema = z.string().min(1).max(MAX_URL_LENGTH).optional();
