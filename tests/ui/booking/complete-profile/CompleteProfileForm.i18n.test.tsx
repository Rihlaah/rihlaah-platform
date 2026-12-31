import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { buildRoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { ReactElement } from 'react';

import CompleteProfileForm from '@/app/booking/complete-profile/CompleteProfileForm';

// Card #703: the profile form in Dutch (word for word as before), English and
// Arabic; the data it sends does not depend on the language.

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), custom: vi.fn(), success: vi.fn() },
}));

const SETTINGS: Settings = {
  primaryColor: '#000000',
  buttonColor: '#111111',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};
const ORGANIZATION = {
  id: 'org-1',
  company_name: 'Test Reizen',
  address: null,
  postal_code: null,
  city: null,
  phone: '0101234567',
  email: 'info@test-reizen.nl',
};
const LOCALES: EnabledLocale[] = ['nl', 'en', 'ar'];

const fetchMock = vi.fn();

function buildPilgrim(overrides: Partial<BookingPilgrim> & { id: string }): BookingPilgrim {
  return {
    first_name: 'Amina',
    last_name: 'Booker',
    email: 'amina@example.com',
    type: 'main',
    birthdate: '1990-01-01',
    gender: 'female',
    phone: '612345678',
    country_code: '+31',
    address: 'Teststraat 1',
    postal_code: '1234AB',
    city: 'Amsterdam',
    country: 'Nederland',
    person_type_label: 'Volwassenen',
    preferred_roomtype: null,
    emergency_contact_name: 'Karim',
    emergency_contact_mobile: '611111111',
    emergency_contact_relationship: 'Familie',
    passport_document_url: 'https://files/passport.pdf',
    passport_photo_url: 'https://files/photo.jpg',
    nationality: 'Marokkaanse',
    passport_number: 'AB123',
    passport_expiry_date: '2031-01-01',
    medical_conditions: null,
    wheelchair: false,
    spoken_languages: ['nl'],
    ...overrides,
  };
}

interface FormInput {
  locale: EnabledLocale;
  pilgrims?: BookingPilgrim[];
  tripName?: string | null;
  roomSelection?: Array<{ room_type_label: string; quantity: number }> | null;
}

/** Card #865: the room question needs the booked rooms. */
function offerFor(roomSelection: FormInput['roomSelection']) {
  if (!roomSelection) {
    return undefined;
  }
  const rooms = [{ room_type: 'Dubbel', room_number: 1, places: 2, display_number: 1 }];
  return buildRoomOffer({ rooms, roomSelection, outsiders: [] });
}

async function renderForm({ locale, pilgrims, tripName = 'Umrah 2026', roomSelection }: FormInput) {
  const element: ReactElement = (
    <CompleteProfileForm
      booking={{
        id: 'booking-1',
        booking_number: 'B-1',
        total_amount: 100,
        deposit_amount: null,
        payment_status: 'paid',
        booking_status: 'confirmed',
        organization_id: 'org-1',
        room_selection: roomSelection ?? null,
        trip: { id: 't', trip_name: tripName, start_date: null, end_date: null },
        booking_pilgrims: pilgrims ?? [buildPilgrim({ id: 'bp-1' })],
        version: 3,
      }}
      token="tok"
      settings={SETTINGS}
      organization={ORGANIZATION}
      personTypes={DEFAULT_PERSON_TYPES}
      roomOffer={offerFor(roomSelection)}
    />
  );
  return render(element, { wrapper: await intlWrapper(locale) });
}

function answerOk() {
  fetchMock.mockImplementation(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
  }));
}

function callsTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes(path));
}

async function submitForm() {
  await act(async () => {
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  window.scrollTo = vi.fn();
  fetchMock.mockReset();
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.custom).mockReset();
});

afterEach(() => vi.unstubAllGlobals());

