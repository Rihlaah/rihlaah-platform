import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import CompleteProfileForm from '@/app/booking/complete-profile/CompleteProfileForm';

/** Card #735: the spoken-language step of the complete-profile form. */

const SETTINGS: Settings = {
  primaryColor: '#000000',
  buttonColor: '#000000',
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
  phone: null,
  email: null,
};

const DRAFT_URL = 'https://x.supabase.co/storage/v1/object/public/pilgrim-documents/drafts/a.jpg';

function buildPilgrim(overrides: Partial<BookingPilgrim> & { id: string }): BookingPilgrim {
  return {
    first_name: null,
    last_name: null,
    email: null,
    type: 'additional',
    birthdate: '1990-01-01',
    gender: 'male',
    phone: null,
    country_code: null,
    address: null,
    postal_code: null,
    city: null,
    country: null,
    person_type_label: null,
    preferred_roomtype: null,
    emergency_contact_name: null,
    emergency_contact_mobile: null,
    emergency_contact_relationship: null,
    passport_document_url: DRAFT_URL,
    passport_photo_url: null,
    nationality: null,
    passport_number: null,
    passport_expiry_date: null,
    medical_conditions: null,
    wheelchair: false,
    spoken_languages: ['nl'],
    ...overrides,
  };
}

async function renderForm(pilgrims: BookingPilgrim[], locale: EnabledLocale = 'nl') {
  return render(
    <CompleteProfileForm
      booking={{
        id: 'booking-1',
        booking_number: 'B-1',
        total_amount: 1000,
        deposit_amount: null,
        payment_status: 'unpaid',
        booking_status: 'confirmed',
        organization_id: ORGANIZATION.id,
        room_selection: null,
        trip: { id: 'trip-1', trip_name: 'Umrah', start_date: null, end_date: null },
        booking_pilgrims: pilgrims,
      }}
      token="tok"
      settings={SETTINGS}
      organization={ORGANIZATION}
      personTypes={DEFAULT_PERSON_TYPES}
    />,
    { wrapper: await intlWrapper(locale) },
  );
}

function submitForm(container: HTMLElement) {
  const form = container.querySelector('form');
  if (!form) {
    throw new Error('form not rendered');
  }
  fireEvent.submit(form);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('complete-profile spoken languages (card #735)', () => {
  const PHOTO = DRAFT_URL;
  const mainBooker = buildPilgrim({
    id: 'p-main',
    type: 'main',
    first_name: 'Amina',
    last_name: 'Booker',
    passport_photo_url: PHOTO,
    spoken_languages: null,
  });

  function postedBody(fetchSpy: ReturnType<typeof vi.spyOn>, url: string) {
    const call = fetchSpy.mock.calls.find((args: unknown[]) => args[0] === url);
    return JSON.parse(((call?.[1] as RequestInit).body as string) ?? '{}');
  }

  it('asks "Welke talen spreekt u?" per person', async () => {
    await renderForm([mainBooker]);
    const section = screen.getByTestId('spoken-languages-section-p-main');
    expect(within(section).getByText(/Welke talen spreekt u\?/)).toBeInTheDocument();
  });

  it('refuses to submit without a language and shows the message on the card', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = await renderForm([mainBooker]);

    submitForm(container);

    expect(await screen.findByTestId('spoken-languages-p-main-error')).toHaveTextContent(
      'Kies minstens één taal.',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends the chosen languages per person, first = main', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const { container } = await renderForm([mainBooker]);

    fireEvent.click(screen.getByLabelText(/Welke talen spreekt u/));
    fireEvent.click(screen.getByLabelText('Arabisch (العربية)'));
    fireEvent.click(screen.getByLabelText('Turks (Türkçe)'));
    submitForm(container);

    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const body = postedBody(fetchSpy, '/api/booking/process-completion');
    expect(body.pilgrims[0].spoken_languages).toEqual(['ar', 'tr']);
  });

  it('does not ask a baby and completes without a language for one (#752)', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const baby = buildPilgrim({
      id: 'p-baby',
      person_type_label: "Baby's",
      person_type_category: 'infant',
      passport_photo_url: PHOTO,
      spoken_languages: null,
    });
    const { container } = await renderForm([{ ...mainBooker, spoken_languages: ['nl'] }, baby]);
    fireEvent.click(screen.getByRole('button', { name: /Baby/ }));

    expect(screen.getByTestId('spoken-languages-section-p-main')).toBeInTheDocument();
    expect(screen.queryByTestId('spoken-languages-section-p-baby')).not.toBeInTheDocument();
    expect(screen.getAllByText(/Paspoortnummer/).length).toBe(2);
    submitForm(container);

    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const body = postedBody(fetchSpy, '/api/booking/process-completion');
    expect(
      body.pilgrims.map((sent: { spoken_languages: string[] }) => sent.spoken_languages),
    ).toEqual([['nl'], []]);
  });

  it('restores the languages of a reopened draft and sends them in the draft payload', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    await renderForm([{ ...mainBooker, spoken_languages: ['tr', 'nl'] }]);

    expect(screen.getByTestId('spoken-languages-p-main-main')).toHaveTextContent(
      'Hoofdtaal: Turks',
    );
    fireEvent.click(screen.getByRole('button', { name: /Tussentijds opslaan/ }));

    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const body = postedBody(fetchSpy, '/api/booking/save-draft');
    expect(body.pilgrims[0].spoken_languages).toEqual(['tr', 'nl']);
  });

  it('shows a server refusal on the card of that person', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'SPOKEN_LANGUAGE_NOT_OFFERED',
          error: 'Een gekozen taal wordt niet aangeboden voor deze reis. Kies een andere taal.',
          language: 'ku',
        }),
        { status: 400 },
      ),
    );
    const { container } = await renderForm([{ ...mainBooker, spoken_languages: ['ku'] }]);

    submitForm(container);

    expect(await screen.findByTestId('spoken-languages-p-main-error')).toHaveTextContent(
      /niet aangeboden/,
    );
  });

  it('asks the question, names the languages and shows the validation message in Arabic', async () => {
    const { container } = await renderForm([mainBooker], 'ar');
    const section = screen.getByTestId('spoken-languages-section-p-main');
    expect(within(section).getByText(/ما اللغات التي تتحدثها؟/)).toBeInTheDocument();

    submitForm(container);

    expect(await screen.findByTestId('spoken-languages-p-main-error')).toHaveTextContent(
      'اختر لغة واحدة على الأقل.',
    );
    fireEvent.click(screen.getByLabelText(/ما اللغات التي تتحدثها/));
    expect(screen.getByLabelText('التركية (Türkçe)')).toBeInTheDocument();
    expect(screen.getByLabelText('العربية')).toBeInTheDocument();
  });

  it('keeps the main-language hint and names in English', async () => {
    await renderForm([{ ...mainBooker, spoken_languages: ['tr', 'ar'] }], 'en');

    expect(screen.getByTestId('spoken-languages-p-main-main')).toHaveTextContent(
      'Main language: Turkish',
    );
    fireEvent.click(screen.getByLabelText(/Which languages do you speak/));
    expect(screen.getByLabelText('Arabic (العربية)')).toBeChecked();
  });
});
