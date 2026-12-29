import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

vi.mock('@/components/layout/Logo', () => ({ default: () => <div>logo</div> }));

const ActivationViews = await import('@/app/(auth)/activeren/ActivationViews');
const { default: ActivationValidView } = await import('@/app/(auth)/activeren/ActivationValidView');

const TOKEN = 'a'.repeat(43);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
const DESKTOP_UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0';

function stubLocation(host: string) {
  vi.stubGlobal('location', { host, search: `?token=${TOKEN}` });
}

function renderView(
  userAgent: string,
  appOnly: boolean | null = null,
  host = 'test.app.rihlaah.com',
) {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  stubLocation(host);
  return render(
    <ActivationValidView
      token={TOKEN}
      displayName="Test Pelgrim"
      appOnly={appOnly}
      error={null}
      busy={false}
      onSubmit={vi.fn()}
    />,
    { wrapper },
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

  it('shows the bridge on desktop for app-only users', async () => {
    renderView(DESKTOP_UA, true);
    expect(await screen.findByRole('link', { name: 'Open de Rihlaah app' })).toBeInTheDocument();
  });

  it('shows the form on a phone for organizers', async () => {
    renderView(IPHONE_UA, false);
    await waitFor(() => expect(screen.getByLabelText('Nieuw wachtwoord')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'Open de Rihlaah app' })).not.toBeInTheDocument();
  });
});

describe('SuccessView and UsedView', () => {
  const { SuccessView, UsedView } = ActivationViews;

  it('sends app-only users to the app login, without the web login', () => {
    vi.stubGlobal('location', { host: 'test.app.rihlaah.com' });
    render(<SuccessView email="a@b.nl" appOnly={true} />, { wrapper });
    expect(screen.getByRole('link', { name: 'Open de Rihlaah app' })).toHaveAttribute(
      'href',
      'com.rihlaah.app.dev://login',
    );
    expect(screen.queryByText('Inloggen op het web')).not.toBeInTheDocument();
  });

  it('keeps the web login for organizers and unknown roles', () => {
    render(<UsedView appOnly={null} />, { wrapper });
    expect(screen.getByText('Inloggen op het web')).toBeInTheDocument();
  });

  it('sends app-only users to the app login on the used screen', () => {
    vi.stubGlobal('location', { host: 'app.rihlaah.com' });
    render(<UsedView appOnly={true} />, { wrapper });
    expect(screen.getByRole('link', { name: 'Open de Rihlaah app' })).toHaveAttribute(
      'href',
      'com.rihlaah.app://login',
    );
  });
});
