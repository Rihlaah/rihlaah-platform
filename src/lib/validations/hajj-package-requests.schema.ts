import { z } from 'zod';

// Card #768: the token and upload bodies of the personal Hajj package page. The token is always a
// field of a POST body, never part of an address.

const TOKEN_MAX_LENGTH = 200;

/** The kinds of file a customer may add. */
export const HAJJ_PACKAGE_UPLOAD_KINDS = ['passport', 'pasfoto', 'nusuk_confirmation'] as const;
export type HajjPackageUploadKind = (typeof HAJJ_PACKAGE_UPLOAD_KINDS)[number];

// A person id, or a key of the browser for a traveller that is not saved yet. It becomes a folder
// name, so "." and ".." are refused.
export const HAJJ_PERSON_KEY_PATTERN = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,64}$/;

export const hajjPackageTokenSchema = z.string().trim().min(1).max(TOKEN_MAX_LENGTH);

export const hajjPackageTokenBodySchema = z.object({ token: hajjPackageTokenSchema }).strict();

/** The multipart fields of one upload. */
export const hajjPackageUploadSchema = z
  .object({
    token: hajjPackageTokenSchema,
    person_key: z.string().regex(HAJJ_PERSON_KEY_PATTERN),
    kind: z.enum(HAJJ_PACKAGE_UPLOAD_KINDS),
    file: z.instanceof(File),
  })
  .strict();

export type HajjPackageUpload = z.infer<typeof hajjPackageUploadSchema>;
