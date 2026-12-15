import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';

import CompleteProfileForm from '@/app/booking/complete-profile/CompleteProfileForm';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

/**
 * Card #605: every pilgrim needs a passport photo before the profile can be
 * submitted, and the error names each pilgrim that has none.
 */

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

function renderForm(pilgrims: BookingPilgrim[]) {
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
    { wrapper },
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

describe('complete-profile passport photo requirement', () => {
  const mainBooker = buildPilgrim({
    id: 'p-main',
    type: 'main',
    first_name: 'Amina',
    last_name: 'Booker',
  });
  const child = buildPilgrim({ id: 'p-child', first_name: 'Youssef', last_name: 'Kind' });
  const baby = buildPilgrim({
    id: 'p-baby',
    first_name: 'Nora',
    last_name: 'Baby',
    passport_photo_url: DRAFT_URL,
  });

  it('shows a mandatory Pasfoto field with the guidelines in every pilgrim card', () => {
    renderForm([mainBooker]);
    const section = screen.getByTestId('passport-photo-section-p-main');
    expect(within(section).getByText('Pasfoto *')).toBeInTheDocument();
    expect(within(section).getByText(/Gebruik een effen witte achtergrond/)).toBeInTheDocument();
    expect(
      within(section).getByAltText(/Voorbeeld pasfoto: correct, te donker/),
    ).toBeInTheDocument();
  });

  it('refuses to submit and names every pilgrim without a photo', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = renderForm([mainBooker, child, baby]);

    submitForm(container);

    await waitFor(() => {
      expect(screen.getByText(/Pasfoto ontbreekt voor Amina Booker/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Pasfoto ontbreekt voor Youssef Kind/)).toBeInTheDocument();
    expect(screen.queryByText(/Pasfoto ontbreekt voor Nora Baby/)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('submits once every pilgrim has a photo', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const withPhoto = { ...mainBooker, passport_photo_url: DRAFT_URL };
    const { container } = renderForm([withPhoto]);

    submitForm(container);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/api/booking/process-completion', expect.anything());
    });
  });

  it('shows the photo as saved for a resumed draft and offers to replace it', () => {
    renderForm([{ ...mainBooker, passport_photo_url: DRAFT_URL }]);
    const section = screen.getByTestId('passport-photo-section-p-main');
    expect(within(section).getByText('✓ Pasfoto opgeslagen')).toBeInTheDocument();
    expect(within(section).getByText('Andere foto kiezen')).toBeInTheDocument();
  });
});
