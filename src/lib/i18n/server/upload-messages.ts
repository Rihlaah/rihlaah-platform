import 'server-only';

import { dutchText } from '@/lib/i18n/dutch-text';
import { getRequestTranslator } from '@/lib/i18n/server/translator';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the upload routes answer in the language of the request. The
// upload services keep their Dutch refusals (tests and old callers compare
// with them) and map them here. Texts that already have a key under
// pilgrims.messages are read from there, the others from common.server.upload.
// A text that is not a known message (a raw technical error) is not touched.

const UPLOAD_TEXT_KEYS = {
  noFile: 'pilgrims.messages.uploadNoFile',
  pilgrimIdRequired: 'pilgrims.messages.pilgrimIdRequired',
  documentNameRequired: 'pilgrims.messages.documentNameRequired',
  pilgrimNotFound: 'pilgrims.messages.pilgrimNotFound',
  documentSaveFailed: 'pilgrims.messages.documentSaveFailed',
  documentUploadFailed: 'pilgrims.messages.documentUploadFailed',
  documentTooLarge: 'pilgrims.messages.documentTooLarge',
  photoTooLarge: 'pilgrims.messages.photoTooLarge',
  photoTypeNotAllowed: 'pilgrims.messages.photoTypeNotAllowed',
  documentTypeNotAllowed: 'pilgrims.messages.documentTypeNotAllowed',
  emptyFile: 'pilgrims.messages.emptyFile',
  invalidContent: 'pilgrims.messages.invalidContent',
  documentTypeRequired: 'pilgrims.messages.documentTypeRequired',
  noFileReceived: 'common.server.upload.noFileReceived',
  uploadFailed: 'common.server.upload.uploadFailed',
  documentOverwriteFailed: 'common.server.upload.documentOverwriteFailed',
  noteTypeNotAllowed: 'common.server.upload.noteTypeNotAllowed',
  noteTooLarge: 'common.server.upload.noteTooLarge',
  organizationIdRequired: 'common.server.upload.organizationIdRequired',
  roomTypeNameRequired: 'common.server.upload.roomTypeNameRequired',
  guideIdRequired: 'common.server.upload.guideIdRequired',
  guideNotFound: 'common.server.upload.guideNotFound',
  documentIdRequired: 'common.server.upload.documentIdRequired',
  documentNotFound: 'common.server.upload.documentNotFound',
  tripIdRequired: 'common.server.upload.tripIdRequired',
  extraNameRequired: 'common.server.upload.extraNameRequired',
  notFound: 'common.server.errors.notFound',
} as const;

type UploadTextName = keyof typeof UPLOAD_TEXT_KEYS;

/** Every upload route text in one language, by name. */
export type UploadTexts = Record<UploadTextName, string>;

async function requestTranslator(): Promise<Translate> {
  try {
    return await getRequestTranslator();
  } catch {
    // Outside a request (a job, a script) there is no language to read.
    return dutchText();
  }
}

/** The upload route texts in the language of the current request (Dutch without a signal). */
export async function getUploadTexts(): Promise<UploadTexts> {
  const translate = await requestTranslator();
  return Object.fromEntries(
    Object.entries(UPLOAD_TEXT_KEYS).map(([name, key]) => [name, translate(key)]),
  ) as UploadTexts;
}

/** The Dutch upload message in the language of the current request; anything else unchanged. */
export async function localizeUploadMessage(message: string): Promise<string> {
  const dutch = dutchText();
  const key = Object.values(UPLOAD_TEXT_KEYS).find((candidate) => dutch(candidate) === message);
  return key ? (await requestTranslator())(key) : message;
}
