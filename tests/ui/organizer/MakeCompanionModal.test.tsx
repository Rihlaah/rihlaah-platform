import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import MakeCompanionModal from '@/components/organizer/staff/MakeCompanionModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { GuideTravel } from '@/lib/types';

// Card #869: "Omzetten naar Reismedewerker" on the page of a guide.

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

const fetchMock = vi.fn();
const onConverted = vi.fn();
const guide = { id: 'guide-1', first_name: 'Sam', last_name: 'Test' };

function travel(name: string, status: GuideTravel['travel_status']): GuideTravel {
  return { id: name, travel_name: name, travel_status: status } as GuideTravel;
}

async function renderModal(travels: GuideTravel[], gender?: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MakeCompanionModal
        guide={{ ...guide, gender }}
        travels={travels}
        onClose={vi.fn()}
        onConverted={onConverted}
      />
    </QueryClientProvider>,
    { wrapper: await intlWrapper('nl') },
  );
}

function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => body });
}

const confirm = () =>
  userEvent.click(screen.getByRole('button', { name: 'Omzetten naar Reismedewerker' }));

beforeEach(() => {
  vi.clearAllMocks();
  answer(200, { success: true, pilgrim_id: 'pilgrim-1' });
  vi.stubGlobal('fetch', fetchMock);
});

describe('MakeCompanionModal', () => {
  it('asks a room type for the upcoming trips only and opens the new pilgrim', async () => {
    await renderModal([travel('Umrah mei', 'planned'), travel('Umrah 2025', 'archived')]);

    expect(screen.getByText('Umrah mei')).toBeInTheDocument();
    expect(screen.queryByText('Umrah 2025')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Kamertype *'), '2-persoons');
    await confirm();

    await waitFor(() => expect(onConverted.mock.calls[0]?.[0]).toBe('pilgrim-1'));
    const [path, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/guides/guide-1/travel-companion');
    expect(JSON.parse(init.body as string)).toEqual({ room_type: '2-persoons' });
  });

  it('does not go on without a room type', async () => {
    await renderModal([travel('Umrah mei', 'on_trip')]);
    await confirm();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('needs no room type without an upcoming trip', async () => {
    await renderModal([]);

    expect(screen.queryByLabelText('Kamertype *')).not.toBeInTheDocument();
    expect(screen.getByText(/als de pelgrims van de reis\./)).toBeInTheDocument();
    await confirm();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ room_type: null });
  });

  it('explains the change in three parts', async () => {
    await renderModal([travel('Umrah mei', 'planned')]);

    expect(screen.getByRole('heading')).toHaveTextContent(
      'Begeleider omzetten naar Reismedewerker',
    );
    expect(
      screen.getByText('Je wijzigt de rol van Sam Test van Begeleider naar Reismedewerker.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/als de pelgrims van deze reis\./)).toBeInTheDocument();
  });

  it.each([
    ['male', 'Hiermee verliest hij zijn begeleidersrechten', 'zijn eigen gegevens'],
    ['female', 'Hiermee verliest zij haar begeleidersrechten', 'haar eigen gegevens'],
    ['other', 'Hiermee vervallen de begeleidersrechten', 'Sam Test kan de app'],
    [undefined, 'Hiermee vervallen de begeleidersrechten', 'Sam Test kan de app'],
  ])('words the lost rights for gender %s', async (gender, rights, use) => {
    await renderModal([], gender);

    const text = screen.getByText(/begeleidersrechten/);
    expect(text).toHaveTextContent(rights);
    expect(text).toHaveTextContent(use);
  });

  it('closes with the X button', async () => {
    await renderModal([]);

    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeInTheDocument();
  });

  it.each([
    [{ error: 'Vul eerst de geboortedatum in.' }, 'Vul eerst de geboortedatum in.'],
    [{}, /kon niet worden omgezet/],
  ])('shows why it failed: %j', async (body, text) => {
    answer(409, body);
    await renderModal([]);
    await confirm();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(onConverted).not.toHaveBeenCalled();
  });
});
