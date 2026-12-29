import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

// Card #647: a partial link shows a heading and only its persons; a changed
// booking (409 BOOKING_VERSION_CONFLICT) shows a Dutch message with a reload button.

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
  phone: null,
  email: null,
};
const VERSION_CONFLICT_MESSAGE =
  'De boeking is gewijzigd. Laad de pagina opnieuw om verder te gaan.';
const HTTP_CONFLICT = 409;

function buildPilgrim(overrides: Partial<BookingPilgrim> & { id: string }): BookingPilgrim {
  return {
    first_name: 'Ilyas',
    last_name: 'Test',
    email: null,
    type: 'dependent',
    birthdate: '2015-01-01',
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
    passport_document_url: 'https://files/passport.pdf',
    passport_photo_url: 'https://files/photo.jpg',
    nationality: 'NL',
    passport_number: 'AB123',
    passport_expiry_date: '2031-01-01',
    medical_conditions: null,
    wheelchair: false,
    spoken_languages: ['nl'],
    ...overrides,
  };
}

function renderForm(props: { pilgrims: BookingPilgrim[]; isPartial?: boolean; version?: number }) {
  return render(
    <CompleteProfileForm
      booking={{
        id: 'booking-1',
        booking_number: 'B-1',
        total_amount: 100,
        deposit_amount: null,
        payment_status: 'paid',
        booking_status: 'confirmed',
        organization_id: 'org-1',
        room_selection: null,
        trip: { id: 't', trip_name: 'Umrah', start_date: null, end_date: null },
        booking_pilgrims: props.pilgrims,
        version: props.version,
      }}
      token="tok"
      settings={SETTINGS}
      organization={ORGANIZATION}
      personTypes={DEFAULT_PERSON_TYPES}
      isPartial={props.isPartial}
    />,
    { wrapper },
  );
}

describe('partial token heading', () => {
  it('lists the persons of the link, placeholders as they are', () => {
    renderForm({
      isPartial: true,
      pilgrims: [
        buildPilgrim({ id: 'bp-1', first_name: 'Ilyas', last_name: 'Jansen' }),
        buildPilgrim({ id: 'bp-2', first_name: 'Mede-reiziger', last_name: '' }),
      ],
    });

    expect(screen.getByTestId('partial-token-heading').textContent).toBe(
      'Vul de gegevens in van: Ilyas Jansen, Mede-reiziger',
    );
  });

  it('shows no heading for a full token', () => {
    renderForm({ pilgrims: [buildPilgrim({ id: 'bp-1' })] });

    expect(screen.queryByTestId('partial-token-heading')).toBeNull();
  });
});

describe('E3: the booking changed while the form was open', () => {
  const fetchMock = vi.fn();
  const reload = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload },
    });
    window.scrollTo = vi.fn();
    fetchMock.mockReset();
    reload.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  function answerWithConflict() {
    fetchMock.mockImplementation(async (url: string) => {
      const conflict = url.includes('process-completion');
      return {
        ok: !conflict,
        status: conflict ? HTTP_CONFLICT : 200,
        json: async () =>
          conflict
            ? { code: 'BOOKING_VERSION_CONFLICT', error: VERSION_CONFLICT_MESSAGE }
            : { ok: true },
      };
    });
  }

  function bodiesFor(path: string): Array<Record<string, unknown>> {
    return fetchMock.mock.calls
      .filter(([url]) => String(url).includes(path))
      .map(([, init]) => JSON.parse((init as RequestInit).body as string));
  }

  async function submit() {
    const form = document.querySelector('form');
    await act(async () => {
      fireEvent.submit(form as HTMLFormElement);
    });
  }

  it('sends the version the page was loaded with and only the token persons', async () => {
    answerWithConflict();
    renderForm({ isPartial: true, version: 5, pilgrims: [buildPilgrim({ id: 'bp-new' })] });

    await submit();

    const [body] = bodiesFor('process-completion');
    expect(body.expected_version).toBe(5);
    expect(
      (body.pilgrims as Array<{ booking_pilgrim_id: string }>).map((p) => p.booking_pilgrim_id),
    ).toEqual(['bp-new']);
  });

  it('shows the Dutch message and a reload button, and keeps the data as a draft', async () => {
    answerWithConflict();
    renderForm({ isPartial: true, version: 5, pilgrims: [buildPilgrim({ id: 'bp-new' })] });

    await submit();

    const notice = await screen.findByTestId('version-conflict-notice');
    expect(notice.textContent).toContain(VERSION_CONFLICT_MESSAGE);
    await waitFor(() => expect(bodiesFor('save-draft')).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: 'Pagina opnieuw laden' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('#650: shows the notice right above the save buttons and scrolls it into view', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    answerWithConflict();
    renderForm({ isPartial: true, version: 5, pilgrims: [buildPilgrim({ id: 'bp-new' })] });

    await submit();

    const notice = await screen.findByTestId('version-conflict-notice');
    const submitButton = document.querySelector('button[type="submit"]') as HTMLElement;
    const following = notice.compareDocumentPosition(submitButton);
    expect(following & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const pilgrimCards = document.querySelector('form')?.firstElementChild as HTMLElement;
    expect(
      pilgrimCards.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(notice.nextElementSibling?.querySelector('button[type="submit"]')).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalled();
  });
});
