import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import ResendActivationButton from '@/components/organizer/ResendActivationButton';

import { intlWrapper } from '../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function stubFetch(response: { ok: boolean; body: unknown } | Error) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) {
      throw response;
    }
    return { ok: response.ok, json: async () => response.body };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderButton() {
  render(<ResendActivationButton email="fatima@umrah.nl" firstName="Fatima" />, { wrapper });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ResendActivationButton', () => {
  it('calls the activation route and confirms "Activatiemail verstuurd"', async () => {
    const fetchMock = stubFetch({ ok: true, body: { success: true } });
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Activatiemail opnieuw sturen' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Activatiemail verstuurd'),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/send-organizer-activation',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('shows the Dutch error from the route instead of failing silently', async () => {
    stubFetch({ ok: false, body: { error: 'De activatiemail kon niet worden verstuurd.' } });
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Activatiemail opnieuw sturen' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'De activatiemail kon niet worden verstuurd.',
      ),
    );
  });

  it('shows a Dutch error when the request itself fails', async () => {
    stubFetch(new Error('network'));
    renderButton();

    await userEvent.click(screen.getByRole('button', { name: 'Activatiemail opnieuw sturen' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Probeer het later opnieuw'),
    );
  });
});
