import { describe, expect, it, vi } from 'vitest';

import {
  localizePilgrimActionMessage,
  localizePilgrimActionResult,
} from '@/lib/i18n/server/pilgrim-action-messages';

// Card #703: the pilgrim actions answer their Dutch sentences in the language
// of the request; Dutch without a language signal is the old text, unchanged.

const requestHeaders = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('next/headers', () => ({
  headers: async () => new Headers(requestHeaders.value),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}));

function speak(headers: Record<string, string>) {
  requestHeaders.value = headers;
}

describe('localizePilgrimActionMessage', () => {
  it('keeps every Dutch sentence byte for byte without a language signal', async () => {
    speak({});

    for (const sentence of [
      'Pelgrim niet gevonden.',
      'Versturen is mislukt. Probeer het later opnieuw.',
      'Niet geautoriseerd. Log opnieuw in.',
      'Status succesvol bijgewerkt.',
      'Ongeldige status waarde.',
      'Deze pelgrim is geen afhankelijke pelgrim.',
      'Mobiel nummer is verplicht',
    ]) {
      expect(await localizePilgrimActionMessage(sentence)).toBe(sentence);
    }
  });

  it('fills the placeholders of a dynamic sentence in every language', async () => {
    speak({});
    expect(await localizePilgrimActionMessage('Er is een nieuwe link verstuurd naar a@b.nl.')).toBe(
      'Er is een nieuwe link verstuurd naar a@b.nl.',
    );

    speak({ 'accept-language': 'en' });
    expect(await localizePilgrimActionMessage('Er is een nieuwe link verstuurd naar a@b.nl.')).toBe(
      'A new link has been sent to a@b.nl.',
    );

    speak({ 'x-app-locale': 'ar' });
    expect(await localizePilgrimActionMessage('Er is een nieuwe link verstuurd naar a@b.nl.')).toBe(
      'تم إرسال رابط جديد إلى a@b.nl.',
    );
  });

  it('shows the stored document status as a label outside Dutch', async () => {
    speak({});
    expect(await localizePilgrimActionMessage('Status bijgewerkt naar Complete')).toBe(
      'Status bijgewerkt naar Complete',
    );

    speak({ 'x-app-locale': 'ar' });
    expect(await localizePilgrimActionMessage('Status bijgewerkt naar Incomplete')).toBe(
      'تم تحديث الحالة إلى غير مكتمل',
    );
  });

  it('passes a raw technical error through unchanged', async () => {
    speak({ 'accept-language': 'en' });

    expect(await localizePilgrimActionMessage('duplicate key value violates constraint')).toBe(
      'duplicate key value violates constraint',
    );
  });

  it('keeps the other fields of an action result', async () => {
    speak({ 'accept-language': 'en' });

    expect(
      await localizePilgrimActionResult({ success: false, message: 'Gebruiker niet gevonden.' }),
    ).toEqual({ success: false, message: 'User not found.' });
  });
});