describe('profile form in Dutch', () => {
  it('shows the welcome card, the room question and the buttons as before', async () => {
    await renderForm({ locale: 'nl', roomSelection: [{ room_type_label: 'Dubbel', quantity: 1 }] });

    expect(screen.getByText('Welkom, Amina Booker')).toBeInTheDocument();
    expect(
      screen.getByText('Vul hieronder de gegevens in voor jouw reis naar', { exact: false })
        .textContent,
    ).toBe('Vul hieronder de gegevens in voor jouw reis naar Umrah 2026.');
    expect(screen.getByText('Wie slaapt in welke kamer?')).toBeInTheDocument();
    expect(screen.getByText('Selecteer kamer...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tussentijds opslaan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gegevens opslaan' })).toBeInTheDocument();
  });

  it('falls back to "Geachte klant" and "Reis" when the booking has no names', async () => {
    await renderForm({
      locale: 'nl',
      pilgrims: [buildPilgrim({ id: 'bp-1', first_name: '', last_name: '' })],
      tripName: null,
    });

    expect(screen.getByText('Welkom, Geachte klant')).toBeInTheDocument();
    expect(
      screen.getByText('Reis', { selector: 'span.font-semibold' }).parentElement?.textContent,
    ).toBe('Vul hieronder de gegevens in voor jouw reis naar Reis.');
  });

  it('shows the success page as before, with the contact line', async () => {
    answerOk();
    await renderForm({ locale: 'nl' });

    await submitForm();

    expect(await screen.findByText('Djazaka Allahu khayran!')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Bedankt voor het invullen van uw gegevens. We hebben alle informatie ontvangen en zullen deze verwerken.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Heeft u nog vragen omtrent uw reis, aarzel dan niet om contact met ons op te nemen via info@test-reizen.nl of 0101234567.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the draft toast as before', async () => {
    answerOk();
    await renderForm({ locale: 'nl' });

    await userEvent.click(screen.getByRole('button', { name: 'Tussentijds opslaan' }));

    await waitFor(() => expect(toast.custom).toHaveBeenCalledTimes(1));
    const [render] = vi.mocked(toast.custom).mock.calls[0] as [() => ReactElement];
    expect(JSON.stringify(render())).toContain(
      'Gegevens tijdelijk opgeslagen. Je kunt later terugkomen via de link in je e-mail.',
    );
  });
});

describe.each(['en', 'ar'] as const)('profile form in %s', (locale) => {
  it('translates the welcome card, the room question and the buttons', async () => {
    const translate = await translatorFor(locale);
    await renderForm({ locale, roomSelection: [{ room_type_label: 'Dubbel', quantity: 1 }] });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Amina Booker');
    expect(screen.queryByText('Welkom, Amina Booker')).not.toBeInTheDocument();
    expect(screen.getByText(translate('public.completeProfile.rooms.title'))).toBeInTheDocument();
    expect(screen.getByText(translate('public.completeProfile.rooms.select'))).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: translate('public.completeProfile.form.saveDraft') }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: translate('public.completeProfile.form.submit') }),
    ).toBeInTheDocument();
  });

  it('shows the trip name as typed inside the translated sentence', async () => {
    await renderForm({ locale, tripName: 'Umrah 2026' });

    const trip = screen.getByText(/Umrah 2026/, { selector: 'span.font-semibold' });
    expect(trip.textContent).toContain('Umrah 2026');
  });

  it('translates the success page and isolates the contact details', async () => {
    const translate = await translatorFor(locale);
    answerOk();
    await renderForm({ locale });

    await submitForm();

    expect(
      await screen.findByText(translate('public.completeProfile.success.title')),
    ).toBeInTheDocument();
    const closing = screen.getByText(/info@test-reizen\.nl/);
    expect(closing.textContent).toContain('0101234567');
    expect(closing.textContent).not.toContain('Heeft u nog vragen');
  });

  it('sends the language of the page with every call and the same data as in Dutch', async () => {
    answerOk();
    await renderForm({ locale });

    await submitForm();
    await screen.findByRole('heading', { level: 1 });

    const [, init] = callsTo('process-completion')[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['x-app-locale']).toBe(locale);
  });
});

