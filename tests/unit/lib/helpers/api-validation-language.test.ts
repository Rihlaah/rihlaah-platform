import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';

// Card #703: a refused body is answered in the language of the request; Dutch
// without a language signal, as before the card.

const requestHeaders = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(requestHeaders.value),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

const schema = z.object({ first_name: z.string().min(1, 'Voornaam is verplicht') });

async function refusalFor(headers: Record<string, string>) {
  requestHeaders.value = headers;
  const result = await validateBodyInRequestLanguage(schema, { first_name: '' });
  if (result.success) {
    throw new Error('expected a refusal');
  }
  return { status: result.response.status, body: await result.response.json() };
}

beforeEach(() => {
  requestHeaders.value = {};
});

describe('validateBodyInRequestLanguage', () => {
  it('passes valid data through', async () => {
    expect(await validateBodyInRequestLanguage(schema, { first_name: 'Ali' })).toEqual({
      success: true,
      data: { first_name: 'Ali' },
    });
  });

  it('answers Dutch without a language signal', async () => {
    expect(await refusalFor({})).toEqual({
      status: 400,
      body: { error: 'Invalid request data', details: { first_name: ['Voornaam is verplicht'] } },
    });
  });

  it('answers English for Accept-Language: en', async () => {
    const { body } = await refusalFor({ 'accept-language': 'en' });

    expect(body.details.first_name).toEqual(['First name is required']);
  });

  it('answers Arabic for x-app-locale: ar', async () => {
    const { body } = await refusalFor({ 'x-app-locale': 'ar' });

    expect(body.error).toBe('بيانات الطلب غير صالحة');
    expect(body.details.first_name).toHaveLength(1);
    expect(body.details.first_name[0]).not.toBe('Voornaam is verplicht');
  });
});

describe('validateBodyInRequestLanguage: common schema messages', () => {
  const commonSchema = z.object({ id: z.string().uuid('Ongeldig ID') });

  it('translates a common schema message and keeps Dutch without a signal', async () => {
    requestHeaders.value = { 'accept-language': 'en' };
    const english = await validateBodyInRequestLanguage(commonSchema, { id: 'x' });
    requestHeaders.value = {};
    const dutch = await validateBodyInRequestLanguage(commonSchema, { id: 'x' });

    expect(english.success || (await english.response.json()).details.id).toEqual(['Invalid ID']);
    expect(dutch.success || (await dutch.response.json()).details.id).toEqual(['Ongeldig ID']);
  });
});
