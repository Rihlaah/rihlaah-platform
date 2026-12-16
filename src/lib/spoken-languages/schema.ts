import { z } from 'zod';

import { SPOKEN_LANGUAGE_CODES } from './languages';

/** A settings list: distinct supported codes; null or [] means "all languages". */
export const spokenLanguageListSchema = z
  .array(z.enum(SPOKEN_LANGUAGE_CODES))
  .max(SPOKEN_LANGUAGE_CODES.length)
  .refine((codes) => new Set(codes).size === codes.length, 'Talen moeten uniek zijn')
  .nullable();