describe('the data the form sends', () => {
  async function submittedBody(locale: EnabledLocale) {
    fetchMock.mockReset();
    answerOk();
    const { unmount } = await renderForm({ locale });
    await submitForm();
    await waitFor(() => expect(callsTo('process-completion')).toHaveLength(1));
    const [, init] = callsTo('process-completion')[0] as [string, RequestInit];
    unmount();
    return JSON.parse(init.body as string);
  }

  it('is identical in Dutch, English and Arabic', async () => {
    const bodies = [];
    for (const locale of LOCALES) {
      bodies.push(await submittedBody(locale));
    }

    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
    expect(bodies[0]).toMatchObject({ token: 'tok', expected_version: 3 });
    expect(bodies[0].pilgrims[0]).toMatchObject({
      booking_pilgrim_id: 'bp-1',
      gender: 'female',
      nationality: 'Marokkaanse',
      emergency_contact_relationship: 'Familie',
    });
  });

  it('keeps the draft of every language identical too', async () => {
    const drafts = [];
    for (const locale of LOCALES) {
      fetchMock.mockReset();
      answerOk();
      const { unmount } = await renderForm({ locale });
      const translate = await translatorFor(locale);
      await userEvent.click(
        screen.getByRole('button', { name: translate('public.completeProfile.form.saveDraft') }),
      );
      await waitFor(() => expect(callsTo('save-draft')).toHaveLength(1));
      const [, init] = callsTo('save-draft')[0] as [string, RequestInit];
      drafts.push(JSON.parse(init.body as string));
      unmount();
    }

    expect(drafts[1]).toEqual(drafts[0]);
    expect(drafts[2]).toEqual(drafts[0]);
  });
});

describe('refusals of the form', () => {
  it.each(LOCALES)('names the pilgrims without a photo in %s', async (locale) => {
    const translate = await translatorFor(locale);
    await renderForm({
      locale,
      pilgrims: [buildPilgrim({ id: 'bp-1', passport_photo_url: null })],
    });

    await submitForm();

    expect(fetchMock).not.toHaveBeenCalled();
    const [render] = vi.mocked(toast.custom).mock.calls[0] as [() => ReactElement];
    const message = (render().props as { message: string }).message;
    expect(message).toContain('Amina Booker');
    expect(message).toBe(
      translate('public.completeProfile.form.photoMissing', {
        names: locale === 'ar' ? '⁨Amina Booker⁩' : 'Amina Booker',
      }),
    );
  });

  it.each(LOCALES)('asks for a passport copy in %s', async (locale) => {
    const translate = await translatorFor(locale);
    await renderForm({
      locale,
      pilgrims: [buildPilgrim({ id: 'bp-1', passport_document_url: null })],
    });

    await submitForm();

    const [render] = vi.mocked(toast.custom).mock.calls[0] as [() => ReactElement];
    expect((render().props as { message: string }).message).toBe(
      translate('public.completeProfile.form.passportCopyRequired'),
    );
  });

  it.each(LOCALES)('shows the error text of the server as it came in %s', async (locale) => {
    fetchMock.mockImplementation(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: 'server text' }),
    }));
    await renderForm({ locale });

    await submitForm();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('server text', { duration: 5000 }),
    );
  });

  it.each(LOCALES)(
    'falls back to the catalog sentence without server text in %s',
    async (locale) => {
      const translate = await translatorFor(locale);
      fetchMock.mockImplementation(async () => ({
        ok: false,
        status: 500,
        json: async () => ({}),
      }));
      await renderForm({ locale });

      await submitForm();

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(
          translate('public.completeProfile.form.saveError'),
          {
            duration: 5000,
          },
        ),
      );
    },
  );
});
