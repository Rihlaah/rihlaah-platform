import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/layout/Logo', () => ({ default: () => <div>logo</div> }));

const { default: ActivationValidView } = await import('@/app/(auth)/activeren/ActivationValidView');

const TOKEN = 'a'.repeat(43);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
const DESKTOP_UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0';

function stubLocation(host: string) {
  vi.stubGlobal('location', { host, search: `?token=${TOKEN}` });
}

function renderView(userAgent: string, host = 'test.app.rihlaah.com') {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  stubLocation(host);
  return render(
    <ActivationValidView displayName="Test Pelgrim" error={null} busy={false} onSubmit={vi.fn()} />,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ActivationValidView', () => {
  it('shows the open-in-app bridge on a phone', async () => {
    renderView(IPHONE_UA);
    const button = await screen.findByRole('link', { name: 'Open de Rihlaah app' });
    expect(button).toHaveAttribute('href', `com.rihlaah.app.dev://activate?token=${TOKEN}`);
    expect(screen.queryByLabelText('Nieuw wachtwoord')).not.toBeInTheDocument();
  });

  it('switches to the password form via the fallback', async () => {
    renderView(IPHONE_UA);
    fireEvent.click(await screen.findByRole('button', { name: /in de browser/ }));
    expect(screen.getByLabelText('Nieuw wachtwoord')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open de Rihlaah app' })).not.toBeInTheDocument();
  });

  it('shows the password form directly on desktop', async () => {
    renderView(DESKTOP_UA);
    await waitFor(() => expect(screen.getByLabelText('Nieuw wachtwoord')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'Open de Rihlaah app' })).not.toBeInTheDocument();
  });
});
