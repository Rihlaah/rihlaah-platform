import { describe, expect, it } from 'vitest';

import {
  GENERIC_ERROR_MESSAGE,
  readBackendErrorMessage,
  readUploadErrorMessage,
} from '@/lib/utils/backend-error-message';

describe('readBackendErrorMessage', () => {
  it('returns the Dutch error of a { code, error } body', async () => {
    const response = Response.json(
      { code: 'BOOKING_ALREADY_CANCELLED', error: 'Boeking is al geannuleerd.' },
      { status: 409 },
    );
    expect(await readBackendErrorMessage(response)).toBe('Boeking is al geannuleerd.');
  });

  it('falls back to the generic message for non-JSON or empty bodies', async () => {
    expect(await readBackendErrorMessage(new Response('boom', { status: 500 }))).toBe(
      GENERIC_ERROR_MESSAGE,
    );
    expect(await readBackendErrorMessage(Response.json({ code: 'X' }))).toBe(GENERIC_ERROR_MESSAGE);
  });
});

describe('readUploadErrorMessage', () => {
  it('names the 4 MB limit for the plain-text 413 of the hosting platform', async () => {
    const response = new Response('Request Entity Too Large', { status: 413 });
    expect(await readUploadErrorMessage(response, 'Upload mislukt')).toBe(
      'Bestand is te groot. Maximum 4 MB toegestaan',
    );
  });

  it('falls back when a failure body is not JSON', async () => {
    const response = new Response('Internal Server Error', { status: 500 });
    expect(await readUploadErrorMessage(response, 'Upload mislukt')).toBe('Upload mislukt');
  });

  it('returns the error of a JSON body', async () => {
    const response = Response.json({ error: 'Het bestand is leeg' }, { status: 400 });
    expect(await readUploadErrorMessage(response, 'Upload mislukt')).toBe('Het bestand is leeg');
  });
});
