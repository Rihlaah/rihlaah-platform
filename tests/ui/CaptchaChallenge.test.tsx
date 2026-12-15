import { useEffect } from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CAPTCHA_FAILED_NOTICE,
  CAPTCHA_LOAD_FAILED_NOTICE,
  CAPTCHA_REQUIRED_NOTICE,
} from '@/lib/captcha/captcha-challenge-state';
import CaptchaChallenge from '@/components/auth/CaptchaChallenge';
import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Cloudflare's published test site key: always passes, never calls out here.
const TEST_SITE_KEY = '1x00000000000000000000AA';

const loadTurnstile = vi.hoisted(() => vi.fn());
vi.mock('@/lib/captcha/turnstile-script', () => ({ loadTurnstile }));

type Harness = ReturnType<typeof useCaptchaChallenge>;
const latest: { current: Harness | null } = { current: null };

function captcha(): Harness {
  return latest.current as Harness;
}

function Form() {
  const challenge = useCaptchaChallenge();
  useEffect(() => {
    latest.current = challenge;
  });
  return (
    <>
      <CaptchaChallenge captcha={challenge} />
      <span data-testid="token">{challenge.token ?? 'none'}</span>
      <span data-testid="can-submit">{String(challenge.canSubmit)}</span>
    </>
  );
}

function fakeApi() {
  const api = { render: vi.fn().mockReturnValue('w1'), reset: vi.fn(), remove: vi.fn() };
  loadTurnstile.mockResolvedValue(api);
  return api;
}

beforeEach(() => {
  loadTurnstile.mockReset();
  vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', TEST_SITE_KEY);
});
afterEach(() => vi.unstubAllEnvs());

describe('CaptchaChallenge', () => {
  it('loads nothing and shows nothing until the backend asks', () => {
    fakeApi();
    render(<Form />, { wrapper });
    expect(loadTurnstile).not.toHaveBeenCalled();
    expect(screen.queryByTestId('turnstile-widget')).toBeNull();
    expect(screen.getByTestId('can-submit').textContent).toBe('true');
  });

  it('renders the widget with the site key on captcha_required and blocks submit until solved', async () => {
    const api = fakeApi();
    render(<Form />, { wrapper });
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_required' }, null));
    expect(screen.getByRole('alert').textContent).toBe(CAPTCHA_REQUIRED_NOTICE);
    expect(screen.getByTestId('can-submit').textContent).toBe('false');
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    const options = api.render.mock.calls[0][1];
    expect(options.sitekey).toBe(TEST_SITE_KEY);
    act(() => options.callback('tok-1'));
    expect(screen.getByTestId('token').textContent).toBe('tok-1');
    expect(screen.getByTestId('can-submit').textContent).toBe('true');
  });

  it('resets the widget and shows the neutral failure line on captcha_failed', async () => {
    const api = fakeApi();
    render(<Form />, { wrapper });
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_required' }, null));
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    act(() => api.render.mock.calls[0][1].callback('tok-1'));
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_failed' }, 'tok-1'));
    expect(screen.getByRole('alert').textContent).toBe(CAPTCHA_FAILED_NOTICE);
    expect(screen.getByTestId('token').textContent).toBe('none');
    await waitFor(() => expect(api.reset).toHaveBeenCalledWith('w1'));
  });

  it('resets the widget after a token was spent on any other answer', async () => {
    const api = fakeApi();
    render(<Form />, { wrapper });
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_required' }, null));
    await waitFor(() => expect(api.render).toHaveBeenCalled());
    act(() => api.render.mock.calls[0][1].callback('tok-1'));
    act(() => void captcha().settle({ ok: false, errorCode: 'invalid_credentials' }, 'tok-1'));
    await waitFor(() => expect(api.reset).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('token').textContent).toBe('none');
  });

  it('shows the load error once when the script is blocked, and retries only on click', async () => {
    loadTurnstile.mockRejectedValue(new Error('blocked'));
    render(<Form />, { wrapper });
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_required' }, null));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(CAPTCHA_LOAD_FAILED_NOTICE),
    );
    expect(loadTurnstile).toHaveBeenCalledTimes(1);
    const api = fakeApi();
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    expect(loadTurnstile).toHaveBeenCalledTimes(2);
  });

  it('without a site key nothing renders and the form can still submit', () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    render(<Form />, { wrapper });
    act(() => void captcha().settle({ ok: false, errorCode: 'captcha_required' }, null));
    expect(screen.queryByTestId('turnstile-widget')).toBeNull();
    expect(loadTurnstile).not.toHaveBeenCalled();
    expect(screen.getByTestId('can-submit').textContent).toBe('true');
  });
});
